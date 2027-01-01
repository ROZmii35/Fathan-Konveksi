// Laporan pembukuan (struktur mengikuti sheet Excel mitra). Semua angka berasal dari loadLedger().
import { db, today, localDate, bool } from '../db/knex.js';
import { hydrateOrders, BILLABLE } from './orders.js';
import { decrypt, formatPhone } from '../security/crypto.js';
import {
  ACC, DEPRECIATION, loadLedger, debtView, depreciationSchedule, materialCode, materialLabel, monthEnd, payrollGross, payrollNet, purchaseNet,
} from './ledger.js';

const n = (v) => Number(v) || 0;
const zeros = () => Array(12).fill(0);
const sum = (a) => a.reduce((s, v) => s + v, 0);
const add = (...arrs) => arrs[0].map((_, i) => arrs.reduce((s, a) => s + a[i], 0));
const sub = (a, b) => a.map((v, i) => v - b[i]);
const monthOf = (d) => Number(d.slice(5, 7)) - 1;
const yearOf = (d) => Number(d.slice(0, 4));
const row = (type, label, months, code = null, ytd = sum(months)) => ({ type, label, code, months, ytd });
const head = (label, level = 1) => ({ type: 'head', label, level });

// Akun yang tercantum di Excel selalu tampil; akun lain ikut tampil bila ada nilainya.
const PL_ACCOUNTS = {
  Pendapatan: ['4-40000', '4-40100'],
  'Beban Pokok Pendapatan': ['5-50000', '5-50201', '5-50203', '5-50205', '5-50206', '5-50215', '5-50217', '5-50500'],
  'Beban Operasional': ['6-60001', '6-60003', '6-60101', '6-60103', '6-60104', '6-60200', '6-60202', '6-60205', '6-60206', '6-60209', '6-60211', '6-60212',
    '6-60217', '6-60220', '6-60221', '6-60301', '6-60400', '6-60503', '6-60504', '6-60222', '6-60223', '6-60227', '6-60228', '6-60230', '6-60233'],
  'Pendapatan Lainnya': ['7-70099'],
  'Beban Lainnya': ['8-80999'],
};
const NC = {
  lancar: ['1-10001', '1-10002', '1-10004', '1-10003', '1-10005', '1-10009', '1-10010', '1-10011', '1-10012', '1-10018', '1-10019', '1-10020', '1-10021', '1-10022', '1-10023', '1-10024',
    '1-10100', '1-10200', '1-10301', '1-10401', '1-10402', '1-10403', '1-10500', '1-10502', '1-10503', '1-10504'],
  tetap: ['1-10704', '1-10705', '1-10707'], depresiasi: ['1-10754', '1-10755'],
  pendek: ['2-20100', '2-20202', '2-20203', '2-20500', '2-20504'], panjang: ['2-20700'], modal: ['3-30000', '3-30001', '3-30002', '3-30100'],
};
const INCOME = ['Pendapatan', 'Pendapatan Lainnya'];
const EXPENSE = ['Beban Pokok Pendapatan', 'Beban Operasional', 'Beban Lainnya'];
const isPL = (l) => INCOME.includes(l.category) || EXPENSE.includes(l.category);
const plSign = (l) => l.credit - l.debit; // positif menambah laba

export function years(lines) {
  const first = lines.length ? yearOf(lines[0].date) : yearOf(today());
  const now = yearOf(today());
  return Array.from({ length: Math.max(now - first, 0) + 1 }, (_, i) => now - i);
}

// Bulan yang belum terjadi dikosongkan (null) pada laporan posisi.
const lastMonth = (year) => (year < yearOf(today()) ? 11 : year > yearOf(today()) ? -1 : monthOf(today()));

