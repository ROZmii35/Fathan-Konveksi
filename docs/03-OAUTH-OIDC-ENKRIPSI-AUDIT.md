# 3. OAuth 2.0 & OpenID Connect, Enkripsi, dan Audit Trail

## 3.1 OAuth 2.0 di FMK

API FMK berperan sebagai **Resource Server** OAuth 2.0 dan menerbitkan token sendiri setelah pengguna terautentikasi (kata sandi atau OIDC).

| Token | Bentuk | Umur | Disimpan di | Catatan |
|-------|--------|------|-------------|---------|
| Access token | JWT HS256, `typ: at+jwt`, klaim `iss=fmk-api`, `aud=fmk-web`, `sub`, `role`, `scope`, `ver`, `jti` | 15 menit | **Memori** JavaScript | Dikirim `Authorization: Bearer` |
| Refresh token | 256-bit acak (opaque) | 12 jam / 30 hari ("Ingat saya") | Cookie `HttpOnly; SameSite=Strict; Secure; Path=/api/auth` | DB hanya menyimpan SHA-256-nya |

Alur refresh (Refresh Token Rotation + Reuse Detection, sesuai *OAuth 2.0 Security BCP*):

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as FMK API
  participant D as DB refresh_tokens
  B->>A: POST /api/auth/refresh (cookie RT1, X-Requested-With)
  A->>D: cari hash(RT1)
  alt RT1 aktif
    A->>D: cabut RT1, simpan hash(RT2) di family yang sama
    A-->>B: access token baru + cookie RT2
  else RT1 sudah dicabut (dipakai ulang)
    A->>D: cabut SELURUH family
    A-->>B: 401 + audit TOKEN_REUSE_DETECTED
  end
```

## 3.2 OpenID Connect (Login dengan Google / FMK SSO)

Alur **Authorization Code + PKCE** (`backend/src/security/oidc.js`, library `openid-client` tersertifikasi OpenID):

```mermaid
sequenceDiagram
  participant U as Pengguna (browser)
  participant A as FMK API (Relying Party)
  participant I as IdP (Google / FMK SSO)
  U->>A: GET /api/auth/oidc/fmksso/start
  A->>A: buat code_verifier, code_challenge (S256), state, nonce<br/>simpan terenkripsi di cookie fmk_oidc (10 menit)
  A-->>U: 302 ke IdP /auth?response_type=code&scope=openid email profile&code_challenge&state&nonce
  U->>I: login + persetujuan scope
  I-->>U: 302 ke /api/auth/oidc/fmksso/callback?code&state
  U->>A: callback
  A->>A: cocokkan state
  A->>I: POST /token (code + code_verifier + client_secret)
  I-->>A: id_token + access_token
  A->>A: validasi ID Token: tanda tangan (JWKS), iss, aud, exp, nonce
  A->>I: GET /userinfo (bila email tidak ada di ID Token; sub harus sama)
  A->>A: cari user by (issuer, sub) → tautkan via email terverifikasi → atau buat akun pelanggan baru
  A-->>U: set cookie refresh + 302 ke /auth/callback → frontend menukar jadi access token
```

**Konfigurasi** (`backend/.env`):

```
OIDC_PROVIDERS=fmksso,google
OIDC_FMKSSO_ISSUER=http://localhost:4000      # IdP demo lokal: npm run dev-idp
OIDC_GOOGLE_ISSUER=https://accounts.google.com
OIDC_GOOGLE_CLIENT_ID=...apps.googleusercontent.com
OIDC_GOOGLE_CLIENT_SECRET=...
```

Untuk Google: buat OAuth Client di Google Cloud Console → *Authorized redirect URI* = `http://localhost:5173/api/auth/oidc/google/callback` (atau domain produksi).

**FMK SSO (demo)** (`backend/dev-idp/server.js`) adalah IdP OIDC lokal (library `oidc-provider`) agar alur OIDC bisa didemokan tanpa akun Google. Halaman loginnya menerima email apa pun, jadi **hanya untuk pengembangan**; mode HTTP-nya otomatis ditolak saat `NODE_ENV=production`.

## 3.3 Enkripsi

| Lapisan | Mekanisme | Lokasi |
|---------|-----------|--------|
| In transit | HTTPS di hosting + HSTS 1 tahun (produksi), `upgrade-insecure-requests` | `app.js` (helmet) |
| Kata sandi | **scrypt** (N=2^15, r=8, p=1, salt acak 16 byte), dibandingkan `timingSafeEqual` | `security/crypto.js` |
| Data pribadi (WA, alamat) | **AES-256-GCM**, IV acak 12 byte per nilai, format `v1:iv:tag:ciphertext` (versi kunci → rotasi) | kolom `phone_enc`, `address_enc` |
| Pencarian data terenkripsi | **Blind index** HMAC-SHA256 (kunci terpisah) untuk login via nomor WA | kolom `phone_hash` |
| File bukti transfer & lampiran | AES-256-GCM sebelum ditulis ke disk, nama acak | `lib/uploads.js` |
| Cookie transaksi OIDC | AES-256-GCM + AAD `oidc-tx` | `security/oidc.js` |
| Refresh token | Hanya SHA-256 disimpan | `security/tokens.js` |
| Kunci | 5 kunci 256-bit terpisah (JWT, data, index, audit, cookie) dibuat `crypto.randomBytes` oleh `npm run setup`; tidak pernah di Git | `scripts/setup-env.js` |

**Rotasi kunci data:** tambahkan `FMK_DATA_KEY_V2=...` dan `FMK_DATA_KEY_ACTIVE=v2`. Data lama (`v1:...`) tetap terbaca, data baru memakai v2.

## 3.4 Audit Trail

Tabel `audit_logs` (ERD) diperluas: `actor, action, description, entity, entity_id, outcome (success/denied/failure), ip, user_agent, created_at, prev_hash, hash`.

- **Yang dicatat:** REGISTER, LOGIN_SUCCESS/FAILED/LOCKED, ACCOUNT_LOCKED, LOGOUT, TOKEN_REUSE_DETECTED, OIDC_LINKED/LOGIN_FAILED, PASSWORD_CHANGED, ACCESS_DENIED, ORDER_CREATE/REQUEST/QUOTE/ACCEPT/STAGE/NOTE/CANCEL, PAYMENT_RECORD/PROOF_UPLOAD/VERIFY/REJECT, FILE_DOWNLOAD, STOCK_IN/OUT, MATERIAL_*, CUSTOMER_*, PII_VIEW, PRODUCT_*, EXPENSE_*/INCOME_*, REPORT_EXPORT, STAFF_CREATE, USER_UPDATE, AUDIT_VERIFY.
- **Tamper-evident:** `hash = HMAC-SHA256(FMK_AUDIT_KEY, prev_hash | isi_entri)`. Mengubah atau menghapus satu baris memutus rantai. Pemilik menekan **Verifikasi integritas log** di menu *Audit trail* → `GET /api/audit-logs/verify`.
- Kata sandi/token **tidak pernah** dicatat.

### Demo step-by-step
1. Pemilik → *Audit trail* → *Verifikasi integritas log* → "Rantai hash utuh".
2. Ubah satu baris langsung di DB (mis. lewat DB Browser for SQLite: `UPDATE audit_logs SET description='x' WHERE id=5`).
3. Klik verifikasi lagi → "PERINGATAN: rantai hash rusak di entri #5".
