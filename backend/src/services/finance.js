import { db, today } from '../db/knex.js';
import { hydrateOrders, BILLABLE, ACTIVE } from './orders.js';

export function monthRange(ym) {
  const [y, m] = ym.split('-').map(Number);
  const start = `${ym}-01`;
  const last = new Date(y, m, 0).getDate();
  return { start, end: `${ym}-${String(last).padStart(2, '0')}` };
}

export const currentMonth = () => today().slice(0, 7);

const SOURCE_LABEL = { whatsapp: 'Penjualan WhatsApp', instagram: 'Penjualan Instagram', langsung: 'Penjualan langsung', lainnya: 'Pemasukan lain', pesanan: 'Pesanan selesai' };

async function entries(from, to) {
  const inRange = (q, col) => {
    if (from) q.where(col, '>=', from);
    if (to) q.where(col, '<=', to);
    return q;
  };
  const [pays, incs, exps] = await Promise.all([
    inRange(db('payments').join('orders', 'orders.id', 'payments.order_id').join('customers', 'customers.id', 'orders.customer_id')
      .where('payments.status', 'terverifikasi')
      .select('payments.id', 'payments.payment_date as date', 'payments.amount', 'payments.payment_type as type', 'payments.created_at',
        'orders.order_number', 'orders.id as order_id', 'customers.name as customer'), 'payments.payment_date'),
    inRange(db('incomes').whereNot('source', 'pesanan').select('*'), 'income_date'),
    inRange(db('expenses').join('expense_categories', 'expense_categories.id', 'expenses.category_id')
      .leftJoin('orders', 'orders.id', 'expenses.order_id')
      .select('expenses.*', 'expense_categories.name as category', 'orders.order_number'), 'expense_date'),
  ]);
  return [
    ...pays.map((p) => ({
      key: `p${p.id}`, kind: 'payment', id: p.id, date: p.date, description: `${p.type === 'Uang muka' ? 'DP pesanan' : p.type} ${p.customer}`,
      category: p.type === 'Uang muka' ? 'Uang muka (DP)' : p.type, order_number: p.order_number, order_id: p.order_id,
      masuk: Number(p.amount), keluar: 0, created_at: p.created_at,
    })),
    ...incs.map((i) => ({
      key: `i${i.id}`, kind: 'income', id: i.id, date: i.income_date, description: i.description || SOURCE_LABEL[i.source],
      category: SOURCE_LABEL[i.source] || i.source, source: i.source, order_number: null, masuk: Number(i.amount), keluar: 0, created_at: i.created_at,
    })),
    ...exps.map((e) => ({
      key: `e${e.id}`, kind: 'expense', id: e.id, date: e.expense_date, description: e.description || e.category,
      category: e.category, category_id: e.category_id, order_number: e.order_number, order_id: e.order_id, masuk: 0, keluar: Number(e.amount), created_at: e.created_at,
    })),
  ];
}

const prevDay = (d) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() - 1);
  return x.toISOString().slice(0, 10);
};

export async function cashbook(ym) {
  const { start, end } = monthRange(ym);
  const before = await entries(null, prevDay(start));
  const opening = before.reduce((s, e) => s + e.masuk - e.keluar, 0);
  const rows = (await entries(start, end)).sort((a, b) => (a.date === b.date ? a.created_at.localeCompare(b.created_at) : a.date.localeCompare(b.date)));
  let bal = opening;
  for (const r of rows) {
    bal += r.masuk - r.keluar;
    r.balance = bal;
  }
  const masuk = rows.reduce((s, r) => s + r.masuk, 0);
  const keluar = rows.reduce((s, r) => s + r.keluar, 0);
  const byCat = {};
  for (const r of rows.filter((x) => x.keluar)) byCat[r.category] = (byCat[r.category] || 0) + r.keluar;
  return {
    month: ym, start, end, opening, masuk, keluar, closing: opening + masuk - keluar,
    payments_count: rows.filter((r) => r.kind === 'payment').length,
    rows: rows.reverse(),
    expense_by_category: Object.entries(byCat).map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount),
  };
}

