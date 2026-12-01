import { Router } from 'express';
import { z } from 'zod';
import { db, now, today } from '../db/knex.js';
import { parse, paramId, id, money, isoDate, text, reqText, HttpError } from '../lib/http.js';
import { enforce, hasPerm, requirePerm, FLOW } from '../security/access.js';
import { audit } from '../security/audit.js';
import { upload, storeUpload, readUpload, sendFile } from '../lib/uploads.js';
import { uploadLimiter } from '../middleware/limits.js';
import {
  hydrateOrders, orderView, loadOrder, paidOf, nextOrderNumber, recomputeTotal, applyStage, afterPayment, STATUS_LABEL,
} from '../services/orders.js';
import { invoicePdf } from '../services/reports.js';

const router = Router();
const ent = (o) => ({ ...o, __entity: 'order' });

// ---------- Daftar & detail ----------
router.get('/orders', async (req, res) => {
  const u = req.user;
  const q = db('orders').orderBy('id', 'desc');
  if (hasPerm(u, 'orders:read')) {
    if (req.query.customer_id) q.where({ customer_id: parse(id, req.query.customer_id) });
  } else if (u.role === 'customer' && u.customer_id) {
    q.where({ customer_id: u.customer_id }); // ABAC: pelanggan hanya melihat pesanan miliknya
  } else {
    throw new HttpError(403, 'Anda tidak punya akses ke pesanan.');
  }
  if (req.query.status) q.whereIn('status', String(req.query.status).split(',').filter((s) => s in STATUS_LABEL));
  res.json(await hydrateOrders(await q.limit(500)));
});

router.get('/orders/:id', async (req, res) => {
  const o = await loadOrder(paramId(req));
  await enforce(req, 'order:view', ent(o));
  res.json(await orderView(o.id));
});

// ---------- Catat pesanan (admin) ----------
const Item = z.object({
  product_id: id.optional().nullable(),
  material: text(100).optional().default(''),
  color: reqText(50, 'Pilih warna.'),
  size: text(100).optional().default(''),
  quantity: z.coerce.number().int().min(1, 'Jumlah minimal 1.').max(100000),
  unit_price: z.coerce.number().int().min(0).max(100_000_000).optional(),
});

const CreateOrder = z.object({
  customer_id: id,
  items: z.array(Item).min(1, 'Isi minimal satu warna dan jumlah.').max(30),
  unit_price: money,
  due_date: isoDate,
  notes: text(2000).optional().default(''),
  initial_payment: z.enum(['none', 'dp30', 'dp50', 'lunas']).default('none'),
  payment_method: z.enum(['Transfer bank', 'Tunai', 'QRIS']).default('Transfer bank'),
});

router.post('/orders', requirePerm('orders:write'), async (req, res) => {
  const b = parse(CreateOrder, req.body);
  const cust = await db('customers').where({ id: b.customer_id }).first('id', 'name');
  if (!cust) throw new HttpError(404, 'Pelanggan tidak ditemukan.');
  if (b.initial_payment !== 'none' && !hasPerm(req.user, 'payments:write')) {
    throw new HttpError(403, 'Mencatat pembayaran butuh tugas "Pembayaran".');
  }
  const orderId = await db.transaction(async (trx) => {
    const number = await nextOrderNumber(trx);
    const [o] = await trx('orders').insert({
      customer_id: cust.id, user_id: req.user.id, order_number: number, order_date: today(), status: 'menunggu_dp',
      due_date: b.due_date, notes: b.notes, created_at: now(), updated_at: now(),
    }).returning('id');
    const oid = o.id ?? o;
    await trx('order_details').insert(b.items.map((it) => ({
      order_id: oid, product_id: it.product_id || null, material: it.material, color: it.color, size: it.size,
      quantity: it.quantity, unit_price: b.unit_price, subtotal: it.quantity * b.unit_price,
    })));
    await recomputeTotal(trx, oid);
    const total = b.items.reduce((s, it) => s + it.quantity * b.unit_price, 0);
    const pct = { none: 0, dp30: 30, dp50: 50, lunas: 100 }[b.initial_payment];
    if (pct) {
      await trx('payments').insert({
        order_id: oid, amount: Math.round((total * pct) / 100), payment_method: b.payment_method,
        payment_type: pct === 100 ? 'Pelunasan' : 'Uang muka', payment_date: today(), status: 'terverifikasi',
        recorded_by: req.user.id, verified_by: req.user.id, created_at: now(),
      });
      await afterPayment(trx, oid);
    }
    return oid;
  });
  const v = await orderView(orderId);
  audit(req, 'ORDER_CREATE', { description: `${v.order_number} untuk ${v.customer}, total Rp${v.total}`, entity: 'order', entityId: orderId });
  res.status(201).json(v);
});

