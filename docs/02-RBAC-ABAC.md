# 2. RBAC dan ABAC — Kontrol Akses FMK

Kontrol akses FMK berlapis dua dan **deny by default**. Semua keputusan dibuat di **server** (`backend/src/security/access.js`); menu di frontend hanya menyesuaikan tampilan.

```mermaid
flowchart LR
  R[Request + Bearer token] --> A{Token valid?<br/>user aktif?<br/>token_version cocok?}
  A -- tidak --> X401[401]
  A -- ya --> B{RBAC: peran punya izin?}
  B -- tidak --> X403[403 + audit ACCESS_DENIED]
  B -- ya --> C{ABAC: atribut subjek,<br/>resource, lingkungan lolos?}
  C -- tidak --> X403
  C -- ya --> OK[Diproses + audit aksi]
```

## 2.1 RBAC (Role-Based Access Control)

Tabel `roles` (ERD) berisi 3 peran. Izin per peran (`ROLE_PERMISSIONS`):

| Izin | owner | admin | customer |
|------|:-----:|:-----:|:--------:|
| Semua (`*`) termasuk `finance:*`, `users:manage`, `audit:read` | ✔ | – | – |
| `orders:read`, `orders:write`, `production:write` | ✔ | ✔ (disaring tugas) | – |
| `payments:read`, `payments:write` | ✔ | ✔ (disaring tugas) | – |
| `stock:read`, `stock:write` | ✔ | ✔ (disaring tugas) | – |
| `customers:read`, `customers:write`, `products:write` | ✔ | ✔ (disaring tugas) | – |
| `orders:own`, `requests:create`, `payments:upload`, `profile:own` | – | – | ✔ |

Penerapan di route, contoh:

```js
router.use('/finance', requireRole('owner'));                 // routes/finance.js
router.post('/materials/movements', requirePerm('stock:write'), ...); // routes/stock.js
```

## 2.2 ABAC (Attribute-Based Access Control)

ABAC memutuskan berdasarkan **atribut**:

| Jenis atribut | Contoh di FMK |
|---------------|---------------|
| Subjek | `role`, `duties` admin (pesanan/pembayaran/produksi/stok/pelanggan), `customer_id`, `is_active` |
| Resource | `order.customer_id`, `order.status`, umur transaksi (`created_at`), sisa tagihan, sumber pemasukan |
| Lingkungan/konteks | jumlah pengajuan terbuka pelanggan, total yang sudah dibayar, tahap tujuan |

### a) Atribut subjek: tugas admin (`DUTY_FOR`)

| Izin | Admin harus punya salah satu tugas |
|------|------------------------------------|
| `orders:read` | pesanan, produksi, pembayaran |
| `orders:write`, `products:write` | pesanan |
| `production:write` | produksi |
| `payments:write` | pembayaran |
| `stock:read/write` | stok, produksi |
| `customers:read` | pelanggan, pesanan, pembayaran |
| `customers:write` | pelanggan, pesanan |

Contoh dari data demo: **Siti** (pesanan+pembayaran+pelanggan) tidak bisa membuka Stok dan tidak bisa memindah tahap jahitan; **Dewi** (produksi+stok) tidak bisa mencatat pembayaran.

### b) Kebijakan per objek (`POLICIES`)

| Aksi | Aturan |
|------|--------|
| `order:view` | staf dengan `orders:read` **atau** pelanggan pemilik pesanan (`order.customer_id == user.customer_id`) → mencegah IDOR |
| `order:edit` | butuh `orders:write` **dan** status masih `pengajuan/penawaran/menunggu_dp/pesanan_masuk` |
| `order:advance` | butuh `production:write`; hanya maju **satu** tahap; masuk antrean/produksi hanya jika **DP sudah tercatat** |
| `order:accept-quote` | hanya pelanggan pemilik, status `penawaran` |
| `order:cancel` | pemilik: kapan saja sebelum selesai; admin pesanan: hanya jika belum ada pembayaran; pelanggan: hanya saat pengajuan/penawaran |
| `payment:record` | butuh `payments:write`, pesanan tidak dibatalkan |
| `payment:upload` | pelanggan pemilik pesanan dan sisa tagihan > 0 |
| `payment:proof` | staf `payments:read` atau pelanggan pemilik |
| `request:create` | pelanggan, pengajuan terbuka < 3 (anti spam) |
| `customer:contact` | nomor & alamat lengkap hanya untuk `customers:write` (pemilik / tugas Pelanggan atau Pesanan); lainnya disamarkan |
| `finance:delete` | pemilik, transaksi ≤ 31 hari (tutup buku), bukan pemasukan otomatis pesanan |
| `user:manage` | pemilik, bukan akun sendiri, bukan pemilik lain |

### c) Pencabutan hak seketika

Saat pemilik mengubah tugas admin, menonaktifkan akun, atau pengguna mengganti sandi: `users.token_version` naik dan semua refresh token dicabut. Middleware `authenticate` menolak access token dengan `ver` lama → **akses langsung hilang**, tidak menunggu token kedaluwarsa.

## 2.3 Step-by-step per aktor (untuk demo video)

1. **Pemilik** masuk `owner@fmk.id` → buka *Pengguna dan hak akses* → lihat matriks → *Tambah akun staf* dengan tugas **Pembayaran** saja.
2. Masuk sebagai staf baru → menu hanya *Papan produksi*, *Pelanggan*, *Katalog*. Tidak ada tombol "Pindah ke Diproses" (butuh Produksi). Kontak pelanggan tampil `0812-****-7781`.
3. Coba paksa lewat API: `POST /api/orders/<id>/advance` → **403** "Butuh tugas Produksi". Lihat entri `ACCESS_DENIED` di *Audit trail*.
4. Pemilik ubah tugas staf menjadi **Produksi** → staf otomatis keluar (token dicabut) → masuk lagi → tombol tahap muncul.
5. Masuk sebagai **Nadia** (pelanggan) → hanya melihat pesanannya. Ganti ID di request `GET /api/orders/3` → **403** "Pesanan ini bukan milik Anda".
6. Admin pembayaran mencoba memindah pesanan "Menunggu DP" ke produksi → **403** "Pesanan masuk antrean setelah DP diterima".

Bukti otomatis: `backend/tests/security.test.js` → blok `describe('RBAC')` dan `describe('ABAC')`.
