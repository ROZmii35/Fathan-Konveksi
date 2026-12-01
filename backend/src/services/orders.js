import { db, now, today } from '../db/knex.js';
import { HttpError } from '../lib/http.js';

export const STATUS_LABEL = {
  pengajuan: 'Pengajuan',
  penawaran: 'Menunggu persetujuan',
  menunggu_dp: 'Menunggu DP',
  pesanan_masuk: 'Pesanan masuk',
  diproses: 'Diproses',
  finishing: 'Finishing',
  selesai: 'Selesai',
  diserahkan: 'Diserahkan',
  dibatalkan: 'Dibatalkan',
};

export const ACTIVE = ['menunggu_dp', 'pesanan_masuk', 'diproses', 'finishing', 'selesai'];
export const BILLABLE = ['menunggu_dp', 'pesanan_masuk', 'diproses', 'finishing', 'selesai', 'diserahkan'];

export async function nextOrderNumber(trx) {
  const d = new Date();
  const prefix = `FMK-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}-`;
  const last = await trx('orders').where('order_number', 'like', `${prefix}%`).orderBy('order_number', 'desc').first('order_number');
  const n = last ? Number(last.order_number.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(n).padStart(3, '0')}`;
}

export async function loadOrder(id, trx = db) {
  const o = await trx('orders').where({ id }).first();
  if (!o) throw new HttpError(404, 'Pesanan tidak ditemukan.');
  return o;
}

export async function paidOf(orderId, trx = db) {
  const r = await trx('payments').where({ order_id: orderId, status: 'terverifikasi' }).sum({ s: 'amount' }).first();
  return Number(r?.s || 0);
}

// Gabungkan pesanan + detail + pembayaran + produksi menjadi satu objek tampilan.
export async function hydrateOrders(rows, trx = db) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [details, pays, prods, custs] = await Promise.all([
    trx('order_details').leftJoin('products', 'products.id', 'order_details.product_id')
      .whereIn('order_id', ids).select('order_details.*', 'products.name as product_name').orderBy('order_details.id'),
    trx('payments').whereIn('order_id', ids).orderBy('payment_date').orderBy('id'),
    trx('production').whereIn('order_id', ids),
    trx('customers').whereIn('id', [...new Set(rows.map((r) => r.customer_id))]).select('id', 'name', 'contact_name'),
  ]);
  return rows.map((o) => {
    const items = details.filter((d) => d.order_id === o.id).map((d) => ({
      id: d.id, product_id: d.product_id, product: d.product_name, material: d.material, color: d.color,
      size: d.size, quantity: Number(d.quantity), unit_price: Number(d.unit_price), subtotal: Number(d.subtotal),
    }));
    const payments = pays.filter((p) => p.order_id === o.id).map((p) => ({
      id: p.id, amount: Number(p.amount), method: p.payment_method, type: p.payment_type, date: p.payment_date,
      status: p.status, has_proof: Boolean(p.proof_file),
    }));
    const paid = payments.filter((p) => p.status === 'terverifikasi').reduce((s, p) => s + p.amount, 0);
    const total = Number(o.total_amount);
    const prod = prods.find((p) => p.order_id === o.id);
    const cust = custs.find((c) => c.id === o.customer_id);
    const qty = items.reduce((s, i) => s + i.quantity, 0);
    return {
      id: o.id,
      order_number: o.order_number,
      order_date: o.order_date,
      status: o.status,
      status_label: STATUS_LABEL[o.status] || o.status,
      customer_id: o.customer_id,
      customer: cust?.name || '-',
      contact_name: cust?.contact_name || '',
      product: items[0]?.product || '-',
      material: items[0]?.material || '',
      size: items[0]?.size || '',
      quantity: qty,
      items,
      total,
      paid,
      remaining: Math.max(total - paid, 0),
      pending_payments: payments.filter((p) => p.status === 'menunggu').length,
      payments,
      due_date: o.due_date,
      needed_date: o.needed_date,
      notes: o.notes,
      customer_note: o.customer_note,
      update_note: o.update_note,
      update_note_at: o.update_note_at,
      update_note_by: o.update_note_by,
      has_attachment: Boolean(o.attachment_file),
      production: prod ? { status: prod.status, start_date: prod.start_date, finish_date: prod.finish_date, handover_date: prod.handover_date } : null,
      created_at: o.created_at,
    };
  });
}

export async function orderView(id, trx = db) {
  const [o] = await hydrateOrders([await loadOrder(id, trx)], trx);
  return o;
}

export async function recomputeTotal(trx, orderId) {
  const r = await trx('order_details').where({ order_id: orderId }).sum({ s: 'subtotal' }).first();
  await trx('orders').where({ id: orderId }).update({ total_amount: Number(r?.s || 0), updated_at: now() });
}

// Perpindahan tahap + efek samping: tabel production, dan pemasukan otomatis saat pesanan selesai.
export async function applyStage(trx, order, target, user) {
  const t = today();
  await trx('orders').where({ id: order.id }).update({ status: target, updated_at: now() });
  const prod = await trx('production').where({ order_id: order.id }).first();
  if (target === 'diproses' && !prod) {
    await trx('production').insert({ order_id: order.id, status: target, start_date: t });
  } else if (prod) {
    const upd = { status: target };
    if (target === 'selesai') upd.finish_date = t;
    if (target === 'diserahkan') upd.handover_date = t;
    await trx('production').where({ id: prod.id }).update(upd);
  }
  if (target === 'selesai') {
    const exists = await trx('incomes').where({ order_id: order.id }).first('id');
    if (!exists) {
      const cust = await trx('customers').where({ id: order.customer_id }).first('name');
      await trx('incomes').insert({
        source: 'pesanan', order_id: order.id, amount: Number(order.total_amount), income_date: t,
        description: `Pesanan selesai ${order.order_number} - ${cust?.name || ''}`, user_id: user?.id ?? null, created_at: now(),
      });
    }
  }
}

// Setelah pembayaran terverifikasi: pesanan yang menunggu DP otomatis masuk antrean produksi.
export async function afterPayment(trx, orderId) {
  const o = await loadOrder(orderId, trx);
  if (o.status === 'menunggu_dp' && (await paidOf(orderId, trx)) > 0) {
    await trx('orders').where({ id: orderId }).update({ status: 'pesanan_masuk', updated_at: now() });
  }
}
