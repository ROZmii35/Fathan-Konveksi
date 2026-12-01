import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { setup, login, request, db, flushAudit, PNG } from './helpers.js';
import { encrypt, decrypt, verifyPassword } from '../src/security/crypto.js';
import { verifyAuditChain } from '../src/security/audit.js';

let app;
before(async () => { ({ app } = await setup()); });
after(() => db.destroy());

describe('Autentikasi & OAuth 2.0 token', () => {
  test('login dengan email dan nomor WhatsApp', async () => {
    const a = await login(app, 'owner@fmk.id');
    assert.equal(a.user.role, 'owner');
    const b = await login(app, '0813-2271-2271');
    assert.equal(b.user.email, 'siti@fmk.id');
  });

  test('pesan error login generik (tidak membocorkan akun mana yang ada)', async () => {
    const r1 = await request(app).post('/api/auth/login').send({ identifier: 'owner@fmk.id', password: 'salah123' });
    const r2 = await request(app).post('/api/auth/login').send({ identifier: 'tidakada@fmk.id', password: 'salah123' });
    assert.equal(r1.status, 401);
    assert.equal(r2.status, 401);
    assert.equal(r1.body.error, r2.body.error);
  });

  test('akun terkunci setelah 5 kali gagal', async () => {
    for (let i = 0; i < 5; i++) await request(app).post('/api/auth/login').send({ identifier: 'rina@fmk.id', password: 'salah-terus1' });
    const r = await request(app).post('/api/auth/login').send({ identifier: 'rina@fmk.id', password: 'FmkDemo#2026' });
    assert.equal(r.status, 423);
  });

  test('akun nonaktif tidak bisa masuk', async () => {
    const r = await request(app).post('/api/auth/login').send({ identifier: 'ahmad@fmk.id', password: 'FmkDemo#2026' });
    assert.equal(r.status, 403);
  });

  test('payload injeksi SQL di login ditolak dengan aman', async () => {
    const r = await request(app).post('/api/auth/login').send({ identifier: "' OR 1=1 --", password: "' OR '1'='1" });
    assert.equal(r.status, 401);
  });

  test('access token wajib, token palsu/alg none ditolak', async () => {
    assert.equal((await request(app).get('/api/orders')).status, 401);
    const none = `${Buffer.from('{"alg":"none","typ":"at+jwt"}').toString('base64url')}.${Buffer.from('{"sub":"1","role":"owner","ver":0}').toString('base64url')}.`;
    assert.equal((await request(app).get('/api/orders').set('Authorization', `Bearer ${none}`)).status, 401);
    const { token } = await login(app, 'nadia.sehati@email.com');
    const [h, p, s] = token.split('.');
    const forged = JSON.parse(Buffer.from(p, 'base64url'));
    forged.role = 'owner';
    forged.sub = '1';
    const t2 = `${h}.${Buffer.from(JSON.stringify(forged)).toString('base64url')}.${s}`;
    assert.equal((await request(app).get('/api/finance/dashboard').set('Authorization', `Bearer ${t2}`)).status, 401);
  });

  test('refresh token dirotasi; pemakaian ulang token lama mencabut seluruh sesi', async () => {
    const agent = request.agent(app);
    const login1 = await agent.post('/api/auth/login').send({ identifier: 'dewi@fmk.id', password: 'FmkDemo#2026' });
    const oldCookie = login1.headers['set-cookie'][0].split(';')[0];
    assert.match(login1.headers['set-cookie'][0], /HttpOnly/i);
    assert.match(login1.headers['set-cookie'][0], /SameSite=Strict/i);
    const r1 = await agent.post('/api/auth/refresh').set('X-Requested-With', 'fmk-web');
    assert.equal(r1.status, 200);
    // Penyerang memakai cookie lama setelah masa tenggang
    await db('refresh_tokens').whereNotNull('revoked_at').update({ revoked_at: new Date(Date.now() - 60000).toISOString() });
    const attack = await request(app).post('/api/auth/refresh').set('Cookie', oldCookie).set('X-Requested-With', 'fmk-web');
    assert.equal(attack.status, 401);
    const victim = await agent.post('/api/auth/refresh').set('X-Requested-With', 'fmk-web');
    assert.equal(victim.status, 401, 'sesi korban juga dicabut');
    await flushAudit();
    assert.ok(await db('audit_logs').where({ action: 'TOKEN_REUSE_DETECTED' }).first());
  });

  test('refresh tanpa header CSRF ditolak', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ identifier: 'owner@fmk.id', password: 'FmkDemo#2026' });
    assert.equal((await agent.post('/api/auth/refresh')).status, 403);
  });

  test('kebijakan kata sandi menolak sandi lemah', async () => {
    const r = await request(app).post('/api/auth/register').send({ name: 'Uji', phone: '081200001111', email: 'uji@contoh.test', password: '12345678', consent: true });
    assert.equal(r.status, 422);
  });
});

