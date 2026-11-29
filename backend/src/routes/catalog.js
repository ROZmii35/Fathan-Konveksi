import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/knex.js';
import { parse, paramId, id, text, reqText, HttpError } from '../lib/http.js';
import { requirePerm } from '../security/access.js';
import { audit } from '../security/audit.js';
import { config } from '../config.js';

export const COLORS = [
  ['Hitam', '#1f1f1f'], ['Navy', '#22304f'], ['Denim', '#4f6d93'], ['Maroon', '#6e2333'], ['Ungu terong', '#4b2c4f'], ['Lilac', '#c3b1d9'],
  ['Hijau botol', '#1f4d3a'], ['Army', '#5b6142'], ['Sage', '#a7b8a0'], ['Dusty pink', '#d8a6a6'], ['Salem', '#f0b8a2'], ['Mustard', '#d1a02e'],
  ['Coksu', '#b99075'], ['Mocca', '#9c7b65'], ['Milo', '#8a6c5c'], ['Taupe', '#958a82'], ['Abu misty', '#b9bdbd'], ['Broken white', '#f0ebe0'],
].map(([name, hex]) => ({ name, hex }));

const view = (p) => ({
  id: p.id, category_id: p.category_id, category: p.category, name: p.name, description: p.description,
  materials: (p.materials || '').split(',').map((s) => s.trim()).filter(Boolean), typical_use: p.typical_use,
  sizes: (p.sizes || '').split(',').map((s) => s.trim()).filter(Boolean), selling_price: Number(p.selling_price), is_active: Boolean(p.is_active),
});

const base = () => db('products').leftJoin('product_categories', 'product_categories.id', 'products.category_id')
  .select('products.*', 'product_categories.name as category').orderBy('products.sort_order').orderBy('products.id');

// Publik: katalog, warna, info usaha (tanpa login).
export const publicRouter = Router();
publicRouter.get('/catalog', async (_req, res) => res.json((await base().where('products.is_active', true)).map(view)));
publicRouter.get('/colors', (_req, res) => res.json(COLORS));
publicRouter.get('/business', (_req, res) => res.json({ name: config.business.name, whatsapp: config.business.whatsapp, address: config.business.address, bank: config.business.bank }));

// Terautentikasi: kelola produk.
const router = Router();
router.get('/products', async (_req, res) => res.json((await base()).map(view)));
router.get('/product-categories', async (_req, res) => res.json(await db('product_categories').orderBy('id')));

const ProductIn = z.object({
  category_id: id.nullable().optional(),
  name: reqText(150, 'Nama produk wajib diisi.'),
  description: text(255).optional().default(''),
  materials: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  typical_use: text(255).optional().default(''),
  sizes: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  selling_price: z.coerce.number().int().min(0).max(100_000_000).default(0),
  is_active: z.boolean().default(true),
});
const toRow = (b) => ({ ...b, materials: b.materials.join(', '), sizes: b.sizes.join(', '), category_id: b.category_id || null });

router.post('/products', requirePerm('products:write'), async (req, res) => {
  const b = parse(ProductIn, req.body);
  const [r] = await db('products').insert(toRow(b)).returning('id');
  const pid = r.id ?? r;
  audit(req, 'PRODUCT_CREATE', { description: b.name, entity: 'product', entityId: pid });
  res.status(201).json(view(await base().where('products.id', pid).first()));
});

router.put('/products/:id', requirePerm('products:write'), async (req, res) => {
  const pid = paramId(req);
  if (!(await db('products').where({ id: pid }).first())) throw new HttpError(404, 'Produk tidak ditemukan.');
  const b = parse(ProductIn, req.body);
  await db('products').where({ id: pid }).update(toRow(b));
  audit(req, 'PRODUCT_UPDATE', { description: b.name, entity: 'product', entityId: pid });
  res.json(view(await base().where('products.id', pid).first()));
});

router.delete('/products/:id', requirePerm('products:write'), async (req, res) => {
  const pid = paramId(req);
  const p = await db('products').where({ id: pid }).first();
  if (!p) throw new HttpError(404, 'Produk tidak ditemukan.');
  const used = await db('order_details').where({ product_id: pid }).first('id');
  if (used) await db('products').where({ id: pid }).update({ is_active: false }); // soft delete agar riwayat pesanan utuh
  else await db('products').where({ id: pid }).del();
  audit(req, 'PRODUCT_DELETE', { description: `${p.name}${used ? ' (dinonaktifkan)' : ''}`, entity: 'product', entityId: pid });
  res.json({ ok: true, deactivated: Boolean(used) });
});

export default router;
