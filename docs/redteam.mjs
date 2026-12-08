// Pengujian Red Team otomatis terhadap FMK (aplikasi sendiri, untuk UTS).
// Jalankan: node redteam.mjs   (butuh server FMK menyala di :5173)
const BASE = 'http://localhost:5000';
const PW = 'FmkDemo#2026';
const out = [];
const log = (s = '') => { out.push(s); console.log(s); };
const line = () => log('-'.repeat(70));

let passed = 0, failed = 0;
function check(cond, okMsg, badMsg) {
  if (cond) { passed++; log(`   [LULUS] ${okMsg}`); }
  else { failed++; log(`   [GAGAL] ${badMsg}`); }
}

async function login(identifier, password = PW) {
  const r = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, token: j.access_token, body: j };
}
const H = (t) => ({ Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' });
async function api(path, token, opts = {}) {
  const r = await fetch(`${BASE}/api${path}`, { ...opts, headers: { ...(token ? H(token) : {}), ...(opts.headers || {}) } });
  let body = null; try { body = await r.json(); } catch {}
  return { status: r.status, body };
}

log('======================================================================');
log('  LAPORAN PENGUJIAN RED TEAM - WEBSITE FMK (Fathan Mubina Konveksi)');
log('  Dijalankan otomatis terhadap ' + BASE);
log('  Tanggal: ' + new Date().toLocaleString('id-ID'));
log('======================================================================');

// Ambil token yang sering dipakai
const owner = await login('owner@fmk.id');
const nadia = await login('nadia.sehati@email.com');
const siti = await login('siti@fmk.id');
const dewi = await login('dewi@fmk.id');

// ---------- 1. Akses API tanpa login (STRIDE: Spoofing) ----------
line(); log('SERANGAN 1 - Akses API tanpa login  (STRIDE: Spoofing)');
log('   Tujuan: data tidak boleh bisa diambil tanpa autentikasi.');
{
  const r = await api('/orders', null);
  log(`   GET /api/orders tanpa token  ->  HTTP ${r.status} ${JSON.stringify(r.body)}`);
  check(r.status === 401, 'Ditolak 401 Unauthorized.', `Seharusnya 401, dapat ${r.status}.`);
}

// ---------- 2. Security headers ----------
line(); log('SERANGAN 2 - Pemeriksaan Security Headers');
log('   Tujuan: respons API memasang header keamanan.');
{
  const r = await fetch(`${BASE}/api/health`);
  const want = ['content-security-policy', 'x-content-type-options', 'referrer-policy', 'cross-origin-resource-policy', 'cache-control'];
  for (const h of want) log(`   ${h}: ${r.headers.get(h) || '(tidak ada)'}`);
  log(`   x-powered-by: ${r.headers.get('x-powered-by') || '(tidak ada - bagus, teknologi server disembunyikan)'}`);
  const ada = want.filter((h) => r.headers.get(h)).length;
  check(ada >= 4 && !r.headers.get('x-powered-by'), `${ada}/5 header keamanan aktif & X-Powered-By disembunyikan.`, 'Header keamanan kurang.');
}

// ---------- 3. Token JWT dipalsukan (Spoofing / Elevation) ----------
line(); log('SERANGAN 3 - Memalsukan access token jadi owner  (STRIDE: Spoofing/Elevation)');
log('   Tujuan: server menolak token yang tanda tangannya tidak cocok.');
{
  const [h, p, s] = nadia.token.split('.');
  const b64 = (x) => Buffer.from(x).toString('base64url');
  const isi = JSON.parse(Buffer.from(p, 'base64url').toString());
  isi.role = 'owner'; isi.sub = '1';
  const palsu = `${h}.${b64(JSON.stringify(isi))}.${s}`;
  const rAsli = await api('/finance/dashboard', nadia.token);
  const rPalsu = await api('/finance/dashboard', palsu);
  log(`   Token ASLI pelanggan -> /finance/dashboard  ->  HTTP ${rAsli.status} (403 = ditolak RBAC)`);
  log(`   Token PALSU (role=owner) -> /finance/dashboard  ->  HTTP ${rPalsu.status} (401 = tanda tangan invalid)`);
  check(rAsli.status === 403 && rPalsu.status === 401, 'Token asli ditolak RBAC (403); token palsu ditolak (401).', 'Hasil tidak sesuai.');
}

// ---------- 4. IDOR (Information disclosure) ----------
line(); log('SERANGAN 4 - IDOR: pelanggan membuka pesanan milik orang lain  (STRIDE: Information disclosure)');
log('   Tujuan: pelanggan hanya boleh melihat pesanannya sendiri (ABAC).');
{
  const mine = (await api('/orders', nadia.token)).body.map((o) => o.id);
  // cari pesanan yang BUKAN milik nadia
  const all = (await api('/orders', owner.token)).body.map((o) => o.id);
  const other = all.find((id) => !mine.includes(id));
  const r = await api(`/orders/${other}`, nadia.token);
  log(`   Pesanan milik Nadia: [${mine.join(', ')}]`);
  log(`   Nadia buka pesanan #${other} (bukan miliknya)  ->  HTTP ${r.status} ${JSON.stringify(r.body)}`);
  check(r.status === 403, 'Ditolak 403 "bukan milik Anda".', `Seharusnya 403, dapat ${r.status}.`);
}

// ---------- 5. Eskalasi: pelanggan ke endpoint pemilik (RBAC) ----------
line(); log('SERANGAN 5 - Pelanggan membuka fitur pemilik  (STRIDE: Elevation of privilege / RBAC)');
log('   Tujuan: endpoint pemilik/admin menolak pelanggan.');
{
  const eps = ['/finance/dashboard', '/users', '/audit-logs', '/customers'];
  let all403 = true;
  for (const ep of eps) { const r = await api(ep, nadia.token); log(`   Nadia -> ${ep}  ->  HTTP ${r.status}`); if (r.status !== 403) all403 = false; }
  const mk = await api('/users', nadia.token, { method: 'POST', body: JSON.stringify({ name: 'X', email: 'x@x.test', phone: '081299998888', password: 'abcd1234', duties: ['pesanan'] }) });
  log(`   Nadia coba BUAT akun staf  ->  HTTP ${mk.status}`);
  check(all403 && mk.status === 403, 'Semua endpoint pemilik & pembuatan staf ditolak 403.', 'Ada yang lolos.');
}

// ---------- 6. Admin di luar tugasnya (ABAC) ----------
line(); log('SERANGAN 6 - Admin bertindak di luar tugasnya  (RBAC + ABAC)');
log('   Tujuan: admin pembayaran tak boleh ubah produksi; admin produksi tak boleh catat bayar.');
{
  const o = (await api('/orders', owner.token)).body.find((x) => x.status === 'diproses');
  const sitiProd = await api(`/orders/${o.id}/advance`, siti.token, { method: 'POST', body: JSON.stringify({ target: 'finishing' }) });
  const dewiPay = await api(`/orders/${o.id}/payments`, dewi.token, { method: 'POST', body: JSON.stringify({ amount: 1000, type: 'Cicilan' }) });
  log(`   Siti (pembayaran) -> majukan produksi  ->  HTTP ${sitiProd.status} ${JSON.stringify(sitiProd.body?.error || '')}`);
  log(`   Dewi (produksi)  -> catat pembayaran   ->  HTTP ${dewiPay.status} ${JSON.stringify(dewiPay.body?.error || '')}`);
  check(sitiProd.status === 403 && dewiPay.status === 403, 'Keduanya ditolak 403 sesuai tugas (ABAC).', 'Ada yang lolos.');
}

// ---------- 7. Aturan bisnis (ABAC resource) ----------
line(); log('SERANGAN 7 - Melanggar aturan bisnis  (ABAC: atribut resource)');
log('   Tujuan: produksi tak mulai sebelum DP; tahap tak boleh dilompati.');
{
  const L = (await api('/orders', owner.token)).body;
  const dp = L.find((x) => x.status === 'menunggu_dp');
  const pr = L.find((x) => x.status === 'diproses');
  let r1 = { status: 'n/a' }, r2 = { status: 'n/a' };
  if (dp) { r1 = await api(`/orders/${dp.id}/advance`, owner.token, { method: 'POST', body: JSON.stringify({ target: 'pesanan_masuk' }) }); log(`   Majukan pesanan tanpa DP  ->  HTTP ${r1.status} ${JSON.stringify(r1.body?.error || '')}`); }
  if (pr) { r2 = await api(`/orders/${pr.id}/advance`, owner.token, { method: 'POST', body: JSON.stringify({ target: 'diserahkan' }) }); log(`   Lompat tahap diproses->diserahkan  ->  HTTP ${r2.status} ${JSON.stringify(r2.body?.error || '')}`); }
  check(r1.status === 403 && r2.status === 403, 'Aturan bisnis menolak keduanya (403).', 'Ada yang lolos / data demo kurang.');
}

// ---------- 8. SQL Injection ----------
line(); log('SERANGAN 8 - SQL Injection pada form login  (STRIDE: Tampering)');
log('   Tujuan: input jahat tidak dijalankan sebagai perintah database.');
{
  const r = await login("' OR 1=1 --", "' OR '1'='1");
  log(`   Login identifier="' OR 1=1 --"  ->  HTTP ${r.status} ${JSON.stringify(r.body)}`);
  check(r.status === 401, 'Ditolak 401, tidak ada bypass.', `Seharusnya 401, dapat ${r.status}.`);
}

// ---------- 9. Mass assignment ----------
line(); log('SERANGAN 9 - Daftar sambil menyisipkan role=owner  (STRIDE: Elevation)');
log('   Tujuan: server mengabaikan field role yang diselundupkan.');
{
  const em = `redteam_${Date.now()}@contoh.test`;
  const r = await fetch(`${BASE}/api/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Red Team', phone: '0812' + String(Date.now()).slice(-8), email: em, password: 'rahasia123', consent: true, role: 'owner', role_id: 1 }) });
  const j = await r.json().catch(() => ({}));
  log(`   Daftar dgn role:owner  ->  HTTP ${r.status}, peran hasil = "${j.user?.role}"`);
  check(r.status === 201 && j.user?.role === 'customer', 'Akun dibuat sebagai customer, bukan owner.', 'Role berhasil diselundupkan!');
}

// ---------- 10. Nominal melebihi tagihan ----------
line(); log('SERANGAN 10 - Bayar melebihi sisa tagihan  (STRIDE: Tampering)');
log('   Tujuan: validasi nominal di server.');
{
  const list = (await api('/orders', owner.token)).body;
  const o = Array.isArray(list) ? list.find((x) => x.remaining > 0 && !['pengajuan', 'penawaran', 'dibatalkan'].includes(x.status)) : null;
  const r = await api(`/orders/${o.id}/payments`, owner.token, { method: 'POST', body: JSON.stringify({ amount: o.remaining + 1000000, type: 'Pelunasan' }) });
  log(`   Bayar Rp${(o.remaining + 1000000).toLocaleString('id-ID')} utk sisa Rp${o.remaining.toLocaleString('id-ID')}  ->  HTTP ${r.status} ${JSON.stringify(r.body?.error || '')}`);
  check(r.status === 422, 'Ditolak 422 (nominal melebihi tagihan).', `Seharusnya 422, dapat ${r.status}.`);
}

// ---------- 11. Audit trail: penolakan tercatat ----------
line(); log('SERANGAN 11 - Verifikasi pencatatan Audit Trail  (STRIDE: Repudiation)');
log('   Tujuan: percobaan akses yang ditolak tercatat.');
{
  const r = await api('/audit-logs?outcome=denied&page=1', owner.token);
  const n = r.body?.total ?? 0;
  log(`   Entri audit dengan hasil "Ditolak" (ACCESS_DENIED): ${n} entri`);
  if (r.body?.rows?.[0]) { const e = r.body.rows[0]; log(`   Contoh terbaru: #${e.id} ${e.action} - ${e.actor} - ${e.description?.slice(0, 55)}`); }
  check(n > 0, `${n} penolakan tercatat di audit trail.`, 'Tidak ada yang tercatat.');
}

// ---------- 12. Integritas audit (hash chain) ----------
line(); log('SERANGAN 12 - Integritas Audit Log (hash chain)  (STRIDE: Tampering/Repudiation)');
log('   Tujuan: log tidak bisa diubah diam-diam.');
{
  const r = await api('/audit-logs/verify', owner.token);
  log(`   Verifikasi rantai hash  ->  valid=${r.body?.valid}, total=${r.body?.total} entri`);
  check(r.body?.valid === true, 'Rantai hash UTUH (tidak ada manipulasi).', 'Rantai rusak.');
}

line();
log(`HASIL: ${passed} LULUS, ${failed} GAGAL dari ${passed + failed} pengujian.`);
log('Catatan: OAuth2/OIDC (login SSO) & enkripsi-at-rest diuji terpisah (lihat laporan).');
line();

import('node:fs').then((fs) => fs.writeFileSync(new URL('./bukti-redteam.txt', import.meta.url), out.join('\n'), 'utf8'));
