# 1. Threat Modeling (STRIDE) — Sistem FMK

Dokumen ini memetakan ancaman terhadap website e-commerce + pembukuan **Fathan Mubina Konveksi (FMK)** memakai metode **STRIDE** (Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege), lalu menunjukkan mitigasi yang **sudah diimplementasikan di kode** beserta lokasinya dan risiko sisa.

## 1.1 Langkah yang dilakukan

1. **Identifikasi aset** — apa yang harus dilindungi.
2. **Identifikasi aktor** — siapa yang berinteraksi (sah maupun penyerang).
3. **Gambar Data Flow Diagram (DFD)** dan tentukan *trust boundary*.
4. **Terapkan STRIDE per elemen DFD** (proses, penyimpanan data, aliran data, entitas luar).
5. **Tentukan mitigasi** dan implementasikan di kode.
6. **Nilai risiko** (Kemungkinan × Dampak) → *risk register*.
7. **Validasi** dengan unit test keamanan (`backend/tests/security.test.js`) dan pentest oleh tim lain (lihat `04-PENTEST-GUIDE.md`).

## 1.2 Aset

| ID | Aset | Kenapa penting |
|----|------|----------------|
| A1 | Kredensial (hash kata sandi, refresh token, access token, kunci rahasia `.env`) | Pengambilalihan akun |
| A2 | Data pribadi pelanggan (nama, nomor WhatsApp, alamat) | Privasi (UU PDP No. 27/2022) |
| A3 | Data keuangan (buku kas, laba rugi, pembayaran) | Hanya untuk pemilik usaha |
| A4 | Data pesanan & produksi | Operasional usaha |
| A5 | File bukti transfer & lampiran desain | Data pribadi + bukti finansial |
| A6 | Audit log | Bukti forensik, akuntabilitas |
| A7 | Ketersediaan layanan | Pelanggan memesan, staf bekerja |

## 1.3 Aktor

| Aktor | Peran di sistem | Tingkat kepercayaan |
|-------|-----------------|---------------------|
| Pengunjung anonim | Lihat katalog, daftar, masuk | Tidak dipercaya |
| Pelanggan (`customer`) | Ajukan pesanan, pantau tahap, kirim bukti transfer, lihat tagihan sendiri | Terautentikasi, akses terbatas pada datanya sendiri |
| Admin (`admin`) + atribut **tugas** (pesanan, pembayaran, produksi, stok, pelanggan) | Operasional sesuai tugas | Terautentikasi, dibatasi RBAC + ABAC |
| Pemilik (`owner`) | Semua, termasuk keuangan, pengguna, audit | Paling dipercaya |
| Identity Provider (Google / FMK SSO) | Mengautentikasi pengguna via OIDC | Dipercaya terbatas (token divalidasi) |
| Penyerang eksternal / orang dalam jahat | — | Musuh |

## 1.4 Data Flow Diagram

```mermaid
flowchart LR
  subgraph Internet["Zona tidak dipercaya (Internet)"]
    V[Pengunjung / Pelanggan / Admin / Pemilik<br/>Browser]
    IDP[(Identity Provider<br/>Google / FMK SSO)]
  end
  subgraph Server["Zona server (trust boundary TB2)"]
    API[[Express API<br/>auth, RBAC/ABAC, validasi]]
    FS[(Penyimpanan file<br/>terenkripsi AES-GCM)]
    DB[(Database<br/>SQLite / PostgreSQL Supabase)]
    AUD[(audit_logs<br/>hash chain HMAC)]
  end
  V -- "HTTPS: JSON + Bearer token (TB1)" --> API
  V -- "Cookie refresh HttpOnly SameSite=Strict" --> API
  V -- "Redirect OIDC (code + PKCE)" --> IDP
  IDP -- "code -> token (back-channel)" --> API
  API --> DB
  API --> FS
  API --> AUD
```

Trust boundary: **TB1** browser ↔ API (semua input dianggap jahat), **TB2** API ↔ penyimpanan, **TB3** API ↔ IdP eksternal.

## 1.5 Analisis STRIDE + mitigasi yang diimplementasikan

