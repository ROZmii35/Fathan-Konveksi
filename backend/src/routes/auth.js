import { Router } from 'express';
import { z } from 'zod';
import { db, now } from '../db/knex.js';
import { config } from '../config.js';
import { parse, reqText, text, HttpError } from '../lib/http.js';
import { hashPassword, verifyPassword, encrypt, phoneIndex, normalizePhone } from '../security/crypto.js';
import { issueSession, rotateSession, revokeSession, revokeAllForUser } from '../security/tokens.js';
import { audit } from '../security/audit.js';
import { listProviders, startLogin, finishLogin } from '../security/oidc.js';
import { authenticate, requireCsrfHeader } from '../middleware/auth.js';
import { loadUser, publicUser, roleId } from '../services/users.js';
import { loginLimiter, registerLimiter } from '../middleware/limits.js';

const router = Router();

const COMMON = ['12345678', 'password', 'password1', 'qwerty123', '11111111', 'fmk12345', 'admin123', 'bismillah'];
export const passwordSchema = z.string().min(8, 'Kata sandi minimal 8 karakter.').max(128)
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), 'Kata sandi harus berisi huruf dan angka.')
  .refine((p) => !COMMON.includes(p.toLowerCase()), 'Kata sandi terlalu umum.');

const phoneSchema = z.string().trim().transform(normalizePhone)
  .refine((p) => /^08\d{8,12}$/.test(p), 'Nomor WhatsApp tidak valid (contoh 0812xxxxxxxx).');

const RegisterIn = z.object({
  name: reqText(150, 'Nama lengkap wajib diisi.'),
  org: text(150).optional().default(''),
  phone: phoneSchema,
  email: z.email('Email tidak valid.').max(150).transform((e) => e.toLowerCase()),
  password: passwordSchema,
  consent: z.literal(true, { error: 'Centang persetujuan penggunaan data.' }),
});

router.post('/register', registerLimiter, async (req, res) => {
  const b = parse(RegisterIn, req.body);
  if (b.password.toLowerCase().includes(b.email.split('@')[0])) throw new HttpError(422, 'Kata sandi tidak boleh mengandung email.');
  const pIdx = phoneIndex(b.phone);
  const exists = await db('users').where({ email: b.email }).orWhere({ phone_hash: pIdx }).first('id');
  if (exists) throw new HttpError(409, 'Email atau nomor WhatsApp sudah terdaftar. Silakan masuk.');

  const customerRole = await roleId('customer'); // ambil di luar transaksi (SQLite: 1 koneksi)
  const userId = await db.transaction(async (trx) => {
    // Pelanggan yang sebelumnya dicatat admin (belum punya akun) ditautkan lewat nomor WA.
    let cust = await trx('customers').where({ phone_hash: pIdx }).first('id');
    const linked = cust ? await trx('users').where({ customer_id: cust.id }).first('id') : null;
    if (!cust || linked) {
      [cust] = await trx('customers').insert({
        name: b.org || b.name, contact_name: b.name, phone_enc: encrypt(b.phone), phone_hash: pIdx,
        customer_type: b.org ? 'komunitas' : 'perorangan', created_at: now(),
      }).returning('id');
    }
    const [u] = await trx('users').insert({
      role_id: customerRole, customer_id: cust.id ?? cust, name: b.name, email: b.email,
      password: await hashPassword(b.password), phone_enc: encrypt(b.phone), phone_hash: pIdx,
      created_at: now(), last_login_at: now(),
    }).returning('id');
    return u.id ?? u;
  });
  const user = await loadUser(userId);
  audit(req, 'REGISTER', { description: `Pelanggan baru mendaftar: ${user.email}`, entity: 'user', entityId: user.id, user });
  const tokens = await issueSession(req, res, user, { remember: false });
  res.status(201).json({ ...tokens, user: publicUser(user, { self: true }) });
});

