// Unggahan file aman: batas ukuran, cek "magic bytes" (bukan sekadar ekstensi/MIME dari klien),
// nama file acak, isi dienkripsi AES-256-GCM, disimpan di luar folder publik.
import multer from 'multer';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';
import { encryptBuffer, decryptBuffer } from '../security/crypto.js';
import { HttpError } from './http.js';

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.security.uploadMaxBytes, files: 1, fields: 20 },
});

const SIGNATURES = [
  { type: 'image/jpeg', ext: 'jpg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: 'image/png', ext: 'png', test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { type: 'application/pdf', ext: 'pdf', test: (b) => b.subarray(0, 5).toString('latin1') === '%PDF-' },
];

const dir = () => {
  const d = resolve(config.storageDir);
  mkdirSync(d, { recursive: true });
  return d;
};

export function storeUpload(file) {
  if (!file) return null;
  const sig = SIGNATURES.find((s) => s.test(file.buffer));
  if (!sig) throw new HttpError(415, 'File harus JPG, PNG, atau PDF.');
  const name = `${randomUUID()}.bin`;
  writeFileSync(join(dir(), name), encryptBuffer(file.buffer), { mode: 0o600 });
  return { file: name, type: sig.type, ext: sig.ext };
}

export function readUpload(name) {
  if (!/^[0-9a-f-]{36}\.bin$/.test(name || '')) throw new HttpError(404, 'File tidak ditemukan.');
  const p = join(dir(), name);
  if (!existsSync(p)) throw new HttpError(404, 'File tidak ditemukan.');
  return decryptBuffer(readFileSync(p));
}

export function sendFile(res, buf, type, filename) {
  res.set({
    'Content-Type': type,
    'Content-Disposition': `attachment; filename="${filename}"`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
    'Content-Security-Policy': "default-src 'none'",
  });
  res.send(buf);
}
