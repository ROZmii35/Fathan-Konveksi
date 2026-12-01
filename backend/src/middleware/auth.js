import { verifyAccessToken } from '../security/tokens.js';
import { loadUser } from '../services/users.js';
import { HttpError } from '../lib/http.js';
import { config } from '../config.js';

// Resource server OAuth 2.0: validasi Bearer token pada setiap permintaan API.
// User selalu dimuat ulang dari DB, sehingga akun yang dinonaktifkan / ganti password
// (token_version naik) langsung kehilangan akses walau access token-nya belum kedaluwarsa.
export async function authenticate(req, _res, next) {
  const h = req.get('authorization') || '';
  const m = /^Bearer ([A-Za-z0-9._-]+)$/.exec(h);
  if (!m) return next(new HttpError(401, 'Silakan masuk terlebih dahulu.'));
  let claims;
  try {
    claims = await verifyAccessToken(m[1]);
  } catch {
    return next(new HttpError(401, 'Sesi tidak valid atau kedaluwarsa.'));
  }
  const user = await loadUser(Number(claims.sub));
  if (!user || !user.is_active || user.token_version !== claims.ver) {
    return next(new HttpError(401, 'Sesi sudah tidak berlaku, silakan masuk lagi.'));
  }
  req.user = user;
  req.tokenClaims = claims;
  next();
}

// Perlindungan CSRF untuk endpoint yang memakai cookie (refresh/logout):
// cookie SameSite=Strict + wajib header kustom + Origin harus dari daftar yang diizinkan.
export function requireCsrfHeader(req, _res, next) {
  if (req.get('x-requested-with') !== 'fmk-web') return next(new HttpError(403, 'Permintaan ditolak (CSRF).'));
  const origin = req.get('origin');
  if (origin && !config.corsOrigins.includes(origin) && origin !== `${req.protocol}://${req.get('host')}`) {
    return next(new HttpError(403, 'Origin tidak diizinkan.'));
  }
  next();
}