export function profitLossReport(L, year) {
  const inYear = L.lines.filter((l) => yearOf(l.date) === year);
  const acct = {};
  const cogs = zeros();
  for (const l of inYear.filter(isPL)) {
    const v = INCOME.includes(l.category) ? l.credit - l.debit : l.debit - l.credit;
    if (l.stock_cost) { cogs[monthOf(l.date)] += v; continue; } // harga pokok persediaan tampil di bagian HPP
    (acct[l.code] ??= zeros())[monthOf(l.date)] += v;
  }
  const section = (cat) => {
    const codes = [...PL_ACCOUNTS[cat], ...L.accounts.filter((a) => a.category === cat && acct[a.code]?.some(Boolean) && !PL_ACCOUNTS[cat].includes(a.code)).map((a) => a.code)];
    const rows = codes.map((c) => row('acct', L.acc.get(c)?.name || c, acct[c] || zeros(), c));
    return { rows, total: rows.reduce((s, r) => add(s, r.months), zeros()) };
  };

  // Harga pokok penjualan dari kartu persediaan.
  const stockBal = (until) => sum(L.lines.filter((l) => l.code === ACC.stock && l.date <= until).map((l) => l.debit - l.credit));
  const ends = zeros().map((_, i) => stockBal(monthEnd(year, i + 1)));
  const before = stockBal(`${year - 1}-12-31`);
  const opening = ends.map((_, i) => (i ? ends[i - 1] : before));
  const parts = { gross: zeros(), shipping: zeros(), ret: zeros(), disc: zeros() };
  for (const p of L.raw.purchases.filter((x) => yearOf(x.purchase_date) === year)) {
    const m = monthOf(p.purchase_date);
    parts.gross[m] += Math.round(n(p.quantity) * n(p.unit_price));
    parts.shipping[m] += n(p.shipping); parts.ret[m] += n(p.return_amount); parts.disc[m] += n(p.discount);
  }
  const net = sub(add(parts.gross, parts.shipping), add(parts.ret, parts.disc));
  const available = add(opening, net);
  const other = sub(sub(available, ends), cogs); // barang rusak & penyesuaian manual, dibebankan di pos lain
  const pos = (label, months, y) => row('acct', label, months, null, y);

  const rev = section('Pendapatan'); const bpp = section('Beban Pokok Pendapatan'); const opr = section('Beban Operasional');
  const oi = section('Pendapatan Lainnya'); const oe = section('Beban Lainnya');
  const grossProfit = sub(sub(rev.total, cogs), bpp.total);
  const operating = sub(grossProfit, opr.total);
  const others = sub(oi.total, oe.total);
  const netProfit = add(operating, others);
  const rows = [
    head('PENDAPATAN'), ...rev.rows, row('total', 'Total dari Pendapatan', rev.total),
    head('HARGA POKOK PENJUALAN'),
    pos('Persediaan Awal', opening, opening[0]), pos('Pembelian Stok', parts.gross), pos('Beban Kirim Pembelian', parts.shipping),
    pos('Return Pembelian', parts.ret), pos('Potongan Pembelian', parts.disc),
    { ...row('sub', 'Pembelian Bersih', net) }, { ...row('sub', 'Barang Tersedia Dijual', available, null, opening[0] + sum(net)) },
    pos('Persediaan Akhir', ends, ends[11]),
    ...(other.some((v) => Math.abs(v) > 0.5) ? [pos('Barang Rusak & Penyesuaian (dicatat di pos lain)', other)] : []),
    row('total', 'Total Harga Pokok Penjualan', cogs),
    head('BEBAN POKOK PENDAPATAN'), ...bpp.rows, row('total', 'Total dari Beban Pokok Pendapatan', bpp.total),
    row('grand', 'LABA (RUGI) KOTOR (Gross Profit)', grossProfit),
    head('BEBAN OPERASIONAL'), ...opr.rows, row('total', 'Total dari Beban Operasional', opr.total), row('grand', 'Laba Operasional', operating),
    head('PENDAPATAN (BEBAN LAIN-LAIN)'), head('PENDAPATAN LAIN-LAIN', 2), ...oi.rows, head('BEBAN LAIN-LAIN', 2), ...oe.rows,
    row('total', 'Total dari Pendapatan (Beban Lain-Lain)', others),
    row('grand', 'LABA (RUGI) BERSIH (Net Profit)', netProfit),
  ];
  const revenue = add(rev.total, oi.total);
  const expenses = add(cogs, bpp.total, opr.total, oe.total);
  return {
    year, rows,
    overview: revenue.map((v, i) => ({ month: i + 1, revenue: v, expenses: expenses[i], net: netProfit[i], mom: i && revenue[i - 1] ? (v - revenue[i - 1]) / revenue[i - 1] : null })),
    summary: { revenue, expenses, net: netProfit },
  };
}

