import { db } from '../db/knex.js';
import { bool } from '../db/knex.js';
import { decrypt, maskPhone, formatPhone } from '../security/crypto.js';
import { permissionsOf, DUTIES } from '../security/access.js';

export function parseDuties(v) {
  try {
    const a = JSON.parse(v || '[]');
    return Array.isArray(a) ? a.filter((d) => d in DUTIES) : [];
  } catch {
    return [];
  }
}

export async function loadUser(id) {
  const r = await db('users').join('roles', 'roles.id', 'users.role_id')
    .where('users.id', id).first('users.*', 'roles.name as role');
  return r ? hydrate(r) : null;
}

export function hydrate(r) {
  return {
    id: Number(r.id),
    role: r.role,
    name: r.name,
    email: r.email,
    email_verified: bool(r.email_verified),
    customer_id: r.customer_id ? Number(r.customer_id) : null,
    duties: parseDuties(r.duties),
    is_active: bool(r.is_active),
    token_version: Number(r.token_version || 0),
    phone_enc: r.phone_enc,
    has_password: Boolean(r.password),
    oidc_issuer: r.oidc_issuer,
    last_login_at: r.last_login_at,
    created_at: r.created_at,
  };
}

// Data user yang aman dikirim ke klien. Nomor WA disamarkan kecuali untuk pemilik akun sendiri.
export function publicUser(u, { self = false } = {}) {
  const phone = u.phone_enc ? decrypt(u.phone_enc) : '';
  return {
    id: u.id,
    role: u.role,
    name: u.name,
    email: u.email,
    email_verified: u.email_verified,
    customer_id: u.customer_id,
    duties: u.duties,
    is_active: u.is_active,
    phone: self ? formatPhone(phone) : maskPhone(phone),
    sso: Boolean(u.oidc_issuer),
    has_password: u.has_password,
    last_login_at: u.last_login_at,
    created_at: u.created_at,
    ...(self ? { permissions: permissionsOf(u) } : {}),
  };
}

export async function roleId(name) {
  const r = await db('roles').where({ name }).first('id');
  return r.id;
}