// Laba rugi (basis akrual sederhana): pendapatan dari pesanan yang SELESAI di bulan itu + penjualan manual,
// dikurangi pengeluaran bulan itu per kategori.
export async function profitLoss(ym) {
  const { start, end } = monthRange(ym);
  const incs = await db('incomes').whereBetween('income_date', [start, end]);
  const exps = await db('expenses').join('expense_categories', 'expense_categories.id', 'expenses.category_id')
    .whereBetween('expense_date', [start, end]).select('expense_categories.name as category', 'expenses.amount');
  const fromOrders = incs.filter((i) => i.source === 'pesanan');
  const revenue = [
    { label: `Pendapatan dari ${fromOrders.length} pesanan selesai`, amount: fromOrders.reduce((s, i) => s + Number(i.amount), 0) },
  ];
  for (const src of ['whatsapp', 'instagram', 'langsung', 'lainnya']) {
    const a = incs.filter((i) => i.source === src).reduce((s, i) => s + Number(i.amount), 0);
    if (a) revenue.push({ label: SOURCE_LABEL[src], amount: a });
  }
  const costs = {};
  for (const e of exps) costs[e.category] = (costs[e.category] || 0) + Number(e.amount);
  const totalRevenue = revenue.reduce((s, r) => s + r.amount, 0);
  const totalCost = Object.values(costs).reduce((s, v) => s + v, 0);
  const net = totalRevenue - totalCost;
  return {
    month: ym, revenue, total_revenue: totalRevenue,
    costs: Object.entries(costs).map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount),
    total_cost: totalCost, net, margin: totalRevenue ? Math.round((net / totalRevenue) * 100) : 0,
  };
}

export async function dailyRecap(ym) {
  const { start, end } = monthRange(ym);
  const rows = await entries(start, end);
  const map = {};
  for (const r of rows) {
    map[r.date] ??= { date: r.date, masuk: 0, keluar: 0, transaksi: 0 };
    map[r.date].masuk += r.masuk;
    map[r.date].keluar += r.keluar;
    map[r.date].transaksi += 1;
  }
  return Object.values(map).sort((a, b) => a.date.localeCompare(b.date));
}

export async function dashboard() {
  const ym = currentMonth();
  const book = await cashbook(ym);
  const months = [];
  const d = new Date(`${ym}-01T00:00:00Z`);
  for (let i = 5; i >= 0; i--) {
    const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1));
    months.push(x.toISOString().slice(0, 7));
  }
  const flow = [];
  for (const m of months) {
    const { start, end } = monthRange(m);
    const e = await entries(start, end);
    flow.push({ month: m, masuk: e.reduce((s, r) => s + r.masuk, 0), keluar: e.reduce((s, r) => s + r.keluar, 0) });
  }
  const orders = await hydrateOrders(await db('orders').whereIn('status', [...BILLABLE, 'pengajuan', 'penawaran']));
  const { start } = monthRange(ym);
  const receivables = orders.filter((o) => BILLABLE.includes(o.status) && o.remaining > 0)
    .sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)));
  const active = orders.filter((o) => ACTIVE.includes(o.status));
  const counts = {};
  for (const o of active) counts[o.status] = (counts[o.status] || 0) + 1;
  const done = orders.filter((o) => o.production?.finish_date >= start);
  const lowStock = (await db('raw_materials').orderBy('material_name')).filter((m) => Number(m.stock) < Number(m.min_stock));
  return {
    month: ym,
    kas_masuk: book.masuk,
    kas_keluar: book.keluar,
    payments_count: book.payments_count,
    saldo: book.closing,
    opening: book.opening,
    active_orders: active.length,
    due_this_week: active.filter((o) => o.due_date && daysUntil(o.due_date) <= 7).length,
    finished_this_month: done.length,
    handed_over_this_month: done.filter((o) => o.status === 'diserahkan').length,
    requests_waiting: orders.filter((o) => o.status === 'pengajuan').length,
    receivables_total: receivables.reduce((s, o) => s + o.remaining, 0),
    receivables: receivables.slice(0, 8).map((o) => ({ id: o.id, order_number: o.order_number, customer: o.customer, remaining: o.remaining, due_date: o.due_date })),
    flow,
    production: counts,
    deadlines: active.filter((o) => o.due_date).sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 5)
      .map((o) => ({ id: o.id, order_number: o.order_number, customer: o.customer, status_label: o.status_label, due_date: o.due_date, days_left: daysUntil(o.due_date) })),
    low_stock: lowStock.map((m) => ({ id: m.id, name: m.material_name, color: m.color, stock: Number(m.stock), min_stock: Number(m.min_stock), unit: m.unit })),
  };
}

export function daysUntil(date) {
  return Math.round((new Date(`${date}T00:00:00`) - new Date(`${today()}T00:00:00`)) / 86400000);
}
