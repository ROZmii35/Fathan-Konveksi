// API pembukuan (halaman sesuai sheet Excel mitra). Seluruhnya hanya untuk pemilik dan setiap perubahan dicatat di audit trail.
import { Router } from 'express';
import { z } from 'zod';
import { db, now, today } from '../db/knex.js';
import { parse, paramId, id, money, isoDate, text, reqText, HttpError } from '../lib/http.js';
import { requireRole, enforce } from '../security/access.js';
import { audit } from '../security/audit.js';
import { ACC, DEFAULT_SETTINGS, DEPRECIATION, cashAccount, debtView, getAccounts, getSettings, loadLedger, payrollNet, purchaseNet } from '../services/ledger.js';
import * as books from '../services/books.js';
import { booksXlsx } from '../services/books-xlsx.js';

const router = Router();
router.use('/finance/books', requireRole('owner'));
const at = (p) => `/finance/books${p}`;

const Period = z.object({ year: z.coerce.number().int().min(2000).max(2100).optional(), month: z.coerce.number().int().min(0).max(12).optional() });
const period = (req) => {
  const q = parse(Period, { year: req.query.year, month: req.query.month });
  return { year: q.year || Number(today().slice(0, 4)), month: q.month || 0 };
};
const pastDate = isoDate.refine((d) => !Number.isNaN(Date.parse(d)) && d >= '2000-01-01', 'Tanggal tidak valid.').refine((d) => d <= today(), 'Tanggal tidak boleh di masa depan.');
const anyDate = isoDate.refine((d) => !Number.isNaN(Date.parse(d)), 'Tanggal tidak valid.');
const rupiah = z.coerce.number().int('Nominal harus bilangan bulat rupiah.').min(0, 'Nominal tidak boleh negatif.').max(10_000_000_000).default(0);
const qty = z.coerce.number().positive('Kuantitas harus lebih dari 0.').max(1e7);
const code = z.string().trim().regex(/^\d-\d{5}$/, 'Nomor akun tidak valid.');
const pct = z.coerce.number().min(0).max(100).default(0);
const newId = (r) => r.id ?? r;

async function account(c, trx = db) {
  const a = await trx('accounts').where({ code: c }).first();
  if (!a) throw new HttpError(422, `Akun ${c} tidak ditemukan.`);
  return a;
}
async function debtNumber(kind, date, trx) {
  const pre = `${kind === 'piutang' ? 'PU' : 'HU'}/`;
  const suf = `/${date.slice(0, 4)}`;
  const nums = (await trx('debts').where('number', 'like', `${pre}%${suf}`).select('number')).map((r) => Number(r.number.slice(pre.length, -suf.length)) || 0);
  return `${pre}${String(Math.max(0, ...nums) + 1).padStart(3, '0')}${suf}`;
}
async function removable(req, table, message = 'Data tidak ditemukan.') {
  const t = await db(table).where({ id: paramId(req) }).first();
  if (!t) throw new HttpError(404, message);
  await enforce(req, 'finance:delete', { ...t, __entity: table }); // ABAC: transaksi lama sudah tutup buku
  return t;
}
async function assertUnpaid(debtId) {
  if (!debtId) return;
  if (await db('journal_lines').where({ debt_id: debtId }).first()) throw new HttpError(409, 'Sudah ada pembayaran untuk catatan ini. Hapus jurnal pembayarannya lebih dulu.');
}
async function changeStock(trx, materialId, delta, msg) {
  const m = await trx('raw_materials').where({ id: materialId }).first();
  if (!m) throw new HttpError(404, 'Barang tidak ditemukan.');
  const next = Math.round((Number(m.stock) + delta) * 1000) / 1000;
  if (next < 0) throw new HttpError(409, msg || `Stok ${m.material_name} ${m.color} tidak cukup (tersisa ${Number(m.stock)} ${m.unit}).`);
  const ok = await trx('raw_materials').where({ id: m.id, stock: m.stock }).update({ stock: next, updated_at: now() });
  if (!ok) throw new HttpError(409, 'Stok baru saja berubah, silakan ulangi.');
  return m;
}

