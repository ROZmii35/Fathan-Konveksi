// Konfigurasi terpusat. Semua rahasia dibaca dari environment (.env), tidak pernah ditulis di kode.
import 'dotenv/config';

const env = process.env;
const isProd = env.NODE_ENV === 'production';
const isTest = env.NODE_ENV === 'test';

function secret(name, { bytes = 32 } = {}) {
  const v = env[name];
  if (!v) {
    throw new Error(`Variabel ${name} belum di-set. Jalankan "npm run setup" untuk membuat backend/.env dengan kunci acak.`);
  }
  const buf = Buffer.from(v, 'base64');
  if (buf.length < bytes) throw new Error(`${name} harus minimal ${bytes} byte (base64).`);
  return buf;
}

export const config = {
  isProd,
  isTest,
  port: Number(env.PORT || 5000),
  // Origin aplikasi yang dilihat browser (frontend). Dipakai untuk redirect OIDC & cek Origin.
  appUrl: (env.APP_URL || 'http://localhost:5173').replace(/\/$/, ''),
  corsOrigins: (env.CORS_ORIGINS || env.APP_URL || 'http://localhost:5173').split(',').map((s) => s.trim()),
  databaseUrl: env.DATABASE_URL || '',
  sqliteFile: env.SQLITE_FILE || (isTest ? ':memory:' : './data/fmk.sqlite'),
  storageDir: env.STORAGE_DIR || './storage',
  trustProxy: env.TRUST_PROXY === 'true',

  jwt: {
    secret: secret('JWT_SECRET'),
    issuer: 'fmk-api',
    audience: 'fmk-web',
    accessTtlSec: Number(env.ACCESS_TOKEN_TTL || 15 * 60),
  },
  refresh: {
    rememberDays: 30,
    sessionHours: 12,
    cookieName: 'fmk_rt',
  },
  crypto: {
    // Kunci data (AES-256-GCM) berversi supaya bisa rotasi kunci: FMK_DATA_KEY_V1, V2, ...
    dataKeys: Object.fromEntries(
      Object.keys(env)
        .filter((k) => /^FMK_DATA_KEY_V\d+$/.test(k))
        .map((k) => [k.replace('FMK_DATA_KEY_', '').toLowerCase(), secret(k)]),
    ),
    activeKeyVersion: (env.FMK_DATA_KEY_ACTIVE || 'v1').toLowerCase(),
    indexKey: secret('FMK_INDEX_KEY'),
    auditKey: secret('FMK_AUDIT_KEY'),
    cookieKey: secret('FMK_COOKIE_KEY'),
  },
  security: {
    maxFailedLogins: 5,
    lockMinutes: 15,
    uploadMaxBytes: 5 * 1024 * 1024,
    maxOpenRequestsPerCustomer: 3,
    financeLockDays: 31, // transaksi keuangan lebih tua dari ini tidak bisa dihapus (tutup buku)
  },
  business: {
    name: 'Fathan Mubina Konveksi',
    whatsapp: env.BUSINESS_WHATSAPP || '6281221166223',
    address: 'Jl. Raya Sapan - Ranca Tunjung RT 003 RW 002, Desa Bojongemas, Kec. Solokanjeruk, Kab. Bandung',
    bank: env.BUSINESS_BANK || '[Nama bank], [nomor rekening] a.n. [nama pemilik rekening]',
  },
};

if (!config.crypto.dataKeys[config.crypto.activeKeyVersion]) {
  throw new Error(`Kunci data aktif FMK_DATA_KEY_${config.crypto.activeKeyVersion.toUpperCase()} tidak ditemukan.`);
}

// Penyedia OIDC dikonfigurasi lewat env: OIDC_PROVIDERS=google,fmksso
// lalu OIDC_<NAMA>_ISSUER, OIDC_<NAMA>_CLIENT_ID, OIDC_<NAMA>_CLIENT_SECRET, OIDC_<NAMA>_LABEL
export const oidcProviders = (env.OIDC_PROVIDERS || '')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean)
  .map((id) => {
    const p = (k) => env[`OIDC_${id.toUpperCase()}_${k}`];
    return {
      id,
      label: p('LABEL') || id,
      issuer: p('ISSUER'),
      clientId: p('CLIENT_ID'),
      clientSecret: p('CLIENT_SECRET'),
      allowInsecure: p('ALLOW_HTTP') === 'true' && !isProd,
    };
  })
  .filter((p) => p.issuer && p.clientId);
