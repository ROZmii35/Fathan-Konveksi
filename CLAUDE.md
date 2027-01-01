# Panduan untuk Claude Code

Web FMK (UMKM konveksi). React + Vite di `frontend/`, Express + Knex di `backend/`. Baca `README.md` untuk cara menjalankan.

- Teks antarmuka dan pesan error berbahasa Indonesia. Pakai warna dan komponen yang ada (`frontend/src/styles.css`, `ui.jsx`, `pages/books/shared.jsx`).
- Halaman owner mengikuti sheet Excel mitra. Angka laporan hanya boleh berasal dari `backend/src/services/ledger.js`; jangan menghitung ulang di frontend.
- Jenis transaksi baru ditambahkan lewat `post(...)` di `loadLedger()`, total debet harus sama dengan total kredit.
- Perubahan database selalu lewat file migrasi baru, jangan mengubah migrasi lama. Harus jalan di SQLite dan PostgreSQL.
- Endpoint baru wajib: validasi zod, cek peran, dan `audit(...)` untuk setiap perubahan data.
- Jalankan `npm test` di `backend/` dan `npm run build` di `frontend/` sebelum selesai.
- Git: jangan push ke `main`; pakai branch `fitur/...`. Jangan commit `.env`, `data/`, `storage/`, `node_modules/`.