| # | Kategori | Ancaman (elemen DFD) | Mitigasi di FMK | Lokasi kode |
|---|----------|----------------------|-----------------|-------------|
| S1 | **Spoofing** | Brute force / credential stuffing ke `/auth/login` | Rate limit 10x/15 menit per IP+akun; akun dikunci 15 menit setelah 5 gagal; pesan error generik; waktu respons disamakan (dummy hash) | `middleware/limits.js`, `routes/auth.js`, `security/crypto.js#verifyPassword` |
| S2 | Spoofing | Pemalsuan access token (ubah `role`, `alg:none`) | JWT HS256 dengan kunci 256-bit, verifikasi `iss`, `aud`, `typ=at+jwt`, algoritma dikunci `HS256`; user dimuat ulang dari DB setiap request | `security/tokens.js`, `middleware/auth.js` |
| S3 | Spoofing | Pencurian refresh token | Cookie `HttpOnly` + `SameSite=Strict` + `Secure` (produksi); hanya hash SHA-256 yang disimpan; **rotasi** setiap dipakai; **deteksi pemakaian ulang** → seluruh keluarga sesi dicabut | `security/tokens.js#rotateSession` |
| S4 | Spoofing | Login OIDC dipalsukan (CSRF login, code injection, replay ID token) | Authorization Code + **PKCE S256**, `state`, `nonce`, validasi ID Token (tanda tangan JWKS, iss, aud, exp) oleh `openid-client`; transaksi disimpan di cookie terenkripsi 10 menit | `security/oidc.js` |
| S5 | Spoofing | Pengambilalihan akun lewat IdP dengan email belum terverifikasi | Penautan akun hanya jika `email_verified=true` dari IdP | `routes/auth.js` (callback OIDC) |
| T1 | **Tampering** | SQL injection | Query builder Knex dengan parameter binding; tidak ada SQL mentah dari input | seluruh `routes/*` |
| T2 | Tampering | Mass assignment (kirim `role`, `role_id`, `total_amount`) | Validasi skema **zod** — hanya field yang didefinisikan yang dipakai; total dihitung server | `lib/http.js#parse`, skema di tiap route |
| T3 | Tampering | Manipulasi harga/nominal (bayar > sisa, tanggal masa depan) | Validasi bisnis di server (nominal ≤ sisa tagihan, integer, tanggal ≤ hari ini) | `routes/orders.js`, `routes/finance.js` |
| T4 | Tampering | Ubah data terenkripsi di DB | AES-256-**GCM** (authenticated) → perubahan ciphertext gagal didekripsi | `security/crypto.js` |
| T5 | Tampering | Hapus/ubah jejak di audit log langsung di DB | Rantai hash HMAC-SHA256 dengan kunci terpisah + tombol "Verifikasi integritas log" | `security/audit.js`, `/api/audit-logs/verify` |
| T6 | Tampering | Race condition stok (dua admin keluarkan bahan bersamaan) | Update bersyarat (optimistic locking) dalam transaksi | `routes/stock.js` |
| T7 | Tampering | Unggah file berbahaya (web shell berekstensi .png) | Cek *magic bytes* (JPG/PNG/PDF saja), batas 5 MB, nama acak UUID, disimpan di luar folder publik, disajikan sebagai `attachment` + `nosniff` + CSP `default-src 'none'` | `lib/uploads.js` |
| R1 | **Repudiation** | Staf menyangkal mengubah status/pembayaran | Audit trail untuk semua aksi penting (siapa, apa, kapan, IP, user-agent, hasil) | `security/audit.js` + pemanggilan `audit()` di setiap route |
| R2 | Repudiation | Penyangkalan karena log bisa diedit | Hash chain (lihat T5) | `security/audit.js` |
| I1 | **Information disclosure** | IDOR: pelanggan membuka `/api/orders/<id orang lain>` | ABAC `order:view` — pelanggan hanya pesanan dengan `customer_id` miliknya | `security/access.js` |
| I2 | Info disclosure | Kebocoran nomor WA/alamat dari DB dump | Enkripsi kolom AES-256-GCM + blind index HMAC untuk pencarian | `security/crypto.js`, kolom `*_enc`, `*_hash` |
| I3 | Info disclosure | Admin melihat kontak pelanggan di luar tugasnya | ABAC level-field: nomor disamarkan `0812-****-7781` kecuali tugas Pelanggan/Pesanan; akses kontak lengkap dicatat (`PII_VIEW`) | `routes/customers.js` |
| I4 | Info disclosure | Admin melihat saldo & laba | RBAC: modul `/finance/*` hanya `owner` | `routes/finance.js` |
| I5 | Info disclosure | Stack trace / detail error bocor | Handler error terpusat; 5xx hanya "Terjadi kesalahan pada server" | `app.js` |
| I6 | Info disclosure | XSS mencuri token | Access token di memori (bukan localStorage), refresh di cookie HttpOnly; React meng-escape output; CSP `script-src 'self'` | `frontend/src/api.js`, `app.js` (helmet) |
| I7 | Info disclosure | Data sensitif tersimpan di cache/proxy | `Cache-Control: no-store` untuk semua `/api` | `app.js` |
| I8 | Info disclosure | Rahasia ter-commit ke Git | Semua kunci di `.env` (di-ignore), dibuat acak oleh `npm run setup` | `scripts/setup-env.js`, `.gitignore` |
| D1 | **Denial of service** | Banjir request | Rate limit global 300/menit/IP, batas body JSON 100 KB, batas file 5 MB | `middleware/limits.js`, `app.js` |
| D2 | DoS | Spam pengajuan pesanan | ABAC lingkungan: maksimal 3 pengajuan terbuka per pelanggan | `security/access.js#request:create` |
| D3 | DoS | Kunci akun korban dengan sengaja (lockout abuse) | Lockout hanya 15 menit; pemilik bisa membuka kunci; rate-limit per IP | `routes/users.js` (`unlock`) |
| E1 | **Elevation of privilege** | Pelanggan memanggil endpoint admin/pemilik | RBAC `requirePerm` / `requireRole` di setiap route, deny-by-default | `security/access.js` |
| E2 | EoP | Admin melakukan aksi di luar tugas (mis. admin produksi mencatat pembayaran) | ABAC atribut `duties` | `security/access.js#DUTY_FOR` |
| E3 | EoP | Aturan bisnis dilewati (mulai produksi sebelum DP, lompat tahap, ubah pesanan yang sudah diproduksi, hapus transaksi yang sudah tutup buku) | Kebijakan ABAC atribut resource | `security/access.js#POLICIES` |
| E4 | EoP | Hak akses lama tetap berlaku setelah dicabut | `token_version` naik + semua refresh token dicabut saat tugas diubah/akun dinonaktifkan/ganti sandi | `routes/users.js`, `routes/auth.js` |
| E5 | EoP | CSRF pada endpoint berbasis cookie | `SameSite=Strict` + header wajib `X-Requested-With` + cek `Origin` | `middleware/auth.js#requireCsrfHeader` |
| E6 | EoP | Open redirect setelah login (`?next=//evil.com`) | Hanya path internal yang diizinkan | `frontend/src/pages/public/Login.jsx#safeNext` |

