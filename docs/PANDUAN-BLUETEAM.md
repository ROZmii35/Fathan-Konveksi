# Panduan Blue Team (Pembela) — Ringkas

Tugas Blue Team: **tunjukkan** 4 elemen keamanan sudah ada, **awasi** saat Red Team menyerang,
lalu **tindak lanjuti** temuan. Semua poin UTS tercakup di bawah ini.

---

## Langkah 1 — Sebelum diserang (siapkan bukti awal)
Jalankan di folder proyek dan **rekam layarnya** (ini nilai Sub-CPMK-5):

```powershell
cd backend
npm run seed -- --reset      # data demo bersih (jalankan sebelum server dinyalakan)
npm test                     # unit test keamanan  -> 32 pass, 0 fail
npm audit                    # SCA (cek library)   -> 0 vulnerabilities
```
```powershell
cd frontend
npm audit                    # 0 vulnerabilities
```
Opsional (SAST): `pip install semgrep` lalu `semgrep --config p/javascript --config p/nodejs backend/src`.

Lalu login `owner@fmk.id` → menu **Audit trail** → **Verifikasi integritas log** → hijau "Rantai hash utuh".

---

## Langkah 2 — Tunjukkan 4 elemen keamanan (inti penilaian)

| Elemen UTS | Yang ditampilkan | Yang diucapkan (singkat) |
|---|---|---|
| **1. STRIDE** | Buka `docs/01-THREAT-MODEL-STRIDE.md` (tabel ancaman + risk register) | "Kami memetakan ancaman dengan STRIDE: Spoofing, Tampering, Repudiation, Information disclosure, DoS, Elevation. Tiap ancaman punya mitigasi di kode." |
| **2. RBAC + ABAC** | Login pemilik → **Pengguna dan hak akses** (tabel peran + tugas admin). Lalu login `siti@fmk.id`: menu Keuangan/Stok tidak ada | "Akses diatur per peran (RBAC) dan per tugas admin + kepemilikan data (ABAC)." |
| **3. OAuth 2.0 + OIDC** | Klik **Masuk dengan FMK SSO** → di tab Network terlihat `code_challenge`, `state`, `nonce`. Buka token di jwt.io (berlaku 15 menit) | "Login pakai access token 15 menit + refresh token di cookie HttpOnly; SSO pakai OpenID Connect dengan PKCE, state, nonce." |
| **4. Encryption + Audit Trail** | DB Browser → tabel `customers` (`phone_enc` = `v1:...`), `users` (`password` = `scrypt$...`). Lalu menu Audit trail → Verifikasi integritas log | "Data pribadi dienkripsi AES-256-GCM, sandi di-hash scrypt. Audit log dikunci hash berantai sehingga tidak bisa diubah diam-diam." |

---

## Langkah 3 — Saat Red Team menyerang (awasi Audit trail)
Login `owner@fmk.id` → **Audit trail** → filter **Hasil: Ditolak** → klik Cari tiap selesai 1 serangan.
Cocokkan dengan tabel ini (nomor serangan = file bukti Red Team):

| Serangan Red | Muncul di Audit trail | Status |
|---|---|---|
| S1 Tanpa login → 401 | (tidak masuk sistem) | PASS |
| S3 Token palsu → 401 | ACCESS_DENIED (percobaan asli 403) | PASS |
| S4 IDOR → 403 | ACCESS_DENIED "bukan milik Anda" | PASS |
| S5 Pelanggan ke fitur pemilik → 403 | beberapa ACCESS_DENIED | PASS |
| S6 Admin di luar tugas → 403 | ACCESS_DENIED "Butuh tugas ..." | PASS |
| S16 Brute force → 423 | LOGIN_FAILED lalu ACCOUNT_LOCKED | PASS |
| S8 SQL injection → 401 | LOGIN_FAILED | PASS |

---

## Langkah 4 — Respons insiden (tunjukkan minimal 1)
| Situasi | Tindakan | Menu |
|---|---|---|
| Akun staf dibobol | Nonaktifkan → sesinya langsung dicabut | Pengguna dan hak akses → Ubah → Nonaktifkan |
| Hak staf terlalu luas | Kurangi tugas → token lama langsung mati | Ubah → Simpan tugas |
| Akun terkunci brute force | Buka kunci | Ubah → Buka kunci login |
| Curiga log diubah | Verifikasi integritas log | Audit trail → Verifikasi integritas log |

---

## Langkah 5 — Tindak lanjut temuan
1. Terima laporan temuan dari Red Team.
2. Masukkan ke **risk register** (`docs/01-THREAT-MODEL-STRIDE.md` bagian 1.6): nilai kemungkinan × dampak.
3. Putuskan: perbaiki / terima risiko / mitigasi sementara. Lalu minta Red Team uji ulang.

---

## Tabel hasil akhir (untuk slide penutup)
| Pengujian | Hasil |
|---|---|
| Security headers (API & produksi) | PASS (HSTS menunggu HTTPS saat deploy) |
| Akses API tanpa login | PASS (401) |
| Login sandi salah / brute force | PASS (401 → akun dikunci 423) |
| Token dipalsukan | PASS (401) |
| RBAC (pelanggan/admin) | PASS (403) |
| ABAC (IDOR + tugas admin + aturan bisnis) | PASS (403) |
| SQL injection & mass assignment | PASS |
| Encryption data & sandi | PASS (ciphertext & scrypt) |
| Audit trail + integritas hash | PASS (utuh) |
| Unit test / SCA | 32 pass / 0 vulnerabilities |

> Catatan jujur untuk tindak lanjut: header keamanan lengkap saat API/produksi (port 5000); di mode dev (port 5173) halaman HTML belum berheader. MFA untuk pemilik bisa ditambah. Keduanya dicatat di risk register.
