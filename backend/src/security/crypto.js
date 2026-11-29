// ENKRIPSI
// 1. Kata sandi  : scrypt (memory-hard KDF) + salt acak 16 byte, dibandingkan dengan timingSafeEqual.
// 2. Data pribadi: AES-256-GCM (authenticated encryption) dengan IV acak 12 byte per nilai,
//                  format "v1:<iv>:<tag>:<ciphertext>" (base64url). Prefix versi = mendukung rotasi kunci.
// 3. Blind index : HMAC-SHA256 dengan kunci terpisah, agar nomor WA bisa dicari tanpa didekripsi.
// 4. File unggahan (bukti transfer, lampiran desain) dienkripsi AES-256-GCM sebelum disimpan ke disk.
import {
  createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';
import { config } from '../config.js';

const scrypt = promisify(scryptCb);
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEYLEN = 64;

export async function hashPassword(plain) {
  const salt = randomBytes(16);
  const dk = await scrypt(plain.normalize('NFKC'), salt, KEYLEN, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${dk.toString('base64')}`;
}

// Hash palsu dipakai saat user tidak ditemukan agar waktu respons sama (cegah user enumeration via timing).
let dummyHash;
export async function verifyPassword(plain, stored) {
  dummyHash ??= await hashPassword('dummy-password-for-timing');
  const target = stored || dummyHash;
  const [alg, N, r, p, saltB64, dkB64] = target.split('$');
  if (alg !== 'scrypt') return false;
  const expected = Buffer.from(dkB64, 'base64');
  const dk = await scrypt(String(plain).normalize('NFKC'), Buffer.from(saltB64, 'base64'), expected.length, {
    N: Number(N), r: Number(r), p: Number(p), maxmem: SCRYPT.maxmem,
  });
  return Boolean(stored) && timingSafeEqual(dk, expected);
}

const b64u = (b) => b.toString('base64url');
const unb64u = (s) => Buffer.from(s, 'base64url');

function key(version) {
  const k = config.crypto.dataKeys[version];
  if (!k) throw new Error(`Kunci enkripsi ${version} tidak tersedia`);
  return k.subarray(0, 32);
}

export function encrypt(plain, aad = '') {
  if (plain === null || plain === undefined || plain === '') return null;
  const v = config.crypto.activeKeyVersion;
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(v), iv);
  if (aad) c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return `${v}:${b64u(iv)}:${b64u(c.getAuthTag())}:${b64u(ct)}`;
}

export function decrypt(token, aad = '') {
  if (!token) return null;
  const [v, iv, tag, ct] = token.split(':');
  const d = createDecipheriv('aes-256-gcm', key(v), unb64u(iv));
  if (aad) d.setAAD(Buffer.from(aad));
  d.setAuthTag(unb64u(tag));
  return Buffer.concat([d.update(unb64u(ct)), d.final()]).toString('utf8');
}

// File: [versi 2 byte][iv 12][tag 16][ciphertext]
export function encryptBuffer(buf) {
  const v = config.crypto.activeKeyVersion;
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(v), iv);
  const ct = Buffer.concat([c.update(buf), c.final()]);
  const vb = Buffer.alloc(2);
  vb.writeUInt16BE(Number(v.slice(1)));
  return Buffer.concat([vb, iv, c.getAuthTag(), ct]);
}

export function decryptBuffer(buf) {
  const v = `v${buf.readUInt16BE(0)}`;
  const d = createDecipheriv('aes-256-gcm', key(v), buf.subarray(2, 14));
  d.setAuthTag(buf.subarray(14, 30));
  return Buffer.concat([d.update(buf.subarray(30)), d.final()]);
}

export function normalizePhone(p) {
  if (!p) return '';
  let d = String(p).replace(/\D/g, '');
  if (d.startsWith('62')) d = '0' + d.slice(2);
  if (d.startsWith('8')) d = '0' + d;
  return d;
}

export function blindIndex(value) {
  if (!value) return null;
  return createHmac('sha256', config.crypto.indexKey).update(String(value)).digest('hex');
}

export const phoneIndex = (p) => blindIndex(normalizePhone(p));

export function maskPhone(p) {
  const d = normalizePhone(p);
  if (d.length < 8) return d ? '****' : '';
  return `${d.slice(0, 4)}-****-${d.slice(-4)}`;
}

export function formatPhone(p) {
  const d = normalizePhone(p);
  return d.replace(/^(\d{4})(\d{4})(\d+)$/, '$1-$2-$3');
}

export const sha256 = (s) => createHash('sha256').update(s).digest('hex');
export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');

export function hmac(keyBuf, data) {
  return createHmac('sha256', keyBuf).update(data).digest('base64url');
}

export function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