// ---------- Pengajuan pesanan (pelanggan) ----------
const RequestIn = z.object({
  product_id: id,
  material: text(100).optional().default(''),
  colors: z.preprocess((v) => (typeof v === 'string' ? v.split(',') : v), z.array(z.string().trim().min(1).max(50)).min(1, 'Pilih minimal satu warna.').max(18)),
  quantity: z.coerce.number().int().min(1, 'Isi perkiraan jumlah.').max(100000),
  size: text(100).optional().default(''),
  needed_date: isoDate.optional().or(z.literal('')).transform((v) => v || null),
  note: text(2000).optional().default(''),
});

router.post('/orders/requests', uploadLimiter, upload.single('attachment'), async (req, res) => {
  const b = parse(RequestIn, req.body);
  const open = await db('orders').where({ customer_id: req.user.customer_id || 0 }).whereIn('status', ['pengajuan', 'penawaran']).count({ c: '*' }).first();
  await enforce(req, 'request:create', {}, { openRequests: Number(open?.c || 0) });
  const product = await db('products').where({ id: b.product_id, is_active: true }).first('id', 'name');
  if (!product) throw new HttpError(404, 'Produk tidak ditemukan.');
  const att = storeUpload(req.file);
  const orderId = await db.transaction(async (trx) => {
    const number = await nextOrderNumber(trx);
    const [o] = await trx('orders').insert({
      customer_id: req.user.customer_id, user_id: null, order_number: number, order_date: today(), status: 'pengajuan',
      needed_date: b.needed_date, customer_note: b.note, attachment_file: att?.file || null, attachment_type: att?.type || null,
      created_at: now(), updated_at: now(),
    }).returning('id');
    const oid = o.id ?? o;
    await trx('order_details').insert({
      order_id: oid, product_id: product.id, material: b.material || 'Belum tahu, minta saran', color: b.colors.join(', '),
      size: b.size, quantity: b.quantity, unit_price: 0, subtotal: 0,
    });
    return oid;
  });
  const v = await orderView(orderId);
  audit(req, 'ORDER_REQUEST', { description: `Pengajuan ${v.order_number}: ${product.name} ${b.quantity} pcs`, entity: 'order', entityId: orderId });
  res.status(201).json(v);
});

// ---------- Penawaran (admin) & persetujuan (pelanggan) ----------
const QuoteIn = z.object({
  items: z.array(Item.extend({ unit_price: z.coerce.number().int().min(1, 'Isi harga per pcs.').max(100_000_000) })).min(1).max(30),
  due_date: isoDate,
  notes: text(2000).optional().default(''),
});

router.put('/orders/:id/quote', requirePerm('orders:write'), async (req, res) => {
  const o = await loadOrder(paramId(req));
  await enforce(req, 'order:edit', ent(o));
  const b = parse(QuoteIn, req.body);
  await db.transaction(async (trx) => {
    await trx('order_details').where({ order_id: o.id }).del();
    await trx('order_details').insert(b.items.map((it) => ({
      order_id: o.id, product_id: it.product_id || null, material: it.material, color: it.color, size: it.size,
      quantity: it.quantity, unit_price: it.unit_price, subtotal: it.quantity * it.unit_price,
    })));
    await recomputeTotal(trx, o.id);
    await trx('orders').where({ id: o.id }).update({
      due_date: b.due_date, notes: b.notes, user_id: o.user_id || req.user.id,
      status: o.status === 'pengajuan' ? 'penawaran' : o.status, updated_at: now(),
    });
  });
  const v = await orderView(o.id);
  audit(req, 'ORDER_QUOTE', { description: `${v.order_number} total Rp${v.total}, tenggat ${v.due_date}`, entity: 'order', entityId: o.id });
  res.json(v);
});