// ---------- Laporan ----------
router.get(at('/dashboard'), async (req, res) => { const { year, month } = period(req); res.json(await books.mainDashboard(year, month)); });
router.get(at('/laba-rugi'), async (req, res) => { const L = await loadLedger(); res.json({ ...books.profitLossReport(L, period(req).year), years: books.years(L.lines) }); });
router.get(at('/neraca'), async (req, res) => { const L = await loadLedger(); res.json({ ...books.balanceSheet(L, period(req).year), years: books.years(L.lines) }); });
router.get(at('/arus-kas'), async (req, res) => { const L = await loadLedger(); res.json({ ...books.cashFlow(L, period(req).year), years: books.years(L.lines) }); });
router.get(at('/laba-rugi/pesanan/:id'), async (req, res) => {
  const r = await books.projectProfit(await loadLedger(), paramId(req));
  if (!r) throw new HttpError(404, 'Pesanan tidak ditemukan.');
  res.json(r);
});
router.get(at('/buku-besar'), async (req, res) => {
  const c = parse(code, req.query.code);
  await account(c);
  res.json(books.generalLedger(await loadLedger(), c, period(req).year));
});
router.get(at('/export.xlsx'), async (req, res) => {
  const { year } = period(req);
  audit(req, 'REPORT_EXPORT', { description: `Pembukuan ${year} (xlsx)`, entity: 'report', entityId: String(year) });
  res.set({ 'Cache-Control': 'private, no-store', 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="pembukuan-fmk-${year}.xlsx"` });
  res.send(await booksXlsx(year));
});

// ---------- Jurnal umum ----------
router.get(at('/jurnal'), async (req, res) => { const { year, month } = period(req); const L = await loadLedger(); res.json({ ...books.journal(L, year, month), years: books.years(L.lines) }); });

const LineIn = z.object({
  account_code: code, debit: rupiah, credit: rupiah, order_id: id.nullish(), debt_id: id.nullish(),
  asset_note: z.enum(['Pembelian Aset Tetap', 'Penjualan Aset Tetap']).nullish(),
}).refine((l) => (l.debit > 0) !== (l.credit > 0), 'Setiap baris diisi salah satu: debet atau kredit.');
const JournalIn = z.object({ date: pastDate, description: reqText(255, 'Isi deskripsi transaksi.'), lines: z.array(LineIn).min(2, 'Jurnal minimal dua baris.').max(30) });

async function insertJournal(trx, req, b) {
  const debit = b.lines.reduce((s, l) => s + l.debit, 0);
  const credit = b.lines.reduce((s, l) => s + l.credit, 0);
  if (debit !== credit) throw new HttpError(422, `Jurnal belum seimbang: debet Rp${debit.toLocaleString('id-ID')}, kredit Rp${credit.toLocaleString('id-ID')}.`);
  const [r] = await trx('journal_entries').insert({ entry_date: b.date, description: b.description, user_id: req.user.id, created_at: now() }).returning('id');
  for (const l of b.lines) {
    await account(l.account_code, trx);
    if (l.order_id && !(await trx('orders').where({ id: l.order_id }).first('id'))) throw new HttpError(404, 'Pesanan tidak ditemukan.');
    if (l.debt_id) {
      const d = await trx('debts').where({ id: l.debt_id }).first();
      if (!d) throw new HttpError(404, 'Nomor piutang/hutang tidak ditemukan.');
      if (d.account_code !== l.account_code) throw new HttpError(422, `Nomor ${d.number} hanya bisa dipakai di baris akun ${d.account_code}.`);
    }
    await trx('journal_lines').insert({ entry_id: newId(r), account_code: l.account_code, debit: l.debit, credit: l.credit, order_id: l.order_id || null, debt_id: l.debt_id || null, asset_note: l.asset_note || null });
  }
  return newId(r);
}
router.post(at('/jurnal'), async (req, res) => {
  const b = parse(JournalIn, req.body);
  const jid = await db.transaction((trx) => insertJournal(trx, req, b));
  audit(req, 'JOURNAL_CREATE', { description: b.description, entity: 'journal', entityId: jid });
  res.status(201).json({ id: jid });
});
router.delete(at('/jurnal/:id'), async (req, res) => {
  const t = await removable(req, 'journal_entries', 'Jurnal tidak ditemukan.');
  await db.transaction(async (trx) => {
    await trx('journal_lines').where({ entry_id: t.id }).del();
    await trx('journal_entries').where({ id: t.id }).del();
  });
  audit(req, 'JOURNAL_DELETE', { description: t.description, entity: 'journal', entityId: t.id });
  res.json({ ok: true });
});

// ---------- Piutang & hutang ----------
router.get(at('/piutang'), async (_req, res) => res.json(await books.receivables(await loadLedger())));
router.get(at('/hutang'), async (_req, res) => res.json(books.debtList(await loadLedger(), 'hutang')));

const DebtIn = z.object({
  kind: z.enum(['piutang', 'hutang']), date: pastDate, account_code: code, party: reqText(150, 'Isi nama pihak terkait.'), description: text(200).optional().default(''),
  due_date: anyDate.nullish(), principal: money, interest_pct: pct, contra_code: code,
});
const DEBT_CATS = { piutang: ['Akun Piutang', 'Aktiva Lancar Lainnya'], hutang: ['Kewajiban Usaha'] };
router.post(at('/debts'), async (req, res) => {
  const b = parse(DebtIn, req.body);
  if (!DEBT_CATS[b.kind].includes((await account(b.account_code)).category)) throw new HttpError(422, `Pilih akun ${b.kind} yang sesuai.`);
  if (b.contra_code !== ACC.opening) await cashAccount(b.contra_code);
  if (b.due_date && b.due_date < b.date) throw new HttpError(422, 'Jatuh tempo tidak boleh sebelum tanggal dibuat.');
  const out = await db.transaction(async (trx) => {
    const number = await debtNumber(b.kind, b.date, trx);
    const [r] = await trx('debts').insert({
      kind: b.kind, number, debt_date: b.date, account_code: b.account_code, party: b.party, description: b.description, due_date: b.due_date || null,
      principal: b.principal, interest_pct: b.interest_pct, contra_code: b.contra_code, user_id: req.user.id, created_at: now(),
    }).returning('id');
    return { id: newId(r), number };
  });
  audit(req, 'DEBT_CREATE', { description: `${out.number} ${b.party} Rp${b.principal}`, entity: 'debt', entityId: out.id });
  res.status(201).json(out);
});
router.post(at('/debts/:id/payments'), async (req, res) => {
  const b = parse(z.object({ date: pastDate, amount: money, pay_code: code }), req.body);
  const d = await db('debts').where({ id: paramId(req) }).first();
  if (!d) throw new HttpError(404, 'Data tidak ditemukan.');
  await cashAccount(b.pay_code);
  if (b.date < d.debt_date) throw new HttpError(422, 'Tanggal pembayaran tidak boleh sebelum tanggal dibuat.');
  const left = debtView(d, (await loadLedger()).lines).remaining;
  if (b.amount > left) throw new HttpError(422, `Nominal melebihi sisa ${d.kind} (Rp${left.toLocaleString('id-ID')}).`);
  const inn = d.kind === 'piutang';
  const main = { account_code: d.account_code, debit: inn ? 0 : b.amount, credit: inn ? b.amount : 0, debt_id: d.id };
  const cash = { account_code: b.pay_code, debit: inn ? b.amount : 0, credit: inn ? 0 : b.amount };
  const jid = await db.transaction((trx) => insertJournal(trx, req, { date: b.date, description: `${inn ? 'Pelunasan piutang' : 'Pembayaran hutang'} ${d.number} ${d.party}`.slice(0, 255), lines: inn ? [cash, main] : [main, cash] }));
  audit(req, 'DEBT_PAYMENT', { description: `${d.number} Rp${b.amount}`, entity: 'debt', entityId: d.id });
  res.status(201).json({ id: jid });
});
router.delete(at('/debts/:id'), async (req, res) => {
  const d = await removable(req, 'debts');
  if (!d.contra_code) throw new HttpError(409, 'Catatan ini dibuat dari pembelian/penjualan barang. Hapus dari halaman Persediaan.');
  await assertUnpaid(d.id);
  await db('debts').where({ id: d.id }).del();
  audit(req, 'DEBT_DELETE', { description: `${d.number} ${d.party}`, entity: 'debt', entityId: d.id });
  res.json({ ok: true });
});

// ---------- Persediaan ----------
router.get(at('/persediaan'), async (_req, res) => res.json(books.inventory(await loadLedger())));

const PurchaseIn = z.object({
  date: pastDate, vendor: reqText(150, 'Isi nama vendor.'), material_id: id, quantity: qty, unit_price: money, shipping: rupiah, return_amount: rupiah, discount: rupiah,
  damaged: z.coerce.number().min(0).max(1e7).default(0), pay_code: code.nullish(), due_date: anyDate.nullish(),
});
router.post(at('/persediaan/pembelian'), async (req, res) => {
  const b = parse(PurchaseIn, req.body);
  if (b.damaged > b.quantity) throw new HttpError(422, 'Kuantitas rusak melebihi kuantitas pembelian.');
  const net = purchaseNet(b);
  if (net <= 0) throw new HttpError(422, 'Return dan potongan melebihi nilai pembelian.');
  if (b.pay_code) await cashAccount(b.pay_code);
  const out = await db.transaction(async (trx) => {
    const m = await changeStock(trx, b.material_id, b.quantity - b.damaged);
    let debtId = null;
    if (!b.pay_code) {
      const [d] = await trx('debts').insert({
        kind: 'hutang', number: await debtNumber('hutang', b.date, trx), debt_date: b.date, account_code: ACC.payable, party: b.vendor, description: `Pembelian ${m.material_name} ${m.color}`,
        due_date: b.due_date || null, principal: net, interest_pct: 0, contra_code: null, user_id: req.user.id, created_at: now(),
      }).returning('id');
      debtId = newId(d);
    }
    const [r] = await trx('stock_purchases').insert({
      purchase_date: b.date, vendor: b.vendor, material_id: m.id, quantity: b.quantity, unit_price: b.unit_price, shipping: b.shipping, return_amount: b.return_amount, discount: b.discount,
      pay_code: b.pay_code || null, debt_id: debtId, user_id: req.user.id, created_at: now(),
    }).returning('id');
    const pid = newId(r);
    const mv = { material_id: m.id, user_id: req.user.id, move_date: b.date, purchase_id: pid, created_at: now() };
    await trx('inventory_movements').insert({ ...mv, movement_type: 'masuk', quantity: b.quantity, note: `Pembelian dari ${b.vendor}`.slice(0, 255) });
    if (b.damaged > 0) await trx('inventory_movements').insert({ ...mv, movement_type: 'keluar', quantity: b.damaged, is_damage: true, note: 'Rusak/cacat saat diterima' });
    return { pid, m };
  });
  audit(req, 'STOCK_PURCHASE', { description: `${out.m.material_name} ${out.m.color} ${b.quantity} ${out.m.unit} Rp${net}`, entity: 'stock_purchase', entityId: out.pid });
  res.status(201).json({ id: out.pid });
});
router.delete(at('/persediaan/pembelian/:id'), async (req, res) => {
  const p = await removable(req, 'stock_purchases');
  await assertUnpaid(p.debt_id);
  await db.transaction(async (trx) => {
    const mv = await trx('inventory_movements').where({ purchase_id: p.id });
    const delta = mv.reduce((s, x) => s + (x.movement_type === 'masuk' ? -1 : 1) * Number(x.quantity), 0);
    await changeStock(trx, p.material_id, delta, 'Barang dari pembelian ini sudah terpakai, jadi tidak bisa dihapus.');
    await trx('inventory_movements').where({ purchase_id: p.id }).del();
    await trx('stock_purchases').where({ id: p.id }).del();
    if (p.debt_id) await trx('debts').where({ id: p.debt_id }).del();
  });
  audit(req, 'STOCK_PURCHASE_DELETE', { description: `Pembelian dari ${p.vendor}`, entity: 'stock_purchase', entityId: p.id });
  res.json({ ok: true });
});

const SaleIn = z.object({
  date: pastDate, activity: z.enum(['Penjualan', 'Pemindahan', 'Penggunaan']), order_no: reqText(60, 'Isi nomor order.'), material_id: id, customer_name: text(150).optional().default(''),
  quantity: qty, unit_cost: rupiah, margin_pct: z.coerce.number().min(0).max(99).default(0), unit_price: rupiah, note: text(255).optional().default(''), pay_code: code.nullish(), due_date: anyDate.nullish(),
});
router.post(at('/persediaan/keluar'), async (req, res) => {
  const b = parse(SaleIn, req.body);
  const isSale = b.activity === 'Penjualan';
  if (isSale && b.unit_price <= 0) throw new HttpError(422, 'Isi harga jual.');
  if (isSale && !b.customer_name) throw new HttpError(422, 'Isi nama pelanggan.');
  if (isSale && b.pay_code) await cashAccount(b.pay_code);
  const out = await db.transaction(async (trx) => {
    const m = await changeStock(trx, b.material_id, -b.quantity);
    let debtId = null;
    if (isSale && !b.pay_code) {
      const [d] = await trx('debts').insert({
        kind: 'piutang', number: await debtNumber('piutang', b.date, trx), debt_date: b.date, account_code: ACC.receivable, party: b.customer_name, description: `Penjualan ${b.order_no}`,
        due_date: b.due_date || null, principal: Math.round(b.quantity * b.unit_price), interest_pct: 0, contra_code: null, user_id: req.user.id, created_at: now(),
      }).returning('id');
      debtId = newId(d);
    }
    const [r] = await trx('goods_sales').insert({
      sale_date: b.date, activity: b.activity, order_no: b.order_no, material_id: m.id, customer_name: b.customer_name, quantity: b.quantity, unit_cost: b.unit_cost,
      margin_pct: b.margin_pct, unit_price: isSale ? b.unit_price : 0, note: b.note, pay_code: isSale ? b.pay_code || null : null, debt_id: debtId, user_id: req.user.id, created_at: now(),
    }).returning('id');
    await trx('inventory_movements').insert({
      material_id: m.id, movement_type: 'keluar', quantity: b.quantity, user_id: req.user.id, move_date: b.date, sale_id: newId(r), note: `${b.activity} ${b.order_no}`, created_at: now(),
    });
    return { sid: newId(r), m };
  });
  audit(req, 'STOCK_SALE', { description: `${b.activity} ${b.order_no}: ${out.m.material_name} ${b.quantity} ${out.m.unit}`, entity: 'goods_sale', entityId: out.sid });
  res.status(201).json({ id: out.sid });
});
router.delete(at('/persediaan/keluar/:id'), async (req, res) => {
  const s = await removable(req, 'goods_sales');
  await assertUnpaid(s.debt_id);
  await db.transaction(async (trx) => {
    await changeStock(trx, s.material_id, Number(s.quantity));
    await trx('inventory_movements').where({ sale_id: s.id }).del();
    await trx('goods_sales').where({ id: s.id }).del();
    if (s.debt_id) await trx('debts').where({ id: s.debt_id }).del();
  });
  audit(req, 'STOCK_SALE_DELETE', { description: s.order_no, entity: 'goods_sale', entityId: s.id });
  res.json({ ok: true });
});

// ---------- Gaji ----------
router.get(at('/gaji'), async (req, res) => res.json(await books.payrollList(period(req).year)));
const EmployeeIn = z.object({ name: reqText(150, 'Nama karyawan wajib diisi.'), nik: text(40).optional().default(''), position: reqText(100, 'Isi jabatan.'), is_active: z.boolean().default(true) });
router.post(at('/karyawan'), async (req, res) => {
  const b = parse(EmployeeIn, req.body);
  const [r] = await db('employees').insert({ ...b, created_at: now() }).returning('id');
  audit(req, 'EMPLOYEE_CREATE', { description: b.name, entity: 'employee', entityId: newId(r) });
  res.status(201).json({ id: newId(r) });
});
router.put(at('/karyawan/:id'), async (req, res) => {
  const b = parse(EmployeeIn, req.body);
  if (!(await db('employees').where({ id: paramId(req) }).update(b))) throw new HttpError(404, 'Karyawan tidak ditemukan.');
  audit(req, 'EMPLOYEE_UPDATE', { description: b.name, entity: 'employee', entityId: req.params.id });
  res.json({ ok: true });
});
const PayrollIn = z.object({ employee_id: id, date: pastDate, base: rupiah, overtime: rupiah, allowance: rupiah, bonus: rupiah, tax: rupiah, absence: rupiah, bpjs: rupiah, pay_code: code });
router.post(at('/gaji'), async (req, res) => {
  const { date, ...b } = parse(PayrollIn, req.body);
  await cashAccount(b.pay_code);
  const e = await db('employees').where({ id: b.employee_id }).first();
  if (!e) throw new HttpError(404, 'Karyawan tidak ditemukan.');
  if (payrollNet(b) <= 0) throw new HttpError(422, 'Gaji bersih harus lebih dari 0.');
  if (await db('payrolls').where({ employee_id: e.id, pay_date: date }).first()) throw new HttpError(409, `Gaji ${e.name} pada tanggal ini sudah dicatat.`);
  const [r] = await db('payrolls').insert({ ...b, pay_date: date, user_id: req.user.id, created_at: now() }).returning('id');
  audit(req, 'PAYROLL_CREATE', { description: `Gaji ${e.name} ${date}`, entity: 'payroll', entityId: newId(r) });
  res.status(201).json({ id: newId(r) });
});
router.delete(at('/gaji/:id'), async (req, res) => {
  const t = await removable(req, 'payrolls');
  await db('payrolls').where({ id: t.id }).del();
  audit(req, 'PAYROLL_DELETE', { description: `Gaji ${t.pay_date}`, entity: 'payroll', entityId: t.id });
  res.json({ ok: true });
});

// ---------- Aset & depresiasi ----------
router.get(at('/aset'), async (_req, res) => { const L = await loadLedger(); res.json({ ...books.assetList(L), types: books.assetTypes(L) }); });
const AssetIn = z.object({
  code: reqText(20, 'Isi kode aset.'), name: reqText(150, 'Isi nama aset.'), account_code: code.refine((c) => c in DEPRECIATION, 'Pilih jenis aset.'), purchase_date: pastDate,
  amount: money, life_years: z.coerce.number().min(0.5, 'Umur manfaat minimal 0,5 tahun.').max(100), residual: rupiah, contra_code: code,
});
router.post(at('/aset'), async (req, res) => {
  const b = parse(AssetIn, req.body);
  if (b.residual > b.amount) throw new HttpError(422, 'Nilai residu melebihi nilai perolehan.');
  if (b.contra_code !== ACC.opening) await cashAccount(b.contra_code);
  if (await db('fixed_assets').where({ code: b.code }).first()) throw new HttpError(409, 'Kode aset sudah dipakai.');
  const [r] = await db('fixed_assets').insert({ ...b, user_id: req.user.id, created_at: now() }).returning('id');
  audit(req, 'ASSET_CREATE', { description: `${b.code} ${b.name} Rp${b.amount}`, entity: 'asset', entityId: newId(r) });
  res.status(201).json({ id: newId(r) });
});
router.delete(at('/aset/:id'), async (req, res) => {
  const t = await removable(req, 'fixed_assets');
  await db('fixed_assets').where({ id: t.id }).del();
  audit(req, 'ASSET_DELETE', { description: `${t.code} ${t.name}`, entity: 'asset', entityId: t.id });
  res.json({ ok: true });
});

// ---------- Pendapatan & data klien ----------
router.get(at('/pendapatan'), async (req, res) => { const L = await loadLedger(); res.json({ ...(await books.projects(L, period(req).year)), years: books.years(L.lines) }); });
router.put(at('/pendapatan/:id'), async (req, res) => {
  const b = parse(z.object({ ppn_pct: pct, pph_pct: pct, description: text(500).optional().default('') }), req.body);
  const o = await db('orders').where({ id: paramId(req) }).first();
  if (!o) throw new HttpError(404, 'Pesanan tidak ditemukan.');
  await db('order_finance').insert({ order_id: o.id, ...b }).onConflict('order_id').merge();
  audit(req, 'ORDER_TAX_UPDATE', { description: `${o.order_number}: PPN ${b.ppn_pct}%, PPh ${b.pph_pct}%`, entity: 'order', entityId: o.id });
  res.json({ ok: true });
});
router.get(at('/klien'), async (req, res) => {
  audit(req, 'PII_VIEW', { description: 'Melihat bank data klien', entity: 'customer' });
  res.json(await books.clients());
});
router.put(at('/klien/:id'), async (req, res) => {
  const b = parse(z.object({ city: text(100).default(''), postal_code: text(10).default(''), payment_pref: text(50).default(''), bank_name: text(60).default('') }), req.body);
  if (!(await db('customers').where({ id: paramId(req) }).update(b))) throw new HttpError(404, 'Klien tidak ditemukan.');
  audit(req, 'CUSTOMER_UPDATE', { description: 'Data klien (kota/pembayaran)', entity: 'customer', entityId: req.params.id });
  res.json({ ok: true });
});

// ---------- Setup ----------
router.get(at('/setup'), async (_req, res) => {
  res.json({
    accounts: await getAccounts(), settings: await getSettings(),
    categories: (await db('expense_categories').orderBy('id')).map((c) => ({ id: c.id, name: c.name, account_code: c.account_code || ACC.officeOther })),
    orders: await db('orders').join('customers as c', 'c.id', 'orders.customer_id').whereNotIn('orders.status', ['pengajuan', 'penawaran', 'dibatalkan'])
      .orderBy('orders.id', 'desc').select('orders.id', 'orders.order_number', 'c.name as customer'),
    debts: await db('debts').orderBy('id', 'desc').select('id', 'kind', 'number', 'party', 'account_code'),
  });
});
router.put(at('/setup'), async (req, res) => {
  const b = parse(z.object(Object.fromEntries(Object.keys(DEFAULT_SETTINGS).map((k) => [k, text(300).optional()]))), req.body);
  for (const k of ['cash_tunai', 'cash_transfer', 'cash_qris', 'cash_default']) if (b[k] !== undefined) await cashAccount(b[k]);
  await db.transaction(async (trx) => {
    for (const [key, value] of Object.entries(b)) if (value !== undefined) await trx('settings').insert({ key, value }).onConflict('key').merge();
  });
  audit(req, 'SETTINGS_UPDATE', { description: `Setup pembukuan: ${Object.keys(b).join(', ')}`.slice(0, 250), entity: 'settings' });
  res.json(await getSettings());
});
const CATEGORY_ACTIVITY = {
  'Kas & Bank': 'Operasi', 'Akun Piutang': 'Operasi', Persediaan: 'Operasi', 'Aktiva Lancar Lainnya': 'Operasi', 'Aktiva Tetap': 'Investasi', 'Depresiasi & Amortisasi': 'Investasi',
  'Aktiva Lainnya': 'Investasi', 'Kewajiban Usaha': 'Pendanaan', Ekuitas: 'Pendanaan', Pendapatan: 'Operasi', 'Beban Pokok Pendapatan': 'Operasi', 'Beban Operasional': 'Operasi',
  'Pendapatan Lainnya': 'Operasi', 'Beban Lainnya': 'Operasi',
};
router.post(at('/akun'), async (req, res) => {
  const b = parse(z.object({ code, name: reqText(150, 'Isi nama akun.'), category: z.enum(Object.keys(CATEGORY_ACTIVITY)) }), req.body);
  if (await db('accounts').where({ code: b.code }).first()) throw new HttpError(409, 'Nomor akun sudah dipakai.');
  await db('accounts').insert({ ...b, cash_activity: CATEGORY_ACTIVITY[b.category], is_custom: true });
  audit(req, 'ACCOUNT_CREATE', { description: `${b.code} ${b.name}`, entity: 'account', entityId: b.code });
  res.status(201).json({ ok: true });
});
router.put(at('/kategori/:id'), async (req, res) => {
  const b = parse(z.object({ account_code: code }), req.body);
  if (!['Beban Pokok Pendapatan', 'Beban Operasional', 'Beban Lainnya'].includes((await account(b.account_code)).category)) throw new HttpError(422, 'Pilih akun beban.');
  if (!(await db('expense_categories').where({ id: paramId(req) }).update(b))) throw new HttpError(404, 'Kategori tidak ditemukan.');
  audit(req, 'EXPENSE_CATEGORY_UPDATE', { description: `Akun ${b.account_code}`, entity: 'expense_category', entityId: req.params.id });
  res.json({ ok: true });
});

export default router;
