import { Router } from 'express';
import { z } from 'zod';
import { db, now } from '../db/knex.js';
import { parse, paramId, text, reqText, HttpError } from '../lib/http.js';
import { requirePerm, can } from '../security/access.js';
import { audit } from '../security/audit.js';
import { encrypt, decrypt, phoneIndex, maskPhone, formatPhone, normalizePhone } from '../security/crypto.js';
import { hydrateOrders, BILLABLE } from '../services/orders.js';
import { loadUser, publicUser } from '../services/users.js';

const router = Router();
const TYPES = ['sekolah', 'pesantren', 'komunitas', 'instansi', 'butik', 'perorangan'];
const phoneOpt = z.string().trim().max(30).optional().default('').transform(normalizePhone)
  .refine((p) => p === '' || /^08\d{8,12}$/.test(p), 'Nomor WhatsApp tidak valid.');

async function summaries() {
  const rows = await db('orders').whereIn('status', BILLABLE).groupBy('customer_id')
    .select('customer_id').count({ orders: '*' }).sum({ spent: 'total_amount' }).max({ last: 'order_date' });
  const active = await db('orders').whereIn('status', ['menunggu_dp', 'pesanan_masuk', 'diproses', 'finishing', 'selesai'])
    .groupBy('customer_id').select('customer_id').count({ n: '*' });
  const accounts = await db('users').whereNotNull('customer_id').select('customer_id');
  return { rows, active, accounts: new Set(accounts.map((a) => Number(a.customer_id))) };
}

function listView(c, s) {
  const r = s.rows.find((x) => Number(x.customer_id) === Number(c.id));
  const a = s.active.find((x) => Number(x.customer_id) === Number(c.id));
  return {
    id: c.id, name: c.name, contact_name: c.contact_name, customer_type: c.customer_type,
    phone: maskPhone(decrypt(c.phone_enc)), orders: Number(r?.orders || 0), spent: Number(r?.spent || 0),
    last_order: r?.last || null, active_orders: Number(a?.n || 0), has_account: s.accounts.has(Number(c.id)), created_at: c.created_at,
  };
}

router.get('/customers', requirePerm('customers:read'), async (_req, res) => {
  const s = await summaries();
  res.json((await db('customers').orderBy('name')).map((c) => listView(c, s)));
});

router.get('/customers/:id', requirePerm('customers:read'), async (req, res) => {
  const c = await db('customers').where({ id: paramId(req) }).first();
  if (!c) throw new HttpError(404, 'Pelanggan tidak ditemukan.');
  const s = await summaries();
  // ABAC field-level: kontak lengkap hanya untuk yang bertugas Pelanggan/Pesanan (atau pemilik).
  const full = can(req.user, 'customer:contact', c).allow;
  const phone = decrypt(c.phone_enc);
  const address = decrypt(c.address_enc);
  if (full) audit(req, 'PII_VIEW', { description: `Melihat kontak ${c.name}`, entity: 'customer', entityId: c.id });
  const interactions = await db('customer_interactions as ci').leftJoin('users as u', 'u.id', 'ci.user_id')
    .where('ci.customer_id', c.id).orderBy('ci.interaction_date', 'desc').limit(50)
    .select('ci.id', 'ci.description', 'ci.interaction_date', 'u.name as by');
  res.json({
    ...listView(c, s),
    phone: full ? formatPhone(phone) : maskPhone(phone),
    phone_raw: full ? normalizePhone(phone) : null,
    address: full ? address || '' : address ? '(disamarkan)' : '',
    contact_visible: full,
    orders_list: await hydrateOrders(await db('orders').where({ customer_id: c.id }).orderBy('id', 'desc')),
    interactions,
  });
});

const CustomerIn = z.object({
  name: reqText(150, 'Nama pelanggan/instansi wajib diisi.'),
  contact_name: text(150).optional().default(''),
  phone: phoneOpt,
  address: text(500).optional().default(''),
  customer_type: z.enum(TYPES).default('perorangan'),
});

