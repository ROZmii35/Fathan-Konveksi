// Pembukuan (halaman sesuai Excel mitra): jurnal seimbang, neraca cocok, arus kas = saldo kas, stok & hutang konsisten, akses pemilik saja.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, login, db } from './helpers.js';
import { loadLedger, depreciationSchedule } from '../src/services/ledger.js';

const { today, migrate, migrationConfig } = await import('../src/db/knex.js');
const year = Number(today().slice(0, 4));
let o; let app;
before(async () => { ({ app } = await setup()); o = await login(app, 'owner@fmk.id'); });
after(() => db.destroy());
const B = '/api/finance/books';
const get = async (p) => { const r = await o.get(`${B}${p}`); assert.equal(r.status, 200, `${p}: ${JSON.stringify(r.body)}`); return r.body; };
const post = async (p, body, status = 201) => { const r = await o.post(`${B}${p}`).send(body); assert.equal(r.status, status, `${p}: ${JSON.stringify(r.body)}`); return r.body; };
const rowOf = (rep, label) => rep.rows.find((r) => r.label === label);

// Invarian yang harus selalu benar, apa pun transaksinya.
async function check(when) {
  const L = await loadLedger();
  const per = {};
  for (const l of L.lines) {
    per[l.key] = (per[l.key] || 0) + l.debit - l.credit;
    assert.ok(L.acc.has(l.code), `akun ${l.code} terdaftar`);
  }
  for (const [k, v] of Object.entries(per)) assert.ok(Math.abs(v) < 0.01, `${when}: entri ${k} tidak seimbang (${v})`);
  for (const y of [year - 1, year]) {
    const nc = await get(`/neraca?year=${y}`);
    assert.ok(nc.balanced, `${when}: neraca ${y} seimbang`);
    const lr = await get(`/laba-rugi?year=${y}`);
    assert.equal(rowOf(nc, 'Pendapatan Periode Ini').ytd, rowOf(lr, 'LABA (RUGI) BERSIH (Net Profit)').ytd, `${when}: laba ${y} di neraca = laba rugi`);
    const ak = await get(`/arus-kas?year=${y}`);
    const cash = nc.rows.filter((r) => /^1-100/.test(r.code || '')).reduce((s, r) => s + r.ytd, 0);
    assert.equal(rowOf(ak, 'Saldo Kas Akhir').ytd, cash, `${when}: saldo arus kas ${y} = kas di neraca`);
    const v = (l) => rowOf(lr, l).months;
    const other = lr.rows.find((r) => r.label.startsWith('Barang Rusak'))?.months || Array(12).fill(0);
    v('Barang Tersedia Dijual').forEach((a, i) => assert.equal(a - v('Persediaan Akhir')[i] - other[i], v('Total Harga Pokok Penjualan')[i], `${when}: rumus HPP bulan ${i + 1}`));
  }
  const nc = await get(`/neraca?year=${year}`);
  const pu = (await get('/piutang')).filter((r) => r.account_code === '1-10100').reduce((s, r) => s + r.remaining, 0);
  assert.equal(pu, rowOf(nc, 'Piutang Usaha').ytd, `${when}: daftar piutang = neraca`);
  const inv = await get('/persediaan');
  assert.equal(inv.purchases.reduce((s, r) => s + r.value_left, 0), rowOf(nc, 'Persediaan Barang').ytd, `${when}: kartu persediaan = neraca`);
  const book = (await o.get('/api/finance/cashbook')).body;
  assert.equal(book.closing, rowOf(await get(`/arus-kas?year=${year}`), 'Saldo Kas Akhir').ytd, `${when}: buku kas = arus kas`);
}

test('data demo: semua laporan saling cocok', () => check('demo'));

