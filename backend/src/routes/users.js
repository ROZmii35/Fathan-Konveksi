import { Router } from 'express';
import { z } from 'zod';
import { db, now } from '../db/knex.js';
import { parse, paramId, reqText, HttpError } from '../lib/http.js';
import { requireRole, enforce, accessMatrix, DUTIES } from '../security/access.js';
import { audit, verifyAuditChain } from '../security/audit.js';
import { hashPassword, encrypt, phoneIndex, normalizePhone } from '../security/crypto.js';
import { revokeAllForUser } from '../security/tokens.js';
import { hydrate, publicUser, roleId, loadUser } from '../services/users.js';
import { passwordSchema } from './auth.js';

const router = Router();
const owner = requireRole('owner');
const dutyList = z.array(z.enum(Object.keys(DUTIES))).max(5);

router.get('/access/matrix', owner, (_req, res) => res.json({ duties: DUTIES, matrix: accessMatrix() }));

router.get('/users', owner, async (_req, res) => {
  const rows = await db('users').join('roles', 'roles.id', 'users.role_id').select('users.*', 'roles.name as role').orderBy('users.id');
  const orgs = await db('customers').select('id', 'name');
  const activeOrders = await db('orders').whereIn('status', ['menunggu_dp', 'pesanan_masuk', 'diproses', 'finishing', 'selesai'])
    .groupBy('customer_id').select('customer_id').count({ n: '*' });
  res.json(rows.map((r) => {
    const u = hydrate(r);
    return {
      ...publicUser(u),
      org: orgs.find((o) => o.id === u.customer_id && o.name !== u.name)?.name || '',
      active_orders: Number(activeOrders.find((a) => Number(a.customer_id) === u.customer_id)?.n || 0),
      locked: Boolean(r.locked_until && new Date(r.locked_until) > new Date()),
    };
  }));
});

const StaffIn = z.object({
  name: reqText(150, 'Nama wajib diisi.'),
  email: z.email('Email tidak valid.').max(150).transform((e) => e.toLowerCase()),
  phone: z.string().trim().transform(normalizePhone).refine((p) => /^08\d{8,12}$/.test(p), 'Nomor WhatsApp tidak valid.'),
  password: passwordSchema,
  duties: dutyList.min(1, 'Pilih minimal satu tugas.'),
});

router.post('/users', owner, async (req, res) => {
  await enforce(req, 'user:manage', {});
  const b = parse(StaffIn, req.body);
  const pIdx = phoneIndex(b.phone);
  if (await db('users').where({ email: b.email }).orWhere({ phone_hash: pIdx }).first()) throw new HttpError(409, 'Email atau WhatsApp sudah terdaftar.');
  const [r] = await db('users').insert({
    role_id: await roleId('admin'), name: b.name, email: b.email, email_verified: true, password: await hashPassword(b.password),
    phone_enc: encrypt(b.phone), phone_hash: pIdx, duties: JSON.stringify(b.duties), created_at: now(),
  }).returning('id');
  const uid = r.id ?? r;
  audit(req, 'STAFF_CREATE', { description: `${b.name} <${b.email}> tugas: ${b.duties.join(', ')}`, entity: 'user', entityId: uid });
  res.status(201).json(publicUser(await loadUser(uid)));
});

const UpdateIn = z.object({
  duties: dutyList.optional(),
  is_active: z.boolean().optional(),
  email_verified: z.boolean().optional(),
  unlock: z.boolean().optional(),
});

router.patch('/users/:id', owner, async (req, res) => {
  const target = await loadUser(paramId(req));
  if (!target) throw new HttpError(404, 'Akun tidak ditemukan.');
  await enforce(req, 'user:manage', { ...target, __entity: 'user' });
  const b = parse(UpdateIn, req.body);
  if (b.duties && target.role !== 'admin') throw new HttpError(422, 'Tugas hanya berlaku untuk akun admin.');
  const upd = { updated_at: now() };
  const changes = [];
  if (b.duties) { upd.duties = JSON.stringify(b.duties); changes.push(`tugas: [${target.duties.join(', ')}] -> [${b.duties.join(', ')}]`); }
  if (b.is_active !== undefined && b.is_active !== target.is_active) { upd.is_active = b.is_active; changes.push(b.is_active ? 'diaktifkan' : 'dinonaktifkan'); }
  if (b.email_verified !== undefined) { upd.email_verified = b.email_verified; changes.push(b.email_verified ? 'diverifikasi' : 'verifikasi dicabut'); }
  if (b.unlock) { upd.locked_until = null; upd.failed_logins = 0; changes.push('kunci dibuka'); }
  // Perubahan hak akses / status memaksa token lama tidak berlaku (token_version naik).
  if (b.duties || b.is_active === false) {
    upd.token_version = target.token_version + 1;
    await revokeAllForUser(target.id);
  }
  await db('users').where({ id: target.id }).update(upd);
  audit(req, 'USER_UPDATE', { description: `${target.email}: ${changes.join('; ') || 'tanpa perubahan'}`, entity: 'user', entityId: target.id });
  res.json(publicUser(await loadUser(target.id)));
});

// ---------- Audit trail ----------
router.get('/audit-logs', owner, async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const size = 50;
  const q = db('audit_logs');
  if (req.query.outcome) q.where('outcome', String(req.query.outcome));
  if (req.query.action) q.where('action', String(req.query.action).toUpperCase());
  if (req.query.q) {
    const s = `%${String(req.query.q).slice(0, 80)}%`;
    q.where((w) => w.where('description', 'like', s).orWhere('actor', 'like', s));
  }
  const total = Number((await q.clone().count({ c: '*' }).first()).c);
  const rows = await q.orderBy('id', 'desc').limit(size).offset((page - 1) * size);
  res.json({ total, page, size, rows });
});

router.get('/audit-logs/verify', owner, async (req, res) => {
  const r = await verifyAuditChain();
  audit(req, 'AUDIT_VERIFY', { description: r.valid ? `Rantai valid (${r.total} entri)` : `RANTAI RUSAK di entri #${r.brokenAt}`, outcome: r.valid ? 'success' : 'failure' });
  res.json(r);
});

export default router;
