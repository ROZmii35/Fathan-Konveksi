// Membuat backend/.env berisi kunci acak (kriptografis). Tidak menimpa .env yang sudah ada.
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync, readFileSync } from 'node:fs';

const file = new URL('../.env', import.meta.url);
const key = () => randomBytes(32).toString('base64');

if (existsSync(file) && !process.argv.includes('--force')) {
  const cur = readFileSync(file, 'utf8');
  if (cur.includes('FMK_DATA_KEY_V1')) {
    console.log('backend/.env sudah ada. Tambahkan --force untuk membuat ulang (data terenkripsi lama tidak akan terbaca!).');
    process.exit(0);
  }
}

const content = `# Dibuat otomatis oleh "npm run setup". JANGAN di-commit (sudah ada di .gitignore).
NODE_ENV=development
PORT=5000
APP_URL=http://localhost:5173

# Database. Kosong = SQLite lokal (./data/fmk.sqlite).
# Supabase/PostgreSQL: Project Settings > Database > Connection string (URI)
# DATABASE_URL=postgresql://postgres.xxxx:PASSWORD@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres

# Kunci rahasia (base64, 32 byte). Simpan cadangannya di tempat aman.
JWT_SECRET=${key()}
FMK_DATA_KEY_V1=${key()}
FMK_DATA_KEY_ACTIVE=v1
FMK_INDEX_KEY=${key()}
FMK_AUDIT_KEY=${key()}
FMK_COOKIE_KEY=${key()}

# Login OpenID Connect (opsional). Contoh dev-IdP lokal ("npm run dev-idp") dan Google.
OIDC_PROVIDERS=fmksso
OIDC_FMKSSO_LABEL=FMK SSO (demo)
OIDC_FMKSSO_ISSUER=http://localhost:4000
OIDC_FMKSSO_CLIENT_ID=fmk-web
OIDC_FMKSSO_CLIENT_SECRET=${randomBytes(24).toString('base64url')}
OIDC_FMKSSO_ALLOW_HTTP=true
# OIDC_GOOGLE_LABEL=Google
# OIDC_GOOGLE_ISSUER=https://accounts.google.com
# OIDC_GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com
# OIDC_GOOGLE_CLIENT_SECRET=xxxx

BUSINESS_WHATSAPP=6281221166223
`;
writeFileSync(file, content, { mode: 0o600 });
console.log('backend/.env dibuat dengan kunci acak.');