export function balanceSheet(L, year) {
  const last = lastMonth(year);
  const upto = (fn) => zeros().map((_, i) => (i > last ? null : fn(monthEnd(year, i + 1))));
  const byCode = {};
  for (const l of L.lines) (byCode[l.code] ??= []).push(l);
  const balance = (code, sign) => upto((end) => sum((byCode[code] || []).filter((l) => l.date <= end).map((l) => sign * (l.debit - l.credit))));
  const mk = (type, label, months, code = null) => ({ type, label, code, months, ytd: last >= 0 ? months[last] : null });
  const addN = (rows, start) => rows.reduce((s, r) => s.map((v, i) => (v === null ? null : v + r.months[i])), start || upto(() => 0));
  const section = (template, match, sign) => {
    const codes = [...template, ...L.accounts.filter((a) => !template.includes(a.code) && match(a) && byCode[a.code]).map((a) => a.code)];
    const rows = codes.map((c) => mk('acct', L.acc.get(c)?.name || c, balance(c, sign), c));
    return { rows, total: addN(rows) };
  };
  const cat = (...c) => (a) => c.includes(a.category);
  const lancar = section(NC.lancar, cat('Kas & Bank', 'Akun Piutang', 'Persediaan', 'Aktiva Lancar Lainnya'), 1);
  const tetap = section(NC.tetap, cat('Aktiva Tetap', 'Aktiva Lainnya'), 1);
  const dep = section(NC.depresiasi, cat('Depresiasi & Amortisasi'), -1);
  const pendek = section(NC.pendek, (a) => a.category === 'Kewajiban Usaha' && !NC.panjang.includes(a.code), -1);
  const panjang = section(NC.panjang, () => false, -1);
  const modal = section(NC.modal, cat('Ekuitas'), -1);
  const pl = L.lines.filter(isPL);
  const past = mk('acct', 'Pendapatan Sampai Tahun Lalu', upto(() => sum(pl.filter((l) => yearOf(l.date) < year).map(plSign))));
  const current = mk('acct', 'Pendapatan Periode Ini', upto((end) => sum(pl.filter((l) => yearOf(l.date) === year && l.date <= end).map(plSign))));
  const equity = addN([...modal.rows, past, current]);
  const assets = lancar.total.map((v, i) => (v === null ? null : v + tetap.total[i] - dep.total[i]));
  const claims = pendek.total.map((v, i) => (v === null ? null : v + panjang.total[i] + equity[i]));
  return {
    year,
    rows: [
      head('ASET'), head('ASET LANCAR', 2), ...lancar.rows, mk('total', 'Total Aset Lancar', lancar.total),
      head('ASET TETAP', 2), ...tetap.rows, mk('total', 'Total Aset Tetap', tetap.total),
      head('DEPRESIASI & AMORTISASI', 2), ...dep.rows, mk('total', 'Total Depresiasi & Amortisasi', dep.total),
      mk('grand', 'TOTAL ASET', assets),
      head('LIABILITAS DAN MODAL'), head('Liabilitas Jangka Pendek', 2), ...pendek.rows, mk('total', 'Total Liabilitas Jangka Pendek', pendek.total),
      head('Liabilitas Jangka Panjang', 2), ...panjang.rows, mk('total', 'Total Liabilitas Jangka Panjang', panjang.total),
      head('MODAL PEMILIK', 2), ...modal.rows, past, current, mk('total', 'Total Modal Pemilik', equity),
      mk('grand', 'TOTAL LIABILITAS DAN MODAL', claims),
    ],
    balanced: assets.every((v, i) => v === null || Math.abs(v - claims[i]) < 1),
  };
}

