// BUKU JURNAL: satu sumber angka untuk semua laporan (laba rugi, neraca, arus kas, buku besar, dashboard).
//
// Transaksi yang sudah ada di aplikasi (pembayaran, pesanan selesai, pengeluaran, pembelian stok, gaji, aset, dst.)
// TIDAK disalin ke tabel jurnal. Baris jurnalnya dihitung dari data aslinya setiap kali laporan dibuka, sehingga
// jurnal selalu cocok dengan data operasional. Hanya jurnal manual yang tersimpan di journal_entries/journal_lines.
// Setiap entri selalu seimbang (total debet = total kredit).
import { db, today, localDate, bool } from '../db/knex.js';
import { HttpError } from '../lib/http.js';
import { config } from '../config.js';

export const ACC = {
  receivable: '1-10100', stock: '1-10200', payable: '2-20100', accruedOther: '2-20399', unearned: '2-20203',
  vatOut: '2-20500', tax21: '2-20501', taxFinal: '2-20505', capital: '3-30000', opening: '3-30999',
  service: '4-40000', goods: '4-40100', cogs: '5-50000', salary: '6-60101', overtime: '6-60104', bonus: '6-60106',
  allowance: '6-60110', damaged: '6-60216', officeOther: '6-60300', taxExpense: '6-60223',
  interestIncome: '7-70000', otherIncome: '7-70099', interestExpense: '8-80000',
};

// jenis aset tetap -> [akun akumulasi penyusutan, akun beban penyusutan]. Tanah tidak disusutkan.
export const DEPRECIATION = {
  '1-10700': null,
  '1-10701': ['1-10751', '6-60500'], '1-10702': ['1-10752', '6-60501'], '1-10703': ['1-10753', '6-60502'],
  '1-10704': ['1-10754', '6-60503'], '1-10705': ['1-10755', '6-60504'], '1-10706': ['1-10756', '6-60599'],
  '1-10707': ['1-10757', '6-60300'],
};

export const DEFAULT_SETTINGS = {
  company_name: config.business.name, company_address: config.business.address, company_contact: `WhatsApp ${config.business.whatsapp}`,
  bank_name: '', bank_branch: '', bank_beneficiary: '', bank_account: '', bank_swift: '',
  signer_name: '', signer_title: 'Pemilik',
  cash_tunai: '1-10001', cash_transfer: '1-10004', cash_qris: '1-10004', cash_default: '1-10004',
};

export async function getSettings(trx = db) {
  const out = { ...DEFAULT_SETTINGS };
  for (const r of await trx('settings')) if (r.key in out) out[r.key] = r.value ?? '';
  return out;
}

export async function getAccounts(trx = db) {
  return (await trx('accounts').orderBy('code')).map((a) => ({
    id: a.id, code: a.code, name: a.name, category: a.category, cash_activity: a.cash_activity, is_custom: bool(a.is_custom),
  }));
}

export async function cashAccount(code, trx = db) {
  const a = await trx('accounts').where({ code }).first();
  if (!a || a.category !== 'Kas & Bank') throw new HttpError(422, 'Pilih akun kas atau bank yang valid.');
  return a;
}