describe('RBAC', () => {
  test('admin tidak bisa membuka keuangan & manajemen pengguna', async () => {
    const s = await login(app, 'siti@fmk.id');
    assert.equal((await s.get('/api/finance/dashboard')).status, 403);
    assert.equal((await s.get('/api/users')).status, 403);
    assert.equal((await s.get('/api/audit-logs')).status, 403);
  });
  test('pelanggan tidak bisa membuka data pelanggan lain', async () => {
    const n = await login(app, 'nadia.sehati@email.com');
    assert.equal((await n.get('/api/customers')).status, 403);
    assert.equal((await n.get('/api/materials')).status, 403);
  });
  test('pemilik punya akses penuh', async () => {
    const o = await login(app, 'owner@fmk.id');
    assert.equal((await o.get('/api/finance/dashboard')).status, 200);
    assert.equal((await o.get('/api/users')).status, 200);
  });
  test('pelanggan tidak bisa membuat akun staf (eskalasi hak akses)', async () => {
    const n = await login(app, 'nadia.sehati@email.com');
    const r = await n.post('/api/users').send({ name: 'X', email: 'x@x.test', phone: '081299998888', password: 'abcd1234', duties: ['pesanan'] });
    assert.equal(r.status, 403);
  });
  test('mass assignment: register tidak bisa memilih peran', async () => {
    const r = await request(app).post('/api/auth/register').send({ name: 'Penyusup', phone: '081277770000', email: 'penyusup@contoh.test', password: 'rahasia123', consent: true, role: 'owner', role_id: 1 });
    assert.equal(r.status, 201);
    assert.equal(r.body.user.role, 'customer');
  });
});

describe('ABAC', () => {
  test('IDOR: pelanggan tidak bisa membuka pesanan pelanggan lain', async () => {
    const n = await login(app, 'nadia.sehati@email.com');
    const mine = (await n.get('/api/orders')).body.map((o) => o.id);
    const other = await db('orders').whereNotIn('id', mine).first('id');
    assert.equal((await n.get(`/api/orders/${other.id}`)).status, 403);
    assert.equal((await n.get(`/api/orders/${other.id}/invoice.pdf`)).status, 403);
    assert.equal((await n.get(`/api/orders/${mine[0]}`)).status, 200);
  });

  test('admin produksi tidak bisa mencatat pembayaran; admin pembayaran tidak bisa memindah tahap', async () => {
    const order = await db('orders').where({ status: 'diproses' }).first();
    const dewi = await login(app, 'dewi@fmk.id'); // produksi + stok
    const siti = await login(app, 'siti@fmk.id'); // pesanan + pembayaran + pelanggan
    assert.equal((await dewi.post(`/api/orders/${order.id}/payments`).send({ amount: 1000, type: 'Cicilan' })).status, 403);
    assert.equal((await siti.post(`/api/orders/${order.id}/advance`).send({ target: 'finishing' })).status, 403);
    assert.equal((await dewi.post(`/api/orders/${order.id}/advance`).send({ target: 'finishing' })).status, 200);
  });

  test('produksi tidak boleh dimulai sebelum DP tercatat', async () => {
    const o = await login(app, 'owner@fmk.id');
    const order = await db('orders').where({ status: 'menunggu_dp' }).first();
    const r = await o.post(`/api/orders/${order.id}/advance`).send({ target: 'pesanan_masuk' });
    assert.equal(r.status, 403);
    assert.match(r.body.error, /DP/);
  });

  test('tidak bisa melompati tahap produksi', async () => {
    const o = await login(app, 'owner@fmk.id');
    const order = await db('orders').where({ status: 'diproses' }).first();
    assert.equal((await o.post(`/api/orders/${order.id}/advance`).send({ target: 'diserahkan' })).status, 403);
  });

  test('pesanan yang sudah diproduksi tidak bisa diubah rinciannya', async () => {
    const s = await login(app, 'siti@fmk.id');
    const order = await db('orders').where({ status: 'finishing' }).first();
    const r = await s.put(`/api/orders/${order.id}/quote`).send({ items: [{ color: 'Sage', quantity: 1, unit_price: 1 }], due_date: '2030-01-01' });
    assert.equal(r.status, 403);
  });

  test('kontak pelanggan disamarkan untuk admin tanpa tugas pelanggan', async () => {
    const owner = await login(app, 'owner@fmk.id');
    await owner.post('/api/users').send({ name: 'Admin Bayar', email: 'bayar@fmk.id', phone: '081266665555', password: 'bayar12345', duties: ['pembayaran'] });
    const pay = await login(app, 'bayar@fmk.id', 'bayar12345');
    const cust = await db('customers').where({ name: 'Komunitas Muslimah Sehati' }).first();
    const masked = (await pay.get(`/api/customers/${cust.id}`)).body;
    assert.match(masked.phone, /\*\*\*\*/);
    assert.equal(masked.contact_visible, false);
    const full = (await owner.get(`/api/customers/${cust.id}`)).body;
    assert.equal(full.contact_visible, true);
    assert.doesNotMatch(full.phone, /\*/);
  });

  test('transaksi keuangan lama (tutup buku) tidak bisa dihapus', async () => {
    const o = await login(app, 'owner@fmk.id');
    const old = await db('expenses').where('created_at', '<', new Date(Date.now() - 40 * 86400000).toISOString()).first();
    assert.equal((await o.del(`/api/finance/expenses/${old.id}`)).status, 403);
  });

  test('perubahan tugas admin langsung mencabut token lama', async () => {
    const owner = await login(app, 'owner@fmk.id');
    const target = await login(app, 'bayar@fmk.id', 'bayar12345');
    assert.equal((await target.get('/api/payments/pending')).status, 200);
    const u = await db('users').where({ email: 'bayar@fmk.id' }).first();
    await owner.patch(`/api/users/${u.id}`).send({ duties: ['stok'] });
    assert.equal((await target.get('/api/payments/pending')).status, 401);
  });
});