router.post('/orders/:id/accept', async (req, res) => {
  const o = await loadOrder(paramId(req));
  await enforce(req, 'order:accept-quote', ent(o));
  await db('orders').where({ id: o.id }).update({ status: 'menunggu_dp', updated_at: now() });
  audit(req, 'ORDER_ACCEPT', { description: `${o.order_number} penawaran disetujui pelanggan`, entity: 'order', entityId: o.id });
  res.json(await orderView(o.id));
});

// ---------- Tahap produksi ----------
const AdvanceIn = z.object({ target: z.enum(FLOW), note: text(500).optional().default('') });

router.post('/orders/:id/advance', async (req, res) => {
  const o = await loadOrder(paramId(req));
  const b = parse(AdvanceIn, req.body);
  await enforce(req, 'order:advance', ent(o), { target: b.target, paid: await paidOf(o.id) });
  await db.transaction(async (trx) => {
    await applyStage(trx, o, b.target, req.user);
    if (b.note) {
      await trx('orders').where({ id: o.id }).update({ update_note: b.note, update_note_at: now(), update_note_by: req.user.name });
    }
  });
  audit(req, 'ORDER_STAGE', { description: `${o.order_number}: ${STATUS_LABEL[o.status]} -> ${STATUS_LABEL[b.target]}`, entity: 'order', entityId: o.id });
  res.json(await orderView(o.id));
});

router.post('/orders/:id/note', async (req, res) => {
  const o = await loadOrder(paramId(req));
  await enforce(req, 'order:note', ent(o));
  const b = parse(z.object({ note: reqText(500, 'Tulis kabar untuk pelanggan.') }), req.body);
  await db('orders').where({ id: o.id }).update({ update_note: b.note, update_note_at: now(), update_note_by: req.user.name, updated_at: now() });
  audit(req, 'ORDER_NOTE', { description: `${o.order_number}: kabar diperbarui`, entity: 'order', entityId: o.id });
  res.json(await orderView(o.id));
});

router.post('/orders/:id/cancel', async (req, res) => {
  const o = await loadOrder(paramId(req));
  const b = parse(z.object({ reason: text(300).optional().default('') }), req.body);
  await enforce(req, 'order:cancel', ent(o), { paid: await paidOf(o.id) });
  await db('orders').where({ id: o.id }).update({ status: 'dibatalkan', notes: [o.notes, b.reason && `Dibatalkan: ${b.reason}`].filter(Boolean).join('\n'), updated_at: now() });
  audit(req, 'ORDER_CANCEL', { description: `${o.order_number} dibatalkan. ${b.reason}`, entity: 'order', entityId: o.id });
  res.json(await orderView(o.id));
});

// ---------- Pembayaran ----------
const PayIn = z.object({
  amount: money,
  type: z.enum(['Uang muka', 'Cicilan', 'Pelunasan']),
  method: z.enum(['Transfer bank', 'Tunai', 'QRIS']).default('Transfer bank'),
  date: isoDate.optional(),
});

router.post('/orders/:id/payments', upload.single('proof'), async (req, res) => {
  const o = await loadOrder(paramId(req));
  await enforce(req, 'payment:record', ent(o));
  const b = parse(PayIn, req.body);
  const remaining = Number(o.total_amount) - (await paidOf(o.id));
  if (b.amount > remaining) throw new HttpError(422, `Nominal melebihi sisa tagihan (Rp${remaining}).`);
  if (b.date && b.date > today()) throw new HttpError(422, 'Tanggal bayar tidak boleh di masa depan.');
  const proof = storeUpload(req.file);
  await db.transaction(async (trx) => {
    await trx('payments').insert({
      order_id: o.id, amount: b.amount, payment_method: b.method, payment_type: b.type, payment_date: b.date || today(),
      status: 'terverifikasi', proof_file: proof?.file || null, proof_type: proof?.type || null,
      recorded_by: req.user.id, verified_by: req.user.id, created_at: now(),
    });
    await afterPayment(trx, o.id);
  });
  audit(req, 'PAYMENT_RECORD', { description: `${o.order_number}: ${b.type} Rp${b.amount} (${b.method})`, entity: 'order', entityId: o.id });
  res.status(201).json(await orderView(o.id));
});