## 1.6 Risk register (setelah mitigasi)

Skala 1–3 (Kemungkinan × Dampak). **Tinggi ≥ 6, Sedang 3–4, Rendah ≤ 2.**

| ID | Risiko | K | D | Skor awal | Mitigasi | Skor sisa | Pemilik risiko | Tindak lanjut |
|----|--------|---|---|-----------|----------|-----------|----------------|---------------|
| R-01 | Pengambilalihan akun pemilik | 2 | 3 | 6 Tinggi | S1–S3, lockout, rotasi token | 2 Rendah | Backend | Tambah MFA (TOTP) untuk pemilik |
| R-02 | Kebocoran data pribadi pelanggan | 2 | 3 | 6 Tinggi | I1–I3 enkripsi + ABAC | 2 Rendah | Backend | Rotasi kunci berkala (`FMK_DATA_KEY_V2`) |
| R-03 | Manipulasi data keuangan | 2 | 3 | 6 Tinggi | E1, E3, T5, audit | 2 Rendah | Pemilik | Review audit bulanan |
| R-04 | Unggah file berbahaya | 2 | 2 | 4 Sedang | T7 | 1 Rendah | Backend | Pindai antivirus (ClamAV) di produksi |
| R-05 | DoS | 2 | 2 | 4 Sedang | D1–D3 | 2 Rendah | DevOps | Pakai CDN/WAF (Cloudflare) |
| R-06 | Kunci rahasia bocor | 1 | 3 | 3 Sedang | I8 | 2 Rendah | DevOps | Simpan di secret manager hosting |
| R-07 | Dependensi rentan | 2 | 2 | 4 Sedang | `npm audit` (0 temuan), override `uuid` | 1 Rendah | Tim | `npm audit` di setiap PR |
| R-08 | Demo IdP dipakai di produksi | 1 | 3 | 3 Sedang | Hanya aktif bila `OIDC_*_ALLOW_HTTP=true` dan bukan produksi | 1 Rendah | DevOps | Pakai Google OIDC di produksi |

## 1.7 Bukti pengujian

Jalankan `cd backend && npm test`. Test yang memvalidasi model ancaman ini (32 test, semua lulus):

- S1 lockout, pesan generik · S2 token palsu & `alg:none` · S3 reuse detection · E5 CSRF
- T1 payload injeksi SQL · T2 mass assignment `role` · T4 GCM tamper · T5 manipulasi audit terdeteksi · T7 web shell `.png` ditolak (415)
- I1 IDOR · I3 masking kontak · E2/E3 kebijakan ABAC · E4 pencabutan token saat tugas diubah