describe('Enkripsi', () => {
  test('nomor WA & alamat tersimpan terenkripsi, bukan teks biasa', async () => {
    const c = await db('customers').where({ name: 'Komunitas Muslimah Sehati' }).first();
    assert.doesNotMatch(c.phone_enc, /0812/);
    assert.match(c.phone_enc, /^v1:/);
    assert.equal(decrypt(c.phone_enc), '081277817781');
    assert.match(decrypt(c.address_enc), /Melati/);
  });
  test('AES-GCM mendeteksi ciphertext yang diubah', () => {
    const e = encrypt('rahasia');
    const parts = e.split(':');
    const ct = Buffer.from(parts[3], 'base64url');
    ct[0] ^= 1;
    parts[3] = ct.toString('base64url');
    assert.throws(() => decrypt(parts.join(':')));
  });
  test('kata sandi di-hash scrypt dengan salt', async () => {
    const [a, b] = await db('users').whereIn('email', ['owner@fmk.id', 'siti@fmk.id']).select('password');
    assert.match(a.password, /^scrypt\$/);
    assert.notEqual(a.password, b.password, 'salt berbeda walau sandi sama');
    assert.equal(await verifyPassword('FmkDemo#2026', a.password), true);
  });
  test('file bukti transfer disimpan terenkripsi di disk & tipe file divalidasi', async () => {
    const n = await login(app, 'nadia.sehati@email.com');
    const order = (await n.get('/api/orders')).body.find((o) => o.remaining > 0 && o.status !== 'pengajuan');
    const bad = await n.post(`/api/orders/${order.id}/payments/proof`).field('amount', '1000').attach('proof', Buffer.from('<?php system($_GET[1]); ?>'), 'shell.png');
    assert.equal(bad.status, 415);
    const ok = await n.post(`/api/orders/${order.id}/payments/proof`).field('amount', '1000').attach('proof', PNG, 'bukti.png');
    assert.equal(ok.status, 201);
    const dir = process.env.STORAGE_DIR;
    const files = readdirSync(dir);
    assert.ok(files.length > 0);
    const raw = readFileSync(`${dir}/${files[0]}`);
    assert.equal(raw.includes(PNG.subarray(1, 4)), false, 'isi file tidak tersimpan apa adanya');
  });
});

describe('Audit trail', () => {
  test('aksi penting & penolakan akses tercatat', async () => {
    await flushAudit();
    for (const a of ['LOGIN_SUCCESS', 'LOGIN_FAILED', 'ACCESS_DENIED', 'ACCOUNT_LOCKED']) {
      assert.ok(await db('audit_logs').where({ action: a }).first(), `${a} tercatat`);
    }
  });
  test('rantai hash valid, dan manipulasi langsung di DB terdeteksi', async () => {
    await flushAudit();
    assert.equal((await verifyAuditChain()).valid, true);
    const row = await db('audit_logs').where({ action: 'LOGIN_FAILED' }).first();
    await db('audit_logs').where({ id: row.id }).update({ description: 'dihapus jejaknya' });
    const r = await verifyAuditChain();
    assert.equal(r.valid, false);
    assert.equal(r.brokenAt, row.id);
  });
});

describe('Header keamanan', () => {
  test('CSP, anti-clickjacking, nosniff; tanpa X-Powered-By', async () => {
    const r = await request(app).get('/api/health');
    assert.match(r.headers['content-security-policy'], /frame-ancestors 'none'/);
    assert.equal(r.headers['x-content-type-options'], 'nosniff');
    assert.equal(r.headers['x-powered-by'], undefined);
    assert.equal(r.headers['cache-control'], 'no-store');
  });
});