// Kewajiban yang muncul dari kegiatan sehari-hari (bukan pinjaman) masuk arus kas operasi.
const OPERATING_LIAB = /^2-(20101|20201|20203|20301|20302|20399|205\d\d|20700)$/;
function cashBucket(l) {
  if (l.category === 'Aktiva Tetap' || l.category === 'Aktiva Lainnya' || l.category === 'Depresiasi & Amortisasi') return l.asset_note === 'Penjualan Aset Tetap' || (!l.asset_note && l.credit) ? 'jual' : 'beli';
  if (l.code === '8-80002') return 'jual';
  if (l.category === 'Ekuitas') return l.code === '3-30001' ? 'tambahan' : ['3-30002', '3-30200', '3-30201'].includes(l.code) ? 'prive' : 'modal';
  if (l.category === 'Kewajiban Usaha' && !OPERATING_LIAB.test(l.code)) return l.credit ? 'pinjam' : 'angsur';
  if (INCOME.includes(l.category) || l.category === 'Akun Piutang' || l.code === ACC.unearned) return 'terima';
  return 'bayar';
}

export function cashFlow(L, year) {
  const last = lastMonth(year);
  const isCash = (l) => l.category === 'Kas & Bank';
  const cashKeys = new Set(L.lines.filter(isCash).map((l) => l.key));
  const b = Object.fromEntries(['terima', 'bayar', 'beli', 'jual', 'modal', 'tambahan', 'pinjam', 'angsur', 'prive'].map((k) => [k, zeros()]));
  for (const l of L.lines) {
    if (yearOf(l.date) !== year || isCash(l) || !cashKeys.has(l.key)) continue;
    b[cashBucket(l)][monthOf(l.date)] += l.credit - l.debit; // positif = kas bertambah
  }
  const neg = (a) => a.map((v) => -v || 0);
  const ops = add(b.terima, b.bayar);
  const inv = add(b.beli, b.jual);
  const finc = add(b.modal, b.tambahan, b.pinjam, b.angsur, b.prive);
  const flow = add(ops, inv, finc);
  const startBal = sum(L.lines.filter((l) => isCash(l) && yearOf(l.date) < year).map((l) => l.debit - l.credit));
  let run = startBal;
  const openings = zeros(); const closings = zeros();
  flow.forEach((v, i) => { openings[i] = run; run += v; closings[i] = run; });
  const cut = (a) => a.map((v, i) => (i > last ? null : v));
  const r = (type, label, months, ytd) => ({ ...row(type, label, months, null, ytd), months: cut(months) });
  return {
    year,
    rows: [
      head('ARUS KAS DARI AKTIVITAS OPERASI'), r('acct', 'Penerimaan Kas Dari Pelanggan', b.terima), r('acct', 'Pembayaran Atas Beban Usaha', neg(b.bayar)),
      r('total', 'Jumlah Arus Kas Bersih dari Operasi', ops),
      head('ARUS KAS DARI AKTIVITAS INVESTASI'), r('acct', 'Pembelian Aset Tetap', neg(b.beli)), r('acct', 'Penjualan Aset Tetap', b.jual),
      r('total', 'Jumlah Arus Kas Bersih dari Investasi', inv),
      head('ARUS KAS DARI AKTIVITAS PENDANAAN'), r('acct', 'Modal Pemilik', b.modal), r('acct', 'Tambahan Modal Disetor', b.tambahan),
      r('acct', 'Penerimaan Pinjaman / Leasing', b.pinjam), r('acct', 'Pembayaran Angsuran Pinjaman / Leasing', neg(b.angsur)), r('acct', 'Prive', neg(b.prive)),
      r('total', 'Jumlah Arus Kas Bersih dari Pendanaan', finc),
      head('SALDO KAS'), r('acct', 'Saldo Kas Awal', openings, startBal), r('acct', 'Arus Kas Akhir', flow), r('grand', 'Saldo Kas Akhir', closings, run),
    ],
  };
}

