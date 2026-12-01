import { Router } from 'express';
import { z } from 'zod';
import { db, now } from '../db/knex.js';
import { parse, paramId, id, text, reqText, HttpError } from '../lib/http.js';
import { requirePerm } from '../security/access.js';
import { audit } from '../security/audit.js';

const router = Router();
const CATS = ['kain', 'benang', 'aksesori', 'kemasan'];
const view = (m) => ({
  id: m.id, name: m.material_name, color: m.color, category: m.category, stock: Number(m.stock), min_stock: Number(m.min_stock),
  unit: m.unit, updated_at: m.updated_at, low: Number(m.stock) < Number(m.min_stock),
  shortfall: Math.max(Number(m.min_stock) * 2 - Number(m.stock), 0),
});

router.get('/materials', requirePerm('stock:read'), async (_req, res) => {
  res.json((await db('raw_materials').orderBy('category').orderBy('material_name').orderBy('color')).map(view));
});

const MaterialIn = z.object({
  name: reqText(150, 'Nama bahan wajib diisi.'), color: text(50).optional().default('-'),
  category: z.enum(CATS), unit: reqText(50, 'Satuan wajib diisi.'),
  min_stock: z.coerce.number().min(0).max(1e9), stock: z.coerce.number().min(0).max(1e9).optional(),
});

router.post('/materials', requirePerm('stock:write'), async (req, res) => {
  const b = parse(MaterialIn, req.body);
  if (await db('raw_materials').where({ material_name: b.name, color: b.color || '-' }).first()) throw new HttpError(409, 'Bahan dengan warna ini sudah ada.');
  const [r] = await db('raw_materials').insert({
    material_name: b.name, color: b.color || '-', category: b.category, unit: b.unit, min_stock: b.min_stock, stock: b.stock || 0, updated_at: now(),
  }).returning('id');
  const mid = r.id ?? r;
  audit(req, 'MATERIAL_CREATE', { description: `${b.name} ${b.color}`, entity: 'material', entityId: mid });
  res.status(201).json(view(await db('raw_materials').where({ id: mid }).first()));
});

router.put('/materials/:id', requirePerm('stock:write'), async (req, res) => {
  const mid = paramId(req);
  const m = await db('raw_materials').where({ id: mid }).first();
  if (!m) throw new HttpError(404, 'Bahan tidak ditemukan.');
  const b = parse(MaterialIn.omit({ stock: true }), req.body);
  await db('raw_materials').where({ id: mid }).update({ material_name: b.name, color: b.color || '-', category: b.category, unit: b.unit, min_stock: b.min_stock, updated_at: now() });
  audit(req, 'MATERIAL_UPDATE', { description: `${b.name} ${b.color}: batas minimum ${b.min_stock}`, entity: 'material', entityId: mid });
  res.json(view(await db('raw_materials').where({ id: mid }).first()));
});

const MoveIn = z.object({
  material_id: id,
  type: z.enum(['masuk', 'keluar']),
  quantity: z.coerce.number().positive('Jumlah harus lebih dari 0.').max(1e7),
  order_id: id.optional().nullable(),
  note: text(255).optional().default(''),
});

router.post('/materials/movements', requirePerm('stock:write'), async (req, res) => {
  const b = parse(MoveIn, req.body);
  const result = await db.transaction(async (trx) => {
    const m = await trx('raw_materials').where({ id: b.material_id }).first();
    if (!m) throw new HttpError(404, 'Bahan tidak ditemukan.');
    const next = b.type === 'masuk' ? Number(m.stock) + b.quantity : Number(m.stock) - b.quantity;
    if (next < 0) throw new HttpError(409, `Stok ${m.material_name} ${m.color} tidak cukup (tersisa ${Number(m.stock)} ${m.unit}).`);
    let order = null;
    if (b.order_id) {
      order = await trx('orders').where({ id: b.order_id }).first();
      if (!order) throw new HttpError(404, 'Pesanan tidak ditemukan.');
    }
    // Update bersyarat: mencegah race condition stok negatif saat dua admin mencatat bersamaan.
    const ok = await trx('raw_materials').where({ id: m.id, stock: m.stock }).update({ stock: next, updated_at: now() });
    if (!ok) throw new HttpError(409, 'Stok baru saja berubah, silakan ulangi.');
    await trx('inventory_movements').insert({
      material_id: m.id, movement_type: b.type, quantity: b.quantity, order_id: order?.id || null, user_id: req.user.id, note: b.note, created_at: now(),
    });
    if (b.type === 'keluar' && order) {
      let prod = await trx('production').where({ order_id: order.id }).first();
      if (!prod) {
        const [p] = await trx('production').insert({ order_id: order.id, status: order.status }).returning('id');
        prod = { id: p.id ?? p };
      }
      await trx('material_usages').insert({ production_id: prod.id, material_id: m.id, quantity: b.quantity, created_at: now() });
    }
    return { m, order };
  });
  audit(req, b.type === 'masuk' ? 'STOCK_IN' : 'STOCK_OUT', {
    description: `${result.m.material_name} ${result.m.color} ${b.quantity} ${result.m.unit}${result.order ? ` untuk ${result.order.order_number}` : ''}`,
    entity: 'material', entityId: result.m.id,
  });
  res.status(201).json(view(await db('raw_materials').where({ id: b.material_id }).first()));
});

router.get('/materials/movements', requirePerm('stock:read'), async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 200);
  const rows = await db('inventory_movements as mv').join('raw_materials as m', 'm.id', 'mv.material_id')
    .leftJoin('orders as o', 'o.id', 'mv.order_id').leftJoin('users as u', 'u.id', 'mv.user_id')
    .orderBy('mv.id', 'desc').limit(limit)
    .select('mv.id', 'mv.movement_type as type', 'mv.quantity', 'mv.note', 'mv.created_at', 'm.material_name as name', 'm.color', 'm.unit',
      'o.order_number', 'u.name as by');
  res.json(rows.map((r) => ({ ...r, quantity: Number(r.quantity) })));
});

export default router;
