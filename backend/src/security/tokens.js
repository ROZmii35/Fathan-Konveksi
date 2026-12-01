// OAUTH 2.0 - model token
// - Access token : JWT HS256 berumur pendek (15 menit), dikirim sebagai "Authorization: Bearer".
//                  Klaim: iss, aud, sub, role, scope, ver (versi token user), jti, iat, exp.
//                  Disimpan di MEMORI frontend (bukan localStorage) -> tidak bisa dicuri XSS dari storage.
// - Refresh token: string acak 256-bit, hanya HASH-nya yang disimpan di DB, dikirim via cookie
//                  HttpOnly + SameSite=Strict + Secure(prod), path /api/auth.
//                  Rotasi setiap dipakai; pemakaian ulang token lama = indikasi pencurian ->
//                  seluruh "keluarga" sesi dicabut (refresh token reuse detection, OAuth 2.0 BCP).
import { SignJWT, jwtVerify } from 'jose';
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';
import { db, now } from '../db/knex.js';
import { randomToken, sha256 } from './crypto.js';
import { permissionsOf } from './access.js';
import { audit } from './audit.js';
import { HttpError } from '../lib/http.js';

export async function signAccessToken(user) {
  return new SignJWT({ role: user.role, ver: user.token_version, scope: permissionsOf(user).join(' ') })
    .setProtectedHeader({ alg: 'HS256', typ: 'at+jwt' })
    .setIssuer(config.jwt.issuer)
    .setAudience(config.jwt.audience)
    .setSubject(String(user.id))
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime(`${config.jwt.accessTtlSec}s`)
    .sign(config.jwt.secret);
}

export async function verifyAccessToken(token) {
  const { payload } = await jwtVerify(token, config.jwt.secret, {
    issuer: config.jwt.issuer,
    audience: config.jwt.audience,
    algorithms: ['HS256'],
    typ: 'at+jwt',
  });
  return payload;
}

const cookieOpts = (remember) => ({
  httpOnly: true,
  secure: config.isProd,
  sameSite: 'strict',
  path: '/api/auth',
  ...(remember ? { maxAge: config.refresh.rememberDays * 86400000 } : {}),
});

export async function issueSession(req, res, user, { remember = false, familyId = null } = {}) {
  const raw = randomToken(32);
  const ttl = remember ? config.refresh.rememberDays * 86400000 : config.refresh.sessionHours * 3600000;
  await db('refresh_tokens').insert({
    user_id: user.id,
    token_hash: sha256(raw),
    family_id: familyId || randomToken(16),
    remember,
    expires_at: new Date(Date.now() + ttl).toISOString(),
    ip: req.ip,
    user_agent: req.get('user-agent')?.slice(0, 255) || null,
    created_at: now(),
  });
  res.cookie(config.refresh.cookieName, raw, cookieOpts(remember));
  return { access_token: await signAccessToken(user), token_type: 'Bearer', expires_in: config.jwt.accessTtlSec };
}

export async function rotateSession(req, res, loadUser) {
  const raw = req.cookies?.[config.refresh.cookieName];
  if (!raw) throw new HttpError(401, 'Sesi tidak ditemukan, silakan masuk.');
  const row = await db('refresh_tokens').where({ token_hash: sha256(raw) }).first();
  if (!row) {
    clearSession(res);
    throw new HttpError(401, 'Sesi tidak valid, silakan masuk lagi.');
  }
  if (row.revoked_at && row.replaced_by === 'rotated' && Date.now() - new Date(row.revoked_at).getTime() < 10000) {
    // Dua tab merefresh bersamaan: beri masa tenggang singkat, jangan anggap pencurian.
    throw new HttpError(409, 'Sesi baru saja diperbarui di tab lain.');
  }
  if (row.revoked_at) {
    // Token lama dipakai lagi -> kemungkinan dicuri. Cabut seluruh keluarga sesi.
    await db('refresh_tokens').where({ family_id: row.family_id }).whereNull('revoked_at').update({ revoked_at: now() });
    audit(req, 'TOKEN_REUSE_DETECTED', { description: `Refresh token lama dipakai ulang; keluarga sesi ${row.family_id} dicabut`, entity: 'user', entityId: row.user_id, outcome: 'denied', user: { id: row.user_id, name: `user#${row.user_id}`, role: '?' } });
    clearSession(res);
    throw new HttpError(401, 'Sesi dicabut demi keamanan, silakan masuk lagi.');
  }
  if (new Date(row.expires_at) < new Date()) {
    clearSession(res);
    throw new HttpError(401, 'Sesi berakhir, silakan masuk lagi.');
  }
  const user = await loadUser(row.user_id);
  if (!user || !user.is_active) {
    clearSession(res);
    throw new HttpError(401, 'Akun tidak aktif.');
  }
  // Cabut token lama lebih dulu (atomik: hanya satu permintaan yang berhasil merotasi token yang sama).
  const updated = await db('refresh_tokens').where({ id: row.id }).whereNull('revoked_at').update({ revoked_at: now(), replaced_by: 'rotated' });
  if (!updated) throw new HttpError(401, 'Sesi sedang diperbarui, coba lagi.');
  const tokens = await issueSession(req, res, user, { remember: Boolean(row.remember), familyId: row.family_id });
  return { user, tokens };
}

export async function revokeSession(req, res) {
  const raw = req.cookies?.[config.refresh.cookieName];
  if (raw) {
    const row = await db('refresh_tokens').where({ token_hash: sha256(raw) }).first();
    if (row) await db('refresh_tokens').where({ family_id: row.family_id }).whereNull('revoked_at').update({ revoked_at: now() });
  }
  clearSession(res);
}

export async function revokeAllForUser(userId) {
  await db('refresh_tokens').where({ user_id: userId }).whereNull('revoked_at').update({ revoked_at: now() });
}

export function clearSession(res) {
  res.clearCookie(config.refresh.cookieName, { path: '/api/auth', sameSite: 'strict', secure: config.isProd, httpOnly: true });
}
