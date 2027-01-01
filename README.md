# FMK — Fathan Mubina Konveksi

Website e-commerce + pembukuan keuangan untuk UMKM konveksi hijab **Fathan Mubina Konveksi** (Bojongemas, Solokanjeruk, Kab. Bandung). Proyek Pengabdian kepada Masyarakat, Informatika Itenas 2026.

- **Frontend:** React 18 + Vite + React Router (desain mengikuti mockup "Desain Web FMK")
- **Backend:** Node.js 22 + Express 5 + Knex (SQLite untuk lokal, PostgreSQL/Supabase untuk produksi)
- **Keamanan:** STRIDE, RBAC + ABAC, OAuth 2.0 + OpenID Connect, enkripsi AES-256-GCM/scrypt, audit trail hash-chain → lihat [`docs/`](docs)

## Fitur (sesuai proposal Tabel 1)

| Modul | Pengguna | Fitur |
|-------|----------|-------|
| Katalog & pemesanan | Pelanggan | Beranda + kartu warna, katalog produk, daftar/masuk (sandi atau SSO), ajukan pesanan + lampiran desain, setujui penawaran, pantau tahap jahitan, kirim bukti transfer, tagihan, unduh nota PDF |
| Pengelolaan toko | Admin / Pemilik | Papan produksi (kanban 5 tahap), catat pesanan, penawaran, verifikasi pembayaran, stok bahan + mutasi + pemakaian per pesanan, data pelanggan + catatan interaksi, katalog produk |
| Pembukuan | Pemilik | Pemasukan otomatis saat pesanan **selesai**, pemasukan manual (WA/IG/langsung), pengeluaran per kategori, buku kas dengan saldo berjalan |
| Laporan | Pemilik | Ringkasan usaha + grafik arus kas 6 bulan, laba rugi bulanan, rekap harian, ekspor **PDF & Excel** |
| Pembukuan lengkap (sesuai Excel mitra) | Pemilik | Dashboard keuangan, Laba Rugi (bulanan, YTD, 12 bulan, per pesanan), Neraca, Arus Kas, Buku Besar, Jurnal Umum, Piutang, Hutang, Persediaan (FIFO), Gaji, Slip Gaji, Aset & Depresiasi, Pendapatan, Data Klien, Invoice, Setup |
| Keamanan | Pemilik | Pengguna & hak akses (tugas admin = ABAC), audit trail + verifikasi integritas |

## Menjalankan di lokal

Prasyarat: Node.js ≥ 20.

```powershell
cd backend
npm install
npm run setup        # membuat backend/.env berisi kunci acak
npm run seed         # membuat database SQLite + data demo
npm run dev          # API di http://localhost:5000
```

Terminal kedua:

```powershell
cd frontend
npm install
npm run dev          # web di http://localhost:5173
```

Opsional (demo login OpenID Connect): terminal ketiga `cd backend && npm run dev-idp` → tombol **Masuk dengan FMK SSO (demo)** di halaman masuk.

### Akun demo (sandi `FmkDemo#2026`)

| Akun | Peran | Tugas (ABAC) |
|------|-------|--------------|
| `owner@fmk.id` | Pemilik | Semua |
| `siti@fmk.id` | Admin | Pesanan, pembayaran, pelanggan |
| `dewi@fmk.id` | Admin | Produksi, stok |
| `rina@fmk.id` | Admin | Produksi |
| `ahmad@fmk.id` | Admin (nonaktif) | Pesanan |
| `nadia.sehati@email.com` | Pelanggan | Komunitas Muslimah Sehati |
| `rahmat.alikhlas@email.com`, `lina.amanah@email.com`, `hana.alfikri@email.com`, `fitri.pelangi@email.com` | Pelanggan | – |

Reset data: `npm run seed -- --reset` (menghapus semua data).

## Pengujian

```powershell
cd backend
npm test             # 40 test: pembukuan, auth, RBAC, ABAC/IDOR, enkripsi, audit, header, alur bisnis
npm audit            # SCA
```

## Produksi (Supabase + hosting)

1. Di Supabase: *Project Settings → Database → Connection string (URI)* → isi `DATABASE_URL` di `backend/.env` hosting. Tabel dibuat otomatis oleh migrasi saat server start.
2. `NODE_ENV=production`, `APP_URL=https://domain-anda`, `TRUST_PROXY=true` bila di belakang proxy.
3. `cd frontend && npm run build` → backend otomatis menyajikan `frontend/dist` (satu origin, cookie aman).
4. Ganti FMK SSO demo dengan Google OIDC (lihat `docs/03-...md`).

> Catatan: mode PostgreSQL disiapkan lewat Knex tetapi belum diuji terhadap Supabase sungguhan; jalankan `npm run migrate` dan `npm test` terhadap database staging terlebih dahulu.

## Pembukuan owner

Semua halaman ada di `frontend/src/pages/books/`, API di `/api/finance/books/*` (khusus peran owner).

- **Satu sumber angka:** `backend/src/services/ledger.js` menyusun jurnal dari data yang sudah ada (pembayaran, pesanan selesai, buku kas, pembelian, gaji, aset) setiap kali laporan dibuka. Yang disimpan sebagai jurnal hanya jurnal manual. Laporan disusun di `services/books.js`.
- **Pesanan:** uang masuk sebelum pesanan selesai dicatat sebagai *Pendapatan Diterima Di Muka*. Saat status menjadi Selesai, nilainya diakui sebagai pendapatan dan sisa tagihannya menjadi piutang.
- **Persediaan:** pembelian yang dicatat di halaman Persediaan jangan dicatat lagi sebagai pengeluaran bahan baku di Buku kas.
- **Database lama:** tabel baru dibuat otomatis saat server dijalankan atau lewat `npm run migrate`; data lama tidak dihapus.

## Struktur

```
backend/
  src/security/   crypto.js (scrypt, AES-GCM, blind index) · tokens.js (OAuth2 token) · oidc.js · access.js (RBAC+ABAC) · audit.js
  src/routes/     auth, catalog, orders, stock, customers, finance, users
  src/services/   orders, finance (buku kas), ledger (jurnal), books (laporan), books-xlsx, reports (PDF/Excel)
  src/db/         knex.js, migrations/ (skema sesuai ERD)
  dev-idp/        IdP OpenID Connect demo
  tests/          security.test.js, flow.test.js
frontend/src/     pages/{public,owner,staff,customer}, layouts, api.js (token di memori)
docs/             01 STRIDE · 02 RBAC/ABAC · 03 OAuth/OIDC/Enkripsi/Audit · 04 Pentest
```