router.post('/customers', requirePerm('customers:write'), async (req, res) => {
  const b = parse(CustomerIn, req.body);
  if (b.phone && (await db('customers').where({ phone_hash: phoneIndex(b.phone) }).first())) throw new HttpError(409, 'Nomor WhatsApp sudah dipakai pelanggan lain.');
  const [r] = await db('customers').insert({
    name: b.name, contact_name: b.contact_name, phone_enc: encrypt(b.phone), phone_hash: b.phone ? phoneIndex(b.phone) : null,
    address_enc: encrypt(b.address), customer_type: b.customer_type, created_at: now(),
  }).returning('id');
  const cid = r.id ?? r;
  audit(req, 'CUSTOMER_CREATE', { description: b.name, entity: 'customer', entityId: cid });
  res.status(201).json({ id: cid });
});

router.put('/customers/:id', requirePerm('customers:write'), async (req, res) => {
  const cid = paramId(req);
  if (!(await db('customers').where({ id: cid }).first())) throw new HttpError(404, 'Pelanggan tidak ditemukan.');
  const b = parse(CustomerIn, req.body);
  if (b.phone) {
    const dup = await db('customers').where({ phone_hash: phoneIndex(b.phone) }).whereNot({ id: cid }).first();
    if (dup) throw new HttpError(409, 'Nomor WhatsApp sudah dipakai pelanggan lain.');
  }
  await db('customers').where({ id: cid }).update({
    name: b.name, contact_name: b.contact_name, phone_enc: encrypt(b.phone), phone_hash: b.phone ? phoneIndex(b.phone) : null,
    address_enc: encrypt(b.address), customer_type: b.customer_type,
  });
  audit(req, 'CUSTOMER_UPDATE', { description: b.name, entity: 'customer', entityId: cid });
  res.json({ id: cid });
});

router.post('/customers/:id/interactions', requirePerm('customers:write'), async (req, res) => {
  const cid = paramId(req);
  if (!(await db('customers').where({ id: cid }).first())) throw new HttpError(404, 'Pelanggan tidak ditemukan.');
  const b = parse(z.object({ description: reqText(1000, 'Tulis catatan interaksi.') }), req.body);
  await db('customer_interactions').insert({ customer_id: cid, user_id: req.user.id, description: b.description, interaction_date: now() });
  audit(req, 'CUSTOMER_INTERACTION', { description: b.description.slice(0, 120), entity: 'customer', entityId: cid });
  res.status(201).json({ ok: true });
});

// ---------- Profil pelanggan sendiri ----------
router.get('/profile', async (req, res) => {
  const c = req.user.customer_id ? await db('customers').where({ id: req.user.customer_id }).first() : null;
  const phone = decrypt(req.user.phone_enc) || (c ? decrypt(c.phone_enc) : '');
  res.json({
    ...publicUser(req.user, { self: true }),
    phone: formatPhone(phone),
    org: c && c.name !== req.user.name ? c.name : '',
    address: c ? decrypt(c.address_enc) || '' : '',
  });
});

const ProfileIn = z.object({
  name: reqText(150, 'Nama wajib diisi.'), org: text(150).optional().default(''), phone: phoneOpt, address: text(500).optional().default(''),
});

router.put('/profile', async (req, res) => {
  const b = parse(ProfileIn, req.body);
  const pIdx = b.phone ? phoneIndex(b.phone) : null;
  if (pIdx) {
    const dup = await db('users').where({ phone_hash: pIdx }).whereNot({ id: req.user.id }).first();
    if (dup) throw new HttpError(409, 'Nomor WhatsApp sudah dipakai akun lain.');
  }
  await db.transaction(async (trx) => {
    await trx('users').where({ id: req.user.id }).update({ name: b.name, phone_enc: encrypt(b.phone), phone_hash: pIdx, updated_at: now() });
    if (req.user.customer_id) {
      await trx('customers').where({ id: req.user.customer_id }).update({
        name: b.org || b.name, contact_name: b.name, phone_enc: encrypt(b.phone), phone_hash: pIdx, address_enc: encrypt(b.address),
      });
    }
  });
  audit(req, 'PROFILE_UPDATE', { description: 'Profil diperbarui', entity: 'user', entityId: req.user.id });
  res.json(publicUser(await loadUser(req.user.id), { self: true }));
});

export default router;
