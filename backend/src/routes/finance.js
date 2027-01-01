import { Router } from 'express';
import { z } from 'zod';
import { db, now, today } from '../db/knex.js';
import { parse, paramId, id, money, isoDate, text, reqText, HttpError } from '../lib/http.js';
import { requireRole, enforce } from '../security/access.js';
import { audit } from '../security/audit.js';
import { cashbook, profitLoss, dailyRecap, dashboard, currentMonth } from '../services/finance.js';
import { cashAccount } from '../services/ledger.js';
import { financePdf, financeXlsx } from '../services/reports.js';

const router = Router();
router.use('/finance', requireRole('owner')); // RBAC: seluruh modul keuangan hanya untuk pemilik

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Format bulan YYYY-MM.');
const monthOf = (req) => parse(month, req.query.month || currentMonth());

router.get('/finance/dashboard', async (_req, res) => res.json(await dashboard()));
router.get('/finance/cashbook', async (req, res) => res.json(await cashbook(monthOf(req))));
router.get('/finance/profit-loss', async (req, res) => res.json(await profitLoss(monthOf(req))));
router.get('/finance/daily', async (req, res) => res.json(await dailyRecap(monthOf(req))));
router.get('/finance/expense-categories', async (_req, res) => res.json(await db('expense_categories').orderBy('id')));

router.post('/finance/expense-categories', async (req, res) => {
  const b = parse(z.object({ name: reqText(100) }), req.body);
  if (await db('expense_categories').where({ name: b.name }).first()) throw new HttpError(409, 'Kategori sudah ada.');
  const [r] = await db('expense_categories').insert(b).returning('id');
  audit(req, 'EXPENSE_CATEGORY_CREATE', { description: b.name, entity: 'expense_category', entityId: r.id ?? r });
  res.status(201).json({ id: r.id ?? r, ...b });
});

const TxIn = z.discriminatedUnion('direction', [
  z.object({
    direction: z.literal('keluar'), amount: money, date: isoDate.optional(), description: reqText(255, 'Isi keterangan.'),
    category_id: id, order_id: id.optional().nullable(), pay_code: text(20).optional(),
  }),
  z.object({
    direction: z.literal('masuk'), amount: money, date: isoDate.optional(), description: reqText(255, 'Isi keterangan.'),
    source: z.enum(['whatsapp', 'instagram', 'langsung', 'lainnya', 'modal']), pay_code: text(20).optional(),
  }),
]);

router.post('/finance/transactions', async (req, res) => {
  const b = parse(TxIn, req.body);
  const date = b.date || today();
  if (date > today()) throw new HttpError(422, 'Tanggal tidak boleh di masa depan.');
  if (b.pay_code) await cashAccount(b.pay_code);
  let newId;
  if (b.direction === 'keluar') {
    if (!(await db('expense_categories').where({ id: b.category_id }).first())) throw new HttpError(404, 'Kategori tidak ditemukan.');
    if (b.order_id && !(await db('orders').where({ id: b.order_id }).first())) throw new HttpError(404, 'Pesanan tidak ditemukan.');
    const [r] = await db('expenses').insert({
      category_id: b.category_id, amount: b.amount, expense_date: date, description: b.description, order_id: b.order_id || null,
      user_id: req.user.id, pay_code: b.pay_code || null, created_at: now(),
    }).returning('id');
    newId = r.id ?? r;
    audit(req, 'EXPENSE_CREATE', { description: `${b.description} Rp${b.amount}`, entity: 'expense', entityId: newId });
  } else {
    const [r] = await db('incomes').insert({
      source: b.source, amount: b.amount, income_date: date, description: b.description, user_id: req.user.id, pay_code: b.pay_code || null, created_at: now(),
    }).returning('id');
    newId = r.id ?? r;
    audit(req, 'INCOME_CREATE', { description: `${b.description} Rp${b.amount} (${b.source})`, entity: 'income', entityId: newId });
  }
  res.status(201).json({ id: newId });
});

for (const [kind, table] of [['expenses', 'expenses'], ['incomes', 'incomes']]) {
  router.delete(`/finance/${kind}/:id`, async (req, res) => {
    const t = await db(table).where({ id: paramId(req) }).first();
    if (!t) throw new HttpError(404, 'Transaksi tidak ditemukan.');
    await enforce(req, 'finance:delete', { ...t, __entity: table }); // ABAC: umur transaksi & sumber
    await db(table).where({ id: t.id }).del();
    audit(req, `${table === 'expenses' ? 'EXPENSE' : 'INCOME'}_DELETE`, { description: `${t.description} Rp${t.amount}`, entity: table, entityId: t.id });
    res.json({ ok: true });
  });
}

router.get('/finance/report', async (req, res) => {
  const ym = monthOf(req);
  const format = parse(z.enum(['pdf', 'xlsx']), req.query.format || 'pdf');
  audit(req, 'REPORT_EXPORT', { description: `Laporan ${ym} (${format})`, entity: 'report', entityId: ym });
  res.set('Cache-Control', 'private, no-store');
  if (format === 'pdf') {
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="laporan-keuangan-${ym}.pdf"` });
    return res.send(await financePdf(ym));
  }
  res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="laporan-keuangan-${ym}.xlsx"` });
  res.send(await financeXlsx(ym));
});

export default router;