test('pembelian kredit, penjualan, pembayaran hutang, dan penghapusan', async () => {
  const inv = await get('/persediaan');
  const m = inv.materials.find((x) => x.name === 'Diamond crepe Lilac');
  const p = await post('/persediaan/pembelian', { date: today(), vendor: 'Toko Kain', material_id: m.id, quantity: 10, unit_price: 30000, shipping: 15000, damaged: 1 });
  let now = (await get('/persediaan')).materials.find((x) => x.id === m.id);
  assert.equal(now.stock, m.stock + 9);
  assert.equal(now.unit_cost, 31500);
  const hu = (await get('/hutang')).find((d) => d.party === 'Toko Kain');
  assert.equal(hu.remaining, 315000);
  await check('beli kredit');

  // Stok lama tanpa harga dipakai lebih dulu (FIFO), sisanya memakai harga beli.
  await post('/persediaan/keluar', { date: today(), activity: 'Penjualan', order_no: 'T/1', material_id: m.id, customer_name: 'Bu Ani', quantity: m.stock + 4, unit_cost: 31500, margin_pct: 30, unit_price: 45000 });
  const lot = (await get('/persediaan')).purchases.find((x) => x.id === p.id);
  assert.deepEqual([lot.qty_out, lot.damaged, lot.qty_left, lot.value_left], [4, 1, 5, 157500]);
  await check('jual kredit');
  await post('/persediaan/keluar', { date: today(), activity: 'Penjualan', order_no: 'T/2', material_id: m.id, customer_name: 'Bu Ani', quantity: 999999, unit_price: 45000 }, 409);

  await post(`/debts/${hu.id}/payments`, { date: today(), amount: 400000, pay_code: '1-10004' }, 422);
  const pay = await post(`/debts/${hu.id}/payments`, { date: today(), amount: 115000, pay_code: '1-10004' });
  assert.equal((await get('/hutang')).find((d) => d.id === hu.id).remaining, 200000);
  await check('bayar hutang');
  assert.equal((await o.del(`${B}/persediaan/pembelian/${p.id}`)).status, 409, 'tidak bisa dihapus: sudah dibayar');
  assert.equal((await o.del(`${B}/jurnal/${pay.id}`)).status, 200);
  assert.equal((await o.del(`${B}/persediaan/pembelian/${p.id}`)).status, 409, 'tidak bisa dihapus: barang sudah terpakai');
  const s = (await get('/persediaan')).out.find((x) => x.order_no === 'T/1');
  assert.equal((await o.del(`${B}/persediaan/keluar/${s.id}`)).status, 200);
  assert.equal((await o.del(`${B}/persediaan/pembelian/${p.id}`)).status, 200);
  now = (await get('/persediaan')).materials.find((x) => x.id === m.id);
  assert.equal(now.stock, m.stock, 'stok kembali seperti semula');
  await check('hapus');
});

test('jurnal manual wajib seimbang dan tampil di buku besar', async () => {
  const line = (account_code, debit, credit) => ({ account_code, debit, credit });
  await post('/jurnal', { date: today(), description: 'x', lines: [line('1-10004', 100, 0), line('3-30001', 0, 90)] }, 422);
  await post('/jurnal', { date: today(), description: 'x', lines: [line('1-10004', 100, 0), line('9-12345', 0, 100)] }, 422);
  await post('/jurnal', { date: '2999-01-01', description: 'x', lines: [line('1-10004', 100, 0), line('3-30001', 0, 100)] }, 422);
  const j = await post('/jurnal', { date: today(), description: 'Tambahan modal', lines: [line('1-10004', 1000000, 0), line('3-30001', 0, 1000000)] });
  const bb = await get('/buku-besar?code=3-30001');
  assert.equal(bb.closing, 1000000);
  assert.equal(rowOf(await get('/arus-kas'), 'Tambahan Modal Disetor').ytd, 1000000);
  await check('jurnal');
  assert.equal((await o.del(`${B}/jurnal/${j.id}`)).status, 200);
});