const LoginIn = z.object({
  identifier: reqText(150, 'Isi email atau nomor WhatsApp.'),
  password: z.string().min(1, 'Isi kata sandi.').max(128),
  remember: z.boolean().optional().default(false),
});

router.post('/login', loginLimiter, async (req, res) => {
  const b = parse(LoginIn, req.body);
  const ident = b.identifier.toLowerCase();
  const q = db('users').join('roles', 'roles.id', 'users.role_id').select('users.*', 'roles.name as role');
  const row = ident.includes('@') ? await q.where('users.email', ident).first() : await q.where('users.phone_hash', phoneIndex(ident)).first();

  const generic = new HttpError(401, 'Email/WhatsApp atau kata sandi salah.');
  if (row?.locked_until && new Date(row.locked_until) > new Date()) {
    await verifyPassword(b.password, null); // samakan waktu respons
    audit(req, 'LOGIN_LOCKED', { description: `Percobaan masuk saat akun terkunci: ${ident}`, entity: 'user', entityId: row.id, outcome: 'denied' });
    throw new HttpError(423, 'Akun dikunci sementara karena terlalu banyak percobaan. Coba lagi nanti.');
  }
  const ok = await verifyPassword(b.password, row?.password || null);
  if (!row || !ok) {
    if (row) {
      const fails = Number(row.failed_logins || 0) + 1;
      const lock = fails >= config.security.maxFailedLogins;
      await db('users').where({ id: row.id }).update({
        failed_logins: lock ? 0 : fails,
        locked_until: lock ? new Date(Date.now() + config.security.lockMinutes * 60000).toISOString() : row.locked_until,
      });
      if (lock) audit(req, 'ACCOUNT_LOCKED', { description: `Akun dikunci ${config.security.lockMinutes} menit setelah ${fails} kali gagal`, entity: 'user', entityId: row.id, outcome: 'denied' });
    }
    audit(req, 'LOGIN_FAILED', { description: `Gagal masuk: ${ident.slice(0, 80)}`, entity: 'user', entityId: row?.id, outcome: 'failure' });
    throw generic;
  }
  if (!row.is_active || row.is_active === 0) {
    audit(req, 'LOGIN_FAILED', { description: 'Akun nonaktif mencoba masuk', entity: 'user', entityId: row.id, outcome: 'denied' });
    throw new HttpError(403, 'Akun Anda dinonaktifkan. Hubungi pemilik usaha.');
  }
  await db('users').where({ id: row.id }).update({ failed_logins: 0, locked_until: null, last_login_at: now() });
  const user = await loadUser(row.id);
  audit(req, 'LOGIN_SUCCESS', { description: `Masuk dengan kata sandi${b.remember ? ' (ingat saya)' : ''}`, entity: 'user', entityId: user.id, user });
  const tokens = await issueSession(req, res, user, { remember: b.remember });
  res.json({ ...tokens, user: publicUser(user, { self: true }) });
});

router.post('/refresh', requireCsrfHeader, async (req, res) => {
  const { user, tokens } = await rotateSession(req, res, loadUser);
  res.json({ ...tokens, user: publicUser(user, { self: true }) });
});

router.post('/logout', requireCsrfHeader, async (req, res) => {
  await revokeSession(req, res);
  audit(req, 'LOGOUT', { description: 'Keluar' });
  res.json({ ok: true });
});

router.get('/me', authenticate, (req, res) => res.json(publicUser(req.user, { self: true })));

const ChangePw = z.object({ current: z.string().max(128).optional().default(''), password: passwordSchema });
router.post('/change-password', authenticate, async (req, res) => {
  const b = parse(ChangePw, req.body);
  const row = await db('users').where({ id: req.user.id }).first('password');
  if (row.password && !(await verifyPassword(b.current, row.password))) {
    audit(req, 'PASSWORD_CHANGE_FAILED', { description: 'Kata sandi lama salah', entity: 'user', entityId: req.user.id, outcome: 'failure' });
    throw new HttpError(400, 'Kata sandi lama salah.');
  }
  await db('users').where({ id: req.user.id }).update({
    password: await hashPassword(b.password), token_version: req.user.token_version + 1, updated_at: now(),
  });
  await revokeAllForUser(req.user.id);
  audit(req, 'PASSWORD_CHANGED', { description: 'Kata sandi diubah, semua sesi lain dicabut', entity: 'user', entityId: req.user.id });
  const user = await loadUser(req.user.id);
  const tokens = await issueSession(req, res, user, {});
  res.json({ ...tokens, user: publicUser(user, { self: true }) });
});

