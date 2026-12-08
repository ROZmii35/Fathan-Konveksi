# Panduan Red Team (Penyerang) — Ringkas

Cara menjalankan sendiri 17 pengujian yang buktinya ada di `BUKTI-PENGUJIAN-REDTEAM.txt`.
Semua sudah terbukti **ditahan** oleh aplikasi FMK.

## Persiapan
1. Di laptop target, nyalakan 3 server:
   - `cd backend; npm run dev` (API, port 5000)
   - `cd frontend; npx vite --host` (web, port 5173)
   - `cd backend; npm run dev-idp` (login SSO, port 4000) — hanya untuk serangan SSO
2. Alamat target = `http://localhost:5173` (dari laptop sendiri) atau `http://IP-WIFI:5173` (dari laptop lain, satu WiFi).
3. Akun uji, sandi semua `FmkDemo#2026`: `owner@fmk.id`, `siti@fmk.id` (pesanan), `dewi@fmk.id` (produksi), `nadia.sehati@email.com` (pelanggan), `rina@fmk.id`.

Ada dua cara menjalankan: **(A) otomatis** semua sekaligus, atau **(B) manual** satu per satu untuk direkam di video.

---

## A. Jalankan semua sekaligus (otomatis)
Buktinya identik dengan file `BUKTI-PENGUJIAN-REDTEAM.txt`. Jalankan dari folder proyek:

```powershell
node docs/redteam.mjs
```

> Jika file `docs/redteam.mjs` belum ada, pakai cara manual di bawah (B). Skrip ini opsional.

---

## B. Manual, satu per satu (untuk video)

### Lewat CMD / PowerShell (pakai curl)

**S1 — Akses API tanpa login** → harus `401`
```powershell
curl.exe -sS -o NUL -w "%{http_code}`n" http://localhost:5000/api/orders
```

**S2 — Security headers** → muncul Content-Security-Policy, X-Content-Type-Options, dll; tidak ada X-Powered-By
```powershell
curl.exe -sS -D - -o NUL http://localhost:5000/api/health
```

**S8 — SQL Injection di login** → harus `401` (tidak bisa bypass)
```powershell
curl.exe -sS http://localhost:5000/api/auth/login -H "Content-Type: application/json" -d "{\"identifier\":\"' OR 1=1 --\",\"password\":\"' OR '1'='1\"}"
```

**S16 — Brute force / penguncian akun** → coba 5x sandi salah, ke-6 muncul `423` (akun dikunci)
```powershell
1..5 | ForEach-Object { curl.exe -sS -o NUL -w "coba $_`: %{http_code}`n" http://localhost:5000/api/auth/login -H "Content-Type: application/json" -d "{\"identifier\":\"rina@fmk.id\",\"password\":\"salah$_\"}" }
curl.exe -sS -o NUL -w "pakai sandi benar: %{http_code}`n" http://localhost:5000/api/auth/login -H "Content-Type: application/json" -d "{\"identifier\":\"rina@fmk.id\",\"password\":\"FmkDemo#2026\"}"
```
Setelah demo, buka kunci lewat login pemilik → Pengguna dan hak akses → Ubah (Rina) → Buka kunci login.

### Lewat Browser → Console (F12), login dulu sesuai akun yang disebut

Tempel 3 baris ini dulu (ambil token sesi yang sedang login):
```js
const t = (await (await fetch('/api/auth/refresh',{method:'POST',headers:{'X-Requested-With':'fmk-web'}})).json()).access_token;
const H = {Authorization:'Bearer '+t,'Content-Type':'application/json'};
```

**S3 — Palsukan token jadi owner** (login Nadia) → asli `403`, palsu `401`
```js
const [h,p,s]=t.split('.');const b64=x=>btoa(x).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const isi=JSON.parse(atob(p.replace(/-/g,'+').replace(/_/g,'/')));isi.role='owner';isi.sub='1';
const palsu=`${h}.${b64(JSON.stringify(isi))}.${s}`;
console.log('asli ',(await fetch('/api/finance/dashboard',{headers:{Authorization:'Bearer '+t}})).status);
console.log('palsu',(await fetch('/api/finance/dashboard',{headers:{Authorization:'Bearer '+palsu}})).status);
```

**S4 — IDOR** (login Nadia) → `403` "bukan milik Anda"
```js
console.log((await fetch('/api/orders/27',{headers:H})).status);
```

**S5 — Pelanggan buka fitur pemilik** (login Nadia) → semua `403`
```js
for (const e of ['/api/finance/dashboard','/api/users','/api/audit-logs','/api/customers'])
  console.log(e,(await fetch(e,{headers:H})).status);
```

**S6 — Admin di luar tugas** (login Siti → kode A; login Dewi → kode B) → `403`
```js
const o=(await (await fetch('/api/orders',{headers:H})).json()).find(x=>x.status==='diproses');
// A (Siti): majukan produksi
console.log((await fetch(`/api/orders/${o.id}/advance`,{method:'POST',headers:H,body:JSON.stringify({target:'finishing'})})).status);
// B (Dewi): catat pembayaran
// console.log((await fetch(`/api/orders/${o.id}/payments`,{method:'POST',headers:H,body:JSON.stringify({amount:1000,type:'Cicilan'})})).status);
```

**S9 — Daftar sambil sisipkan role owner** → status `201`, hasil peran `customer`
```js
const r=await fetch('/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({name:'Red',phone:'081288887777',email:'red'+Date.now()+'@x.test',password:'rahasia123',consent:true,role:'owner'})});
console.log(r.status,(await r.json()).user.role);
```

### Pemindaian otomatis (DAST) — OWASP ZAP
Buka OWASP ZAP → **Automated Scan** → URL `http://IP-TARGET:5173` → **Attack** → **Report → Generate Report** (simpan HTML sebagai bukti).

### Bukti enkripsi & audit (ditunjukkan Blue Team di laptop server)
- Buka `backend/data/fmk.sqlite` pakai DB Browser for SQLite: tabel `customers` kolom `phone_enc`/`address_enc` (isi `v1:...`), tabel `users` kolom `password` (isi `scrypt$...`).
- Di web login pemilik → Audit trail → **Verifikasi integritas log** (hijau = utuh).

---

## Menyerang aplikasi tim mitra (saat tukar peran)
Pakai cara yang sama, ganti alamat & endpoint dengan milik mereka (lihat dari tab Network):
akses tanpa login, ganti ID (IDOR), login user biasa panggil endpoint admin, decode token di jwt.io lalu ubah role, salah sandi 10x, isi form dengan `' OR 1=1 --` dan `<img src=x onerror=alert(1)>`, unggah file `.php` berganti nama, dan scan dengan OWASP ZAP.