test('gaji, aset, pajak pesanan, piutang berbunga', async () => {
  const emp = (await get('/gaji')).employees[0];
  await post('/gaji', { employee_id: emp.id, date: today(), base: 5500000, overtime: 560000, bonus: 1000000, tax: 210000, bpjs: 210000, pay_code: '1-10004' });
  const g = (await get('/gaji')).rows.find((r) => r.date === today() && r.employee_id === emp.id);
  assert.deepEqual([g.gross, g.net], [7060000, 6640000]); // contoh yang sama dengan sheet SLIP GAJI
  await post('/gaji', { employee_id: emp.id, date: today(), base: 1, pay_code: '1-10004' }, 409);

  await post('/aset', { code: 'T01', name: 'Mesin bordir', account_code: '1-10704', purchase_date: `${year - 1}-01-15`, amount: 12000000, life_years: 1, residual: 0, contra_code: '3-30999' });
  const a = (await get('/aset')).rows.find((x) => x.code === 'T01');
  assert.deepEqual([a.per_month, a.accumulated, a.book_value], [1000000, 12000000, 0], 'berhenti disusutkan setelah umur habis');

  const proj = [...(await get(`/pendapatan?year=${year}`)).rows, ...(await get(`/pendapatan?year=${year - 1}`)).rows].find((r) => r.status === 'Completed');
  assert.equal((await o.put(`${B}/pendapatan/${proj.id}`).send({ ppn_pct: 11, pph_pct: 0.5 })).status, 200);
  const after = [...(await get(`/pendapatan?year=${year}`)).rows, ...(await get(`/pendapatan?year=${year - 1}`)).rows].find((r) => r.id === proj.id);
  assert.equal(after.dpp + after.ppn, proj.total, 'total tagihan pelanggan tidak berubah');
  assert.equal((await get(`/laba-rugi/pesanan/${proj.id}`)).revenue, after.dpp);

  await post('/debts', { kind: 'piutang', date: today(), account_code: '1-10100', party: 'Bu Tuti', principal: 1000000, interest_pct: 10, contra_code: '1-10001' });
  assert.equal((await get('/piutang')).find((d) => d.party === 'Bu Tuti').remaining, 1100000);
  await check('gaji/aset/pajak/piutang');
});

test('penyusutan bulan terakhir menutup selisih pembulatan', () => {
  const s = depreciationSchedule({ account_code: '1-10704', purchase_date: '2020-01-10', amount: 1000000, residual: 0, life_years: 0.5 }, '2026-01-01');
  assert.equal(s.rows.length, 6);
  assert.equal(s.rows.reduce((x, r) => x + r.amount, 0), 1000000);
});

test('dashboard, setup, klien, dan ekspor Excel', async () => {
  const d = await get('/dashboard');
  const lr = await get('/laba-rugi');
  assert.equal(d.net, rowOf(lr, 'LABA (RUGI) BERSIH (Net Profit)').ytd);
  assert.equal(d.revenue - d.expenses, d.net);
  assert.equal((await o.put(`${B}/setup`).send({ signer_name: 'Ibu Pemilik', cash_default: '4-40000' })).status, 422);
  assert.equal((await o.put(`${B}/setup`).send({ signer_name: 'Ibu Pemilik' })).body.signer_name, 'Ibu Pemilik');
  assert.ok((await get('/setup')).accounts.length >= 176);
  assert.ok((await get('/klien'))[0].company);
  const x = await o.get(`${B}/export.xlsx`).buffer(true).parse((res, cb) => { const c = []; res.on('data', (v) => c.push(v)); res.on('end', () => cb(null, Buffer.concat(c))); });
  assert.equal(x.status, 200);
  assert.equal(x.body.subarray(0, 2).toString(), 'PK');
});

test('RBAC: admin dan pelanggan ditolak dari seluruh modul pembukuan', async () => {
  for (const who of ['siti@fmk.id', 'dewi@fmk.id', 'nadia.sehati@email.com']) {
    const u = await login(app, who);
    for (const p of ['/dashboard', '/laba-rugi', '/neraca', '/jurnal', '/gaji', '/klien', '/setup', '/export.xlsx']) assert.equal((await u.get(`${B}${p}`)).status, 403, `${who} ${p}`);
    assert.equal((await u.post(`${B}/jurnal`).send({})).status, 403);
  }
});

test('migrasi bisa dibatalkan dan diulang saat database berisi data (npm run seed -- --reset)', async () => {
  await db.migrate.rollback(migrationConfig, true);
  assert.equal(await db.schema.hasTable('accounts'), false);
  await migrate();
  assert.equal(await db.schema.hasTable('accounts'), true);
});