// Pelanggan mengirim bukti transfer -> status "menunggu" sampai admin pembayaran memverifikasi.
router.post('/orders/:id/payments/proof', uploadLimiter, upload.single('proof'), async (req, res) => {
  const o = await loadOrder(paramId(req));
  const remaining = Number(o.total_amount) - (await paidOf(o.id));
  await enforce(req, 'payment:upload', ent(o), { remaining });
  const b = parse(z.object({ amount: money }), req.body);
  if (b.amount > remaining) throw new HttpError(422, `Nominal melebihi sisa tagihan (Rp${remaining}).`);
  if (!req.file) throw new HttpError(422, 'Lampirkan foto/PDF bukti transfer.');
  const proof = storeUpload(req.file);
  const paidBefore = Number(o.total_amount) - remaining;
  await db('payments').insert({
    order_id: o.id, amount: b.amount, payment_method: 'Transfer bank',
    payment_type: paidBefore === 0 ? 'Uang muka' : b.amount === remaining ? 'Pelunasan' : 'Cicilan',
    payment_date: today(), status: 'menunggu', proof_file: proof.file, proof_type: proof.type, recorded_by: req.user.id, created_at: now(),
  });
  audit(req, 'PAYMENT_PROOF_UPLOAD', { description: `${o.order_number}: bukti transfer Rp${b.amount}`, entity: 'order', entityId: o.id });
  res.status(201).json(await orderView(o.id));
});

router.get('/payments/pending', requirePerm('payments:read'), async (_req, res) => {
  const rows = await db('payments').join('orders', 'orders.id', 'payments.order_id').join('customers', 'customers.id', 'orders.customer_id')
    .where('payments.status', 'menunggu').orderBy('payments.id')
    .select('payments.id', 'payments.amount', 'payments.payment_type as type', 'payments.payment_date as date', 'orders.id as order_id', 'orders.order_number', 'customers.name as customer');
  res.json(rows);
});

router.post('/payments/:id/verify', requirePerm('payments:write'), async (req, res) => {
  const p = await db('payments').where({ id: paramId(req) }).first();
  if (!p) throw new HttpError(404, 'Pembayaran tidak ditemukan.');
  if (p.status !== 'menunggu') throw new HttpError(409, 'Pembayaran ini sudah diproses.');
  const b = parse(z.object({ approve: z.boolean() }), req.body);
  const o = await loadOrder(p.order_id);
  if (b.approve) {
    const remaining = Number(o.total_amount) - (await paidOf(o.id));
    if (Number(p.amount) > remaining) throw new HttpError(422, 'Nominal melebihi sisa tagihan.');
  }
  await db.transaction(async (trx) => {
    await trx('payments').where({ id: p.id }).update({ status: b.approve ? 'terverifikasi' : 'ditolak', verified_by: req.user.id });
    if (b.approve) await afterPayment(trx, o.id);
  });
  audit(req, b.approve ? 'PAYMENT_VERIFY' : 'PAYMENT_REJECT', { description: `${o.order_number}: Rp${p.amount}`, entity: 'payment', entityId: p.id });
  res.json(await orderView(o.id));
});

router.get('/payments/:id/proof', async (req, res) => {
  const p = await db('payments').where({ id: paramId(req) }).first();
  if (!p || !p.proof_file) throw new HttpError(404, 'Bukti bayar tidak ditemukan.');
  const o = await loadOrder(p.order_id);
  await enforce(req, 'payment:proof', ent(o));
  audit(req, 'FILE_DOWNLOAD', { description: `Bukti bayar #${p.id} (${o.order_number})`, entity: 'payment', entityId: p.id });
  sendFile(res, readUpload(p.proof_file), p.proof_type, `bukti-${o.order_number}-${p.id}.${p.proof_type.split('/')[1].replace('jpeg', 'jpg')}`);
});

router.get('/orders/:id/attachment', async (req, res) => {
  const o = await loadOrder(paramId(req));
  await enforce(req, 'order:view', ent(o));
  if (!o.attachment_file) throw new HttpError(404, 'Tidak ada lampiran.');
  sendFile(res, readUpload(o.attachment_file), o.attachment_type, `lampiran-${o.order_number}.${o.attachment_type.split('/')[1].replace('jpeg', 'jpg')}`);
});

router.get('/orders/:id/invoice.pdf', async (req, res) => {
  const o = await loadOrder(paramId(req));
  await enforce(req, 'order:view', ent(o));
  const v = await orderView(o.id);
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="nota-${v.order_number}.pdf"`, 'Cache-Control': 'private, no-store' });
  res.send(await invoicePdf(v));
});

export default router;