const n = (v) => Number(v) || 0;
export const monthEnd = (y, m) => `${y}-${String(m).padStart(2, '0')}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
export const materialCode = (id) => `B${String(id).padStart(3, '0')}`;
export const materialLabel = (m) => [m.material_name, m.color !== '-' && m.color].filter(Boolean).join(' ');
export const purchaseNet = (p) => Math.round(n(p.quantity) * n(p.unit_price)) + n(p.shipping) - n(p.return_amount) - n(p.discount);

// ---------- Persediaan metode FIFO (masuk pertama, keluar pertama) ----------
// Stok yang sudah ada sebelum pembelian dicatat (tidak punya harga beli) dinilai Rp0 dan dipakai lebih dulu.
export function fifo(materials, movements, purchases) {
  const cost = new Map(); // id mutasi -> nilai barang keluar
  const lots = new Map(); // id pembelian -> { used, damaged, qty, value }
  const byMat = new Map(materials.map((m) => [n(m.id), []]));
  for (const mv of movements) byMat.get(n(mv.material_id))?.push(mv);
  const pById = new Map(purchases.map((p) => [n(p.id), p]));
  const EPS = 1e-6;
  for (const m of materials) {
    const list = byMat.get(n(m.id)).map((mv) => ({ ...mv, date: mv.move_date || localDate(new Date(mv.created_at)), q: n(mv.quantity) }))
      .sort((a, b) => a.date.localeCompare(b.date) || (a.movement_type === b.movement_type ? n(a.id) - n(b.id) : a.movement_type === 'masuk' ? -1 : 1));
    const net = list.reduce((s, x) => s + (x.movement_type === 'masuk' ? x.q : -x.q), 0);
    const queue = [];
    const opening = n(m.stock) - net;
    if (opening > EPS) queue.push({ left: opening, value: 0 });
    const take = (lot, q, damage) => {
      const qty = Math.min(lot.left, q);
      const v = lot.left - qty <= EPS ? lot.value : Math.round((lot.value * qty) / lot.left);
      lot.left -= qty;
      lot.value -= v;
      if (lot.ref) lot.ref[damage ? 'damaged' : 'used'] += qty;
      return [qty, v];
    };
    for (const x of list) {
      if (x.movement_type === 'masuk') {
        const p = x.purchase_id ? pById.get(n(x.purchase_id)) : null;
        const lot = { left: x.q, value: p ? purchaseNet(p) : 0, pid: p ? n(p.id) : null };
        if (p) { lot.ref = { used: 0, damaged: 0, lot }; lots.set(n(p.id), lot.ref); }
        queue.push(lot);
        continue;
      }
      let need = x.q;
      let total = 0;
      const damage = bool(x.is_damage);
      const order = damage && x.purchase_id ? [...queue].sort((a, b) => (b.pid === n(x.purchase_id)) - (a.pid === n(x.purchase_id))) : queue;
      for (const lot of order) {
        if (need <= EPS) break;
        if (lot.left <= EPS) continue;
        const [q, v] = take(lot, need, damage);
        need -= q;
        total += v;
      }
      cost.set(n(x.id), total);
    }
  }
  return { cost, lots };
}

export function depreciationSchedule(a, until = today()) {
  const map = DEPRECIATION[a.account_code];
  const months = Math.max(Math.round(n(a.life_years) * 12), 1);
  const base = n(a.amount) - n(a.residual);
  if (!map || base <= 0) return { perMonth: 0, months: 0, rows: [] };
  const perMonth = Math.round(base / months);
  const rows = [];
  let y = Number(a.purchase_date.slice(0, 4));
  let m = Number(a.purchase_date.slice(5, 7));
  for (let i = 1; i <= months; i++) {
    const date = monthEnd(y, m);
    if (date > until) break;
    rows.push({ date, amount: i === months ? base - perMonth * (months - 1) : perMonth });
    if (++m > 12) { m = 1; y += 1; }
  }
  return { perMonth, months, rows };
}

export async function loadLedger(trx = db) {
  const [accounts, settings, payments, incomes, expenses, orderFin, orders, debts, materials, movements, purchases, sales, payrolls, assets, jEntries, jLines] = await Promise.all([
    getAccounts(trx), getSettings(trx),
    trx('payments').where({ status: 'terverifikasi' }).orderBy('id'),
    trx('incomes').orderBy('id'),
    trx('expenses').join('expense_categories as c', 'c.id', 'expenses.category_id').select('expenses.*', 'c.name as category', 'c.account_code').orderBy('expenses.id'),
    trx('order_finance'),
    trx('orders').join('customers', 'customers.id', 'orders.customer_id').select('orders.id', 'orders.order_number', 'customers.name as customer'),
    trx('debts').orderBy('id'), trx('raw_materials'), trx('inventory_movements').orderBy('id'), trx('stock_purchases').orderBy('id'),
    trx('goods_sales').orderBy('id'),
    trx('payrolls').join('employees as e', 'e.id', 'payrolls.employee_id').select('payrolls.*', 'e.name as employee').orderBy('payrolls.id'),
    trx('fixed_assets').orderBy('id'), trx('journal_entries').orderBy('id'), trx('journal_lines').orderBy('id'),
  ]);
  const acc = new Map(accounts.map((a) => [a.code, a]));
  const ord = new Map(orders.map((o) => [n(o.id), o]));
  const fin = new Map(orderFin.map((o) => [n(o.order_id), o]));
  const debt = new Map(debts.map((d) => [n(d.id), d]));
  const mat = new Map(materials.map((m) => [n(m.id), m]));
  const sale = new Map(sales.map((s) => [n(s.id), s]));
  const lines = [];

  // lines: [kode akun, debet, kredit, tambahan]. Baris nol dibuang.
  const post = (key, source, date, description, seq, rows) => {
    for (const [code, debit, credit, extra] of rows) {
      if (!debit && !credit) continue;
      const a = acc.get(code);
      const d = extra?.debt_id ? debt.get(n(extra.debt_id)) : null;
      const o = extra?.order_id ? ord.get(n(extra.order_id)) : null;
      lines.push({
        key, source, date, seq, description, code, name: a?.name || code, category: a?.category || '-', activity: a?.cash_activity || '-',
        debit, credit, order_id: o ? n(o.id) : null, order_number: o?.order_number || null,
        debt_id: d ? n(d.id) : null, debt_number: d?.number || null, debt_kind: d?.kind || null,
        asset_note: extra?.asset_note || null, expense_category: extra?.expense_category || null, stock_cost: Boolean(extra?.stock_cost),
      });
    }
  };
  const payCash = (method) => (method === 'Tunai' ? settings.cash_tunai : method === 'QRIS' ? settings.cash_qris : settings.cash_transfer);

  // Pesanan: uang yang masuk sebelum pesanan selesai = pendapatan diterima di muka; saat selesai diakui jadi pendapatan.
  const doneOn = new Map(incomes.filter((i) => i.source === 'pesanan' && i.order_id).map((i) => [n(i.order_id), i.income_date]));
  const prepaid = new Map();
  for (const p of payments) {
    const oid = n(p.order_id);
    const done = doneOn.get(oid);
    const before = !done || p.payment_date <= done;
    if (before && done) prepaid.set(oid, (prepaid.get(oid) || 0) + n(p.amount));
    const o = ord.get(oid);
    post(`p${p.id}`, 'Pembayaran pesanan', p.payment_date, `${p.payment_type} ${o?.customer || ''}`.trim(), 1, [
      [payCash(p.payment_method), n(p.amount), 0, { order_id: oid }],
      [before ? ACC.unearned : ACC.receivable, 0, n(p.amount), { order_id: oid }],
    ]);
  }
  for (const i of incomes) {
    const amount = n(i.amount);
    if (i.source === 'pesanan') {
      const oid = n(i.order_id);
      const f = fin.get(oid);
      const dpp = Math.round(amount / (1 + n(f?.ppn_pct) / 100));
      const pph = Math.round((dpp * n(f?.pph_pct)) / 100);
      const pre = Math.min(prepaid.get(oid) || 0, amount);
      const x = { order_id: oid };
      post(`o${i.id}`, 'Pesanan selesai', i.income_date, i.description || 'Pesanan selesai', 2, [
        [ACC.unearned, pre, 0, x], [ACC.receivable, amount - pre, 0, x], [ACC.service, 0, dpp, x], [ACC.vatOut, 0, amount - dpp, x],
        [ACC.taxExpense, pph, 0, x], [ACC.taxFinal, 0, pph, x],
      ]);
    } else {
      const code = i.source === 'modal' ? ACC.capital : i.source === 'lainnya' ? ACC.otherIncome : ACC.goods;
      post(`i${i.id}`, 'Buku kas', i.income_date, i.description || 'Pemasukan', 1, [[i.pay_code || settings.cash_default, amount, 0], [code, 0, amount]]);
    }
  }
  for (const e of expenses) {
    const x = { order_id: e.order_id };
    post(`e${e.id}`, 'Buku kas', e.expense_date, e.description || e.category, 1, [
      [e.account_code || ACC.officeOther, n(e.amount), 0, { ...x, expense_category: e.category }], [e.pay_code || settings.cash_default, 0, n(e.amount), x],
    ]);
  }

  for (const d of debts) {
    const x = { debt_id: d.id };
    const interest = Math.round((n(d.principal) * n(d.interest_pct)) / 100);
    const owed = n(d.principal);
    const what = `${d.party}${d.description ? ` - ${d.description}` : ''}`;
    if (d.kind === 'piutang') {
      if (d.contra_code) post(`d${d.id}`, 'Piutang', d.debt_date, `Piutang ${what}`, 1, [[d.account_code, owed, 0, x], [d.contra_code, 0, owed]]);
      post(`db${d.id}`, 'Piutang', d.debt_date, `Bunga piutang ${d.number}`, 2, [[d.account_code, interest, 0, x], [ACC.interestIncome, 0, interest]]);
    } else {
      if (d.contra_code) post(`d${d.id}`, 'Hutang', d.debt_date, `Hutang ${what}`, 1, [[d.contra_code, owed, 0], [d.account_code, 0, owed, x]]);
      post(`db${d.id}`, 'Hutang', d.debt_date, `Bunga hutang ${d.number}`, 2, [[ACC.interestExpense, interest, 0], [d.account_code, 0, interest, x]]);
    }
  }

  for (const p of purchases) {
    const v = purchaseNet(p);
    post(`b${p.id}`, 'Pembelian barang', p.purchase_date, `Pembelian ${materialLabel(mat.get(n(p.material_id)))} dari ${p.vendor}`, 1, [
      [ACC.stock, v, 0], p.debt_id ? [ACC.payable, 0, v, { debt_id: p.debt_id }] : [p.pay_code, 0, v],
    ]);
  }
  for (const s of sales.filter((x) => x.activity === 'Penjualan')) {
    const v = Math.round(n(s.quantity) * n(s.unit_price));
    post(`s${s.id}`, 'Penjualan barang', s.sale_date, `Penjualan ${materialLabel(mat.get(n(s.material_id)))} (${s.order_no})`, 1, [
      s.debt_id ? [ACC.receivable, v, 0, { debt_id: s.debt_id }] : [s.pay_code, v, 0], [ACC.goods, 0, v],
    ]);
  }
  const stock = fifo(materials, movements, purchases);
  for (const mv of movements) {
    const v = stock.cost.get(n(mv.id)) || 0;
    if (!v) continue;
    const damage = bool(mv.is_damage);
    const s = mv.sale_id ? sale.get(n(mv.sale_id)) : null;
    const x = { order_id: mv.order_id, stock_cost: !damage };
    post(`m${mv.id}`, 'Barang keluar', mv.move_date || localDate(new Date(mv.created_at)),
      `${damage ? 'Barang rusak' : s ? `Harga pokok ${s.order_no}` : 'Pemakaian bahan'}: ${materialLabel(mat.get(n(mv.material_id)))}`, 3,
      [[damage ? ACC.damaged : ACC.cogs, v, 0, x], [ACC.stock, 0, v]]);
  }

  for (const g of payrolls) {
    const net = payrollNet(g);
    post(`g${g.id}`, 'Gaji karyawan', g.pay_date, `Gaji ${g.employee}`, 1, [
      [ACC.salary, n(g.base) - n(g.absence), 0], [ACC.overtime, n(g.overtime), 0], [ACC.allowance, n(g.allowance), 0], [ACC.bonus, n(g.bonus), 0],
      [ACC.tax21, 0, n(g.tax)], [ACC.accruedOther, 0, n(g.bpjs)], [g.pay_code, 0, net],
    ]);
  }

  for (const a of assets) {
    post(`a${a.id}`, 'Aset tetap', a.purchase_date, `Perolehan ${a.name}`, 1, [
      [a.account_code, n(a.amount), 0, { asset_note: 'Pembelian Aset Tetap' }], [a.contra_code, 0, n(a.amount)],
    ]);
    const map = DEPRECIATION[a.account_code];
    depreciationSchedule(a).rows.forEach((r, i) => post(`ad${a.id}-${i}`, 'Penyusutan', r.date, `Penyusutan ${a.name}`, 4, [[map[1], r.amount, 0], [map[0], 0, r.amount]]));
  }

  const jl = new Map();
  for (const l of jLines) { const k = n(l.entry_id); if (!jl.has(k)) jl.set(k, []); jl.get(k).push(l); }
  for (const j of jEntries) {
    post(`j${j.id}`, 'Jurnal manual', j.entry_date, j.description, 2,
      (jl.get(n(j.id)) || []).map((l) => [l.account_code, n(l.debit), n(l.credit), { order_id: l.order_id, debt_id: l.debt_id, asset_note: l.asset_note }]));
  }

  lines.sort((a, b) => a.date.localeCompare(b.date) || a.seq - b.seq); // sort stabil: baris satu entri tetap berurutan
  return { lines, accounts, acc, settings, raw: { payments, incomes, debts, materials, movements, purchases, sales, assets, stock, prepaid, doneOn } };
}

export const payrollGross = (g) => n(g.base) + n(g.overtime) + n(g.allowance) + n(g.bonus);
export const payrollNet = (g) => payrollGross(g) - n(g.tax) - n(g.absence) - n(g.bpjs);

// Sisa piutang/hutang dihitung dari jurnal: semua baris yang mengurangi akun piutang/hutang dengan nomor tersebut.
export function debtView(d, lines) {
  const interest = Math.round((n(d.principal) * n(d.interest_pct)) / 100);
  const total = n(d.principal) + interest;
  const paid = lines.filter((l) => l.debt_id === n(d.id) && l.code === d.account_code)
    .reduce((s, l) => s + (d.kind === 'piutang' ? l.credit : l.debit), 0);
  return {
    id: d.id, kind: d.kind, number: d.number, date: d.debt_date, account_code: d.account_code, party: d.party, description: d.description || '',
    due_date: d.due_date, principal: n(d.principal), interest_pct: n(d.interest_pct), interest, total, paid, remaining: total - paid,
    linked: !d.contra_code,
  };
}