// ---------- OpenID Connect ----------
router.get('/oidc/providers', (_req, res) => res.json(listProviders()));

router.get('/oidc/:provider/start', loginLimiter, async (req, res) => {
  res.redirect(await startLogin(req, res, req.params.provider));
});

router.get('/oidc/:provider/callback', async (req, res) => {
  const fail = (msg) => res.redirect(`${config.appUrl}/masuk?error=${encodeURIComponent(msg)}`);
  let result;
  try {
    result = await finishLogin(req, res, req.params.provider);
  } catch (e) {
    const detail = [e.message, e.error, e.error_description].filter(Boolean).join(' | ');
    audit(req, 'OIDC_LOGIN_FAILED', { description: `${req.params.provider}: ${detail}`.slice(0, 300), outcome: 'failure' });
    return fail('Login gagal diverifikasi. Silakan coba lagi.');
  }
  const { claims, issuer, remember } = result;
  const email = String(claims.email || '').toLowerCase();
  const verified = claims.email_verified === true || claims.email_verified === 'true';

  let row = await db('users').where({ oidc_issuer: issuer, oidc_sub: String(claims.sub) }).first();
  if (!row) {
    if (!email) return fail('Penyedia login tidak memberikan email.');
    const byEmail = await db('users').where({ email }).first();
    if (byEmail) {
      // Tautkan hanya jika email terverifikasi oleh IdP (cegah pengambilalihan akun).
      if (!verified) {
        audit(req, 'OIDC_LINK_REJECTED', { description: `Email ${email} belum terverifikasi di ${issuer}`, entity: 'user', entityId: byEmail.id, outcome: 'denied' });
        return fail('Email belum terverifikasi di penyedia login.');
      }
      await db('users').where({ id: byEmail.id }).update({ oidc_issuer: issuer, oidc_sub: String(claims.sub), email_verified: true, updated_at: now() });
      row = { ...byEmail };
      audit(req, 'OIDC_LINKED', { description: `Akun ditautkan ke ${issuer}`, entity: 'user', entityId: byEmail.id, user: { id: byEmail.id, name: byEmail.name, role: '?' } });
    } else {
      const name = String(claims.name || email.split('@')[0]).slice(0, 150);
      const customerRole = await roleId('customer');
      const id = await db.transaction(async (trx) => {
        const [c] = await trx('customers').insert({ name, contact_name: name, customer_type: 'perorangan', created_at: now() }).returning('id');
        const [u] = await trx('users').insert({
          role_id: customerRole, customer_id: c.id ?? c, name, email, email_verified: verified,
          oidc_issuer: issuer, oidc_sub: String(claims.sub), created_at: now(),
        }).returning('id');
        return u.id ?? u;
      });
      row = { id };
      audit(req, 'REGISTER', { description: `Pelanggan baru lewat OIDC ${issuer}: ${email}`, entity: 'user', entityId: id, user: { id, name, role: 'customer' } });
    }
  }
  const user = await loadUser(row.id);
  if (!user.is_active) return fail('Akun Anda dinonaktifkan.');
  await db('users').where({ id: user.id }).update({ last_login_at: now(), failed_logins: 0 });
  audit(req, 'LOGIN_SUCCESS', { description: `Masuk lewat OIDC (${req.params.provider})`, entity: 'user', entityId: user.id, user });
  await issueSession(req, res, user, { remember });
  res.redirect(`${config.appUrl}/auth/callback`);
});

export default router;