export function journal(L, year, month = 0) {
  const rows = L.lines.filter((l) => yearOf(l.date) === year && (!month || monthOf(l.date) === month - 1));
  const perMonth = zeros().map((_, i) => ({ month: i + 1, debit: 0, credit: 0 }));
  const perAccount = {};
  for (const l of L.lines.filter((x) => yearOf(x.date) === year)) {
    if (l.category === 'Kas & Bank') { perMonth[monthOf(l.date)].debit += l.debit; perMonth[monthOf(l.date)].credit += l.credit; }
  }
  for (const l of rows) {
    const a = (perAccount[l.code] ??= { code: l.code, name: l.name, debit: 0, credit: 0 });
    a.debit += l.debit; a.credit += l.credit;
  }
  return {
    rows: rows.map((l) => ({ ...l, manual_id: l.key.startsWith('j') ? Number(l.key.slice(1)) : null })),
    total_debit: sum(rows.map((l) => l.debit)), total_credit: sum(rows.map((l) => l.credit)),
    per_month: perMonth, per_account: Object.values(perAccount).sort((a, b) => a.code.localeCompare(b.code)),
  };
}

export function generalLedger(L, code, year) {
  const acc = L.acc.get(code);
  const sign = acc && ['Kewajiban Usaha', 'Ekuitas', 'Pendapatan', 'Pendapatan Lainnya'].includes(acc.category) ? -1 : 1;
  const temp = acc && [...INCOME, ...EXPENSE].includes(acc.category); // akun laba rugi mulai dari nol tiap tahun
  const mine = L.lines.filter((l) => l.code === code);
  const opening = temp ? 0 : sum(mine.filter((l) => yearOf(l.date) < year).map((l) => sign * (l.debit - l.credit)));
  let bal = opening;
  const rows = mine.filter((l) => yearOf(l.date) === year).map((l) => {
    bal += sign * (l.debit - l.credit);
    return { date: l.date, description: l.description, order_number: l.order_number, debit: l.debit, credit: l.credit, balance: bal };
  });
  return { code, name: acc?.name, opening, closing: bal, rows };
}

