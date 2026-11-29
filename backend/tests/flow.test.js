// Alur bisnis utama sesuai proposal: pelanggan mengajukan -> admin menawar -> pelanggan setuju ->
// bayar DP -> produksi -> selesai (pemasukan otomatis) -> laporan laba rugi.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, login, request, db, PNG } from './helpers.js';

let app;
before(async () => { ({ app } = await setup()); });
after(() => db.destroy());

test('alur pesanan lengkap sampai laporan keuangan', async () => {
  // 1. Pelanggan baru mendaftar dan mengajukan pesanan dengan lampiran desain
  const reg = await request(app).post('/api/auth/register').send({
    name: 'Ibu Ratih', org: 'PAUD Cahaya', phone: '081311112222', email: 'ratih@contoh.test', password: 'cahaya2026', consent: true,
  });
  assert.equal(reg.status, 201);
  const cust = await login(app, 'ratih@contoh.test', 'cahaya2026');
  const product = (await request(app).get('/api/public/catalog')).body[0];
  const req = await cust.post('/api/orders/requests')
    .field('product_id', String(product.id)).field('material', 'Voal ultrafine').field('colors', 'Sage,Navy')
    .field('quantity', '100').field('note', 'Logo di sudut').attach('attachment', PNG, 'logo.png');
  assert.equal(req.status, 201, JSON.stringify(req.body));
  assert.equal(req.body.status, 'pengajuan');
  const id = req.body.id;

  // 2. Admin pesanan membuat penawaran
  const siti = await login(app, 'siti@fmk.id');
  const quote = await siti.put(`/api/orders/${id}/quote`).send({
    items: [{ product_id: product.id, material: 'Voal ultrafine', color: 'Sage', quantity: 60, unit_price: 36000 },
      { product_id: product.id, material: 'Voal ultrafine', color: 'Navy', quantity: 40, unit_price: 36000 }],
    due_date: '2030-01-15',
  });
  assert.equal(quote.status, 200);
  assert.equal(quote.body.total, 3_600_000);
  assert.equal(quote.body.status, 'penawaran');

  // 3. Pelanggan setuju, lalu kirim bukti transfer DP
  assert.equal((await cust.post(`/api/orders/${id}/accept`)).body.status, 'menunggu_dp');
  const proof = await cust.post(`/api/orders/${id}/payments/proof`).field('amount', '1800000').attach('proof', PNG, 'dp.png');
  assert.equal(proof.status, 201);
  assert.equal(proof.body.paid, 0, 'belum dihitung sebelum diverifikasi');

  // 4. Admin pembayaran memverifikasi -> otomatis masuk antrean produksi
  const pending = (await siti.get('/api/payments/pending')).body.find((p) => p.order_id === id);
  const verified = await siti.post(`/api/payments/${pending.id}/verify`).send({ approve: true });
  assert.equal(verified.body.status, 'pesanan_masuk');
  assert.equal(verified.body.paid, 1_800_000);
  assert.equal((await siti.get(`/api/payments/${pending.id}/proof`)).headers['content-type'], 'image/png');

  // 5. Admin produksi memajukan tahap & memakai bahan
  const dewi = await login(app, 'dewi@fmk.id');
  for (const t of ['diproses', 'finishing']) assert.equal((await dewi.post(`/api/orders/${id}/advance`).send({ target: t })).status, 200);
  const navy = await db('raw_materials').where({ material_name: 'Voal ultrafine', color: 'Navy' }).first();
  const mv = await dewi.post('/api/materials/movements').send({ material_id: navy.id, type: 'keluar', quantity: 45, order_id: id });
  assert.equal(mv.status, 201);
  assert.equal(mv.body.stock, Number(navy.stock) - 45);
  const prod = await db('production').where({ order_id: id }).first();
  assert.ok(await db('material_usages').where({ production_id: prod.id }).first(), 'pemakaian bahan tercatat ke produksi');
  const tooMuch = await dewi.post('/api/materials/movements').send({ material_id: navy.id, type: 'keluar', quantity: 999999 });
  assert.equal(tooMuch.status, 409);

  // 6. Selesai -> pemasukan otomatis tercatat
  const done = await dewi.post(`/api/orders/${id}/advance`).send({ target: 'selesai' });
  assert.equal(done.body.status, 'selesai');
  const income = await db('incomes').where({ order_id: id }).first();
  assert.equal(Number(income.amount), 3_600_000);

  // 7. Pelunasan, serah terima, nota
  await siti.post(`/api/orders/${id}/payments`).send({ amount: 1_800_000, type: 'Pelunasan', method: 'Tunai' });
  const handed = await dewi.post(`/api/orders/${id}/advance`).send({ target: 'diserahkan' });
  assert.equal(handed.body.remaining, 0);
  const nota = await cust.get(`/api/orders/${id}/invoice.pdf`);
  assert.equal(nota.headers['content-type'], 'application/pdf');

  // 8. Laporan pemilik memuat pendapatan pesanan ini
  const owner = await login(app, 'owner@fmk.id');
  const pl = (await owner.get('/api/finance/profit-loss')).body;
  assert.ok(pl.total_revenue >= 3_600_000);
  const book = (await owner.get('/api/finance/cashbook')).body;
  assert.ok(book.rows.some((r) => r.order_id === id && r.masuk === 1_800_000));
  const xlsx = await owner.get('/api/finance/report?format=xlsx').buffer(true).parse((res, cb) => { const c = []; res.on('data', (d) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); });
  assert.equal(xlsx.status, 200);
  assert.equal(xlsx.body.subarray(0, 2).toString(), 'PK', 'file Excel valid');
  const pdf = await owner.get('/api/finance/report?format=pdf');
  assert.equal(pdf.status, 200);
});

test('pembayaran melebihi sisa tagihan ditolak', async () => {
  const siti = await login(app, 'siti@fmk.id');
  const o = (await siti.get('/api/orders')).body.find((x) => x.remaining > 0 && x.status === 'diproses');
  assert.equal((await siti.post(`/api/orders/${o.id}/payments`).send({ amount: o.remaining + 1, type: 'Pelunasan' })).status, 422);
});

test('pelanggan dibatasi jumlah pengajuan terbuka (anti spam)', async () => {
  const c = await login(app, 'lina.amanah@email.com'); // sudah punya 1 pengajuan dari seed
  const product = (await request(app).get('/api/public/catalog')).body[0];
  const send = () => c.post('/api/orders/requests').send({ product_id: product.id, colors: ['Sage'], quantity: 10 });
  assert.equal((await send()).status, 201);
  assert.equal((await send()).status, 201);
  assert.equal((await send()).status, 403);
});
