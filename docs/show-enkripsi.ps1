# Menampilkan bukti data tersimpan terenkripsi di database (untuk screenshot).
# Jalankan: & .\docs\show-enkripsi.ps1
$backend = Join-Path $PSScriptRoot '..\backend'
$js = @'
import { db } from "./src/db/knex.js";
const c = await db("customers").whereNotNull("phone_enc").first("name","phone_enc","address_enc");
const u = await db("users").whereNotNull("password").first("email","password");
const cyan = (s) => "\x1b[36m" + s + "\x1b[0m";
console.log(cyan("=== BUKTI ENKRIPSI DATA DI DATABASE (SQLite) ==="));
console.log("Pelanggan   : " + c.name);
console.log("phone_enc   : " + c.phone_enc);
console.log("address_enc : " + c.address_enc);
console.log("  -> format  v1:iv:tag:ciphertext  (AES-256-GCM). Nomor & alamat TIDAK terbaca.");
console.log("");
console.log(cyan("=== BUKTI HASHING KATA SANDI ==="));
console.log(u.email + " : " + u.password);
console.log("  -> format  scrypt$N$r$p$salt$hash . Sandi TIDAK bisa dibaca balik.");
await db.destroy();
'@
$tmp = Join-Path $backend '_bukti_enc.mjs'
[IO.File]::WriteAllText($tmp, $js)
Push-Location $backend
node _bukti_enc.mjs
Pop-Location
Remove-Item $tmp -ErrorAction SilentlyContinue