export function debtList(L, kind) {
  const rows = L.raw.debts.filter((d) => d.kind === kind).map((d) => ({ ...debtView(d, L.lines), account_name: L.acc.get(d.account_code)?.name }));
  if (kind === 'piutang') {
    // Pesanan yang sudah selesai tetapi belum lunas otomatis menjadi piutang usaha.
    const orders = {};
    for (const l of L.lines.filter((x) => x.code === ACC.receivable && x.order_id)) {
      const o = (orders[l.order_id] ??= { total: 0, paid: 0, number: l.order_number, date: l.date });
      if (l.source === 'Pesanan selesai') { o.total += l.debit; o.date = l.date; } else o.paid += l.credit - l.debit;
    }
    for (const [oid, o] of Object.entries(orders)) {
      rows.push({
        id: null, order_id: Number(oid), kind, number: o.number, date: o.date, account_code: ACC.receivable, account_name: L.acc.get(ACC.receivable)?.name, party: '',
        description: 'Sisa tagihan pesanan selesai', due_date: null, principal: o.total, interest_pct: 0, interest: 0, total: o.total, paid: o.paid, remaining: o.total - o.paid, linked: true,
      });
    }
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

export async function receivables(L) {
  const rows = debtList(L, 'piutang');
  const ids = rows.filter((r) => r.order_id).map((r) => r.order_id);
  const orders = ids.length ? await db('orders').join('customers as c', 'c.id', 'orders.customer_id').whereIn('orders.id', ids).select('orders.id', 'orders.due_date', 'c.name') : [];
  for (const r of rows) {
    const o = r.order_id && orders.find((x) => n(x.id) === r.order_id);
    if (o) { r.party = o.name; r.due_date = o.due_date; }
  }
  return rows;
}

export function inventory(L) {
  const { purchases, materials, stock, sales, movements } = L.raw;
  const mat = new Map(materials.map((m) => [n(m.id), m]));
  const rows = purchases.map((p) => {
    const m = mat.get(n(p.material_id));
    const lot = stock.lots.get(n(p.id)) || { used: 0, damaged: 0, lot: { left: 0, value: 0 } };
    const net = purchaseNet(p);
    return {
      id: p.id, date: p.purchase_date, vendor: p.vendor, material_id: p.material_id, code: materialCode(p.material_id), name: materialLabel(m), unit: m.unit,
      shipping: n(p.shipping), return_amount: n(p.return_amount), quantity: n(p.quantity), unit_price: n(p.unit_price), discount: n(p.discount),
      gross: Math.round(n(p.quantity) * n(p.unit_price)), net, qty_out: lot.used, qty_left: lot.lot.left, value_left: lot.lot.value,
      damaged: lot.damaged, damaged_value: Math.round((net / n(p.quantity)) * lot.damaged), pay_code: p.pay_code, debt_id: p.debt_id,
    };
  }).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const by = {};
  for (const r of rows) {
    const s = (by[r.material_id] ??= { code: r.code, name: r.name, unit: r.unit, bought: 0, out: 0, left: 0, value: 0 });
    s.bought += r.quantity; s.out += r.qty_out + r.damaged; s.left += r.qty_left; s.value += r.value_left;
  }
  const out = [
    ...sales.map((s) => {
      const m = mat.get(n(s.material_id));
      const mv = movements.find((x) => n(x.sale_id) === n(s.id));
      return {
        key: `s${s.id}`, id: s.id, date: s.sale_date, activity: s.activity, order_no: s.order_no, code: materialCode(s.material_id), name: materialLabel(m), unit: m.unit,
        customer: s.customer_name || '', quantity: n(s.quantity), unit_cost: n(s.unit_cost), margin_pct: n(s.margin_pct), unit_price: n(s.unit_price),
        amount: s.activity === 'Penjualan' ? Math.round(n(s.quantity) * n(s.unit_price)) : 0, cost: mv ? stock.cost.get(n(mv.id)) || 0 : 0, note: s.note || '', credit_sale: Boolean(s.debt_id),
      };
    }),
    ...movements.filter((x) => x.movement_type === 'keluar' && !x.sale_id && !bool(x.is_damage)).map((x) => {
      const m = mat.get(n(x.material_id));
      const o = L.lines.find((l) => l.key === `m${x.id}`)?.order_number;
      const cost = stock.cost.get(n(x.id)) || 0;
      return {
        key: `m${x.id}`, id: null, date: x.move_date || localDate(new Date(x.created_at)), activity: 'Penggunaan', order_id: x.order_id, order_no: o || '', code: materialCode(x.material_id),
        name: materialLabel(m), unit: m.unit, customer: '', quantity: n(x.quantity), unit_cost: cost ? Math.round(cost / n(x.quantity)) : 0, margin_pct: 0, unit_price: 0, amount: 0, cost,
        note: x.note || 'Dicatat dari menu Stok bahan', credit_sale: false,
      };
    }),
  ].sort((a, b) => b.date.localeCompare(a.date));
  return {
    purchases: rows, summary: Object.values(by).sort((a, b) => a.name.localeCompare(b.name)), out,
    materials: materials.map((m) => {
      const lots = purchases.filter((p) => n(p.material_id) === n(m.id)).sort((a, b) => a.purchase_date.localeCompare(b.purchase_date) || n(a.id) - n(b.id));
      const cur = lots.find((p) => stock.lots.get(n(p.id))?.lot.left > 0) || lots.at(-1);
      return { id: m.id, code: materialCode(m.id), name: materialLabel(m), unit: m.unit, stock: n(m.stock), unit_cost: cur ? Math.round(purchaseNet(cur) / n(cur.quantity)) : 0 };
    }).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export async function projects(L, year) {
  const all = (await hydrateOrders(await db('orders').whereIn('status', BILLABLE).orderBy('order_date'))).filter((o) => !year || yearOf(o.order_date) === year);
  const custs = new Map((await db('customers').select('id', 'city', 'contact_name', 'name')).map((c) => [n(c.id), c]));
  const fin = new Map((await db('order_finance')).map((f) => [n(f.order_id), f]));
  const rows = all.map((o) => {
    const f = fin.get(n(o.id));
    const c = custs.get(n(o.customer_id));
    const ppnPct = n(f?.ppn_pct); const pphPct = n(f?.pph_pct);
    const dpp = Math.round(o.total / (1 + ppnPct / 100));
    const pph = Math.round((dpp * pphPct) / 100);
    const dpRow = o.payments.filter((p) => p.status === 'terverifikasi' && p.type === 'Uang muka').reduce((s, p) => s + p.amount, 0);
    const days = o.due_date ? Math.round((new Date(o.due_date) - new Date(o.order_date)) / 86400000) : null;
    return {
      id: o.id, date: o.order_date, term_days: days, due_date: o.due_date, number: o.order_number, contact: c?.contact_name || o.customer, company: o.customer, customer_id: o.customer_id, city: c?.city || '',
      project: `${o.product} ${o.quantity} pcs`, description: f?.description || [o.material, [...new Set(o.items.map((i) => i.color).filter(Boolean))].join(', ')].filter(Boolean).join(' - '),
      dpp, ppn_pct: ppnPct, ppn: o.total - dpp, pph_pct: pphPct, pph, total: o.total, net: dpp - pph, dp: dpRow, bill_rest: o.total - dpRow,
      paid: o.paid - dpRow, remaining: o.remaining, progress: o.total ? Math.min(o.paid / o.total, 1) : 0, status: o.total > 0 && o.remaining === 0 ? 'Completed' : 'In Progress', stage: o.status_label,
      items: o.items, payments: o.payments.filter((p) => p.status === 'terverifikasi'),
    };
  });
  const group = (key) => {
    const g = {};
    for (const r of rows) g[key(r)] = (g[key(r)] || 0) + r.total;
    return Object.entries(g).map(([label, amount]) => ({ label, amount })).sort((a, b) => b.amount - a.amount);
  };
  const perMonth = zeros();
  for (const r of rows) perMonth[monthOf(r.date)] += r.total;
  return {
    rows, per_month: perMonth,
    top_projects: [...rows].sort((a, b) => b.total - a.total).slice(0, 15).map((r) => ({ id: r.id, label: `${r.company} - ${r.project}`, amount: r.total })),
    top_clients: group((r) => r.company).slice(0, 10), per_city: group((r) => r.city || 'Belum diisi'), per_product: group((r) => r.items[0]?.product || '-'),
    status: { completed: rows.filter((r) => r.status === 'Completed').length, in_progress: rows.filter((r) => r.status !== 'Completed').length },
  };
}

export async function projectProfit(L, orderId) {
  const [o] = await hydrateOrders(await db('orders').where({ id: orderId }));
  if (!o) return null;
  const mine = L.lines.filter((l) => l.order_id === n(orderId));
  const recognised = L.raw.doneOn.has(n(orderId));
  const revenue = sum(mine.filter((l) => l.category === 'Pendapatan').map((l) => l.credit - l.debit));
  const costs = {};
  for (const l of mine.filter((x) => EXPENSE.includes(x.category))) (costs[l.code] ??= { code: l.code, label: l.name, amount: 0 }).amount += l.debit - l.credit;
  const base = PL_ACCOUNTS['Beban Pokok Pendapatan'].map((c) => costs[c] || { code: c, label: L.acc.get(c)?.name, amount: 0 });
  const extra = Object.values(costs).filter((c) => !PL_ACCOUNTS['Beban Pokok Pendapatan'].includes(c.code));
  const rows = [...base, ...extra];
  const f = await db('order_finance').where({ order_id: orderId }).first();
  const planned = Math.round(o.total / (1 + n(f?.ppn_pct) / 100));
  const rev = recognised ? revenue : planned;
  const total = sum(rows.map((r) => r.amount));
  return { id: o.id, number: o.order_number, customer: o.customer, status_label: o.status_label, date: o.order_date, recognised, revenue: rev, costs: rows, total_cost: total, net: rev - total };
}

export function assetList(L) {
  const until = today();
  const perMonth = {};
  const year = yearOf(until);
  const rows = L.raw.assets.map((a) => {
    const s = depreciationSchedule(a, until);
    const accumulated = sum(s.rows.map((r) => r.amount));
    for (const r of s.rows.filter((x) => yearOf(x.date) === year)) {
      const k = L.acc.get(a.account_code)?.name;
      (perMonth[k] ??= zeros())[monthOf(r.date)] += r.amount;
    }
    return {
      id: a.id, code: a.code, name: a.name, account_code: a.account_code, type: L.acc.get(a.account_code)?.name, date: a.purchase_date, amount: n(a.amount), life_years: n(a.life_years), residual: n(a.residual),
      per_year: s.perMonth * 12, age_years: s.rows.length / 12, accumulated, book_value: n(a.amount) - accumulated, per_month: s.perMonth,
    };
  });
  const byType = {};
  for (const r of rows) {
    const t = (byType[r.type] ??= { type: r.type, amount: 0, accumulated: 0, book_value: 0 });
    t.amount += r.amount; t.accumulated += r.accumulated; t.book_value += r.book_value;
  }
  return { rows, by_type: Object.values(byType), per_month: Object.entries(perMonth).map(([type, months]) => ({ type, months })), year };
}
export const assetTypes = (L) => Object.keys(DEPRECIATION).map((c) => ({ code: c, name: L.acc.get(c)?.name }));

export async function payrollList(year) {
  const emps = await db('employees').orderBy('name');
  const pays = await db('payrolls').join('employees as e', 'e.id', 'payrolls.employee_id').select('payrolls.*', 'e.name', 'e.nik', 'e.position').orderBy('pay_date', 'desc').orderBy('payrolls.id');
  return {
    employees: emps.map((e) => ({ id: e.id, name: e.name, nik: e.nik || '', position: e.position, is_active: bool(e.is_active) })),
    rows: pays.filter((p) => !year || yearOf(p.pay_date) === year).map((p) => ({
      id: p.id, employee_id: p.employee_id, date: p.pay_date, quarter: Math.floor(monthOf(p.pay_date) / 3) + 1, name: p.name, nik: p.nik || '', position: p.position,
      base: n(p.base), overtime: n(p.overtime), allowance: n(p.allowance), bonus: n(p.bonus), gross: payrollGross(p),
      tax: n(p.tax), absence: n(p.absence), bpjs: n(p.bpjs), net: payrollNet(p), pay_code: p.pay_code,
    })),
  };
}

export async function clients() {
  const rows = await db('customers').orderBy('name');
  const users = await db('users').whereNotNull('customer_id').select('customer_id', 'email');
  return rows.map((c) => ({
    id: c.id, name: c.contact_name || c.name, company: c.name, email: users.find((u) => n(u.customer_id) === n(c.id))?.email || '', phone: formatPhone(decrypt(c.phone_enc)) || '',
    address: decrypt(c.address_enc) || '', city: c.city || '', postal_code: c.postal_code || '', payment_pref: c.payment_pref || '', bank_name: c.bank_name || '',
  }));
}

export async function mainDashboard(year, month = 0) {
  const L = await loadLedger();
  const pl = profitLossReport(L, year);
  const pick = (a) => (month ? a[month - 1] : sum(a));
  const cashIn = zeros(); const cashOut = zeros();
  const flow = {};
  for (const l of L.lines.filter((x) => yearOf(x.date) === year && x.category === 'Kas & Bank')) (flow[l.key] ??= { d: l.date, v: 0 }).v += l.debit - l.credit;
  for (const f of Object.values(flow)) (f.v > 0 ? cashIn : cashOut)[monthOf(f.d)] += Math.abs(f.v);
  const p = await projects(L, year);
  const goods = zeros();
  for (const l of L.lines.filter((x) => yearOf(x.date) === year && x.code === ACC.goods)) goods[monthOf(l.date)] += l.credit - l.debit;
  const m = month || (year === yearOf(today()) ? monthOf(today()) + 1 : 12);
  const revenue = pick(pl.summary.revenue); const expenses = pick(pl.summary.expenses); const net = pick(pl.summary.net);
  const kasIn = pick(cashIn); const kasOut = pick(cashOut);
  return {
    year, month, years: years(L.lines), growth_month: m, revenue, expenses, net,
    growth: pl.overview[m - 1].mom, expense_ratio: revenue ? expenses / revenue : null, profit_ratio: revenue ? net / revenue : null,
    cash_in: kasIn, cash_out: kasOut, cash_net: kasIn - kasOut, projects_per_month: p.per_month, goods_per_month: goods, status: p.status, top: p.top_projects,
  };
}
