import { z } from 'zod';

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

// Validasi input dengan zod: hanya field yang didefinisikan yang diteruskan (mencegah mass assignment).
export function parse(schema, data) {
  const r = schema.safeParse(data ?? {});
  if (!r.success) {
    const details = r.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    throw new HttpError(422, details[0]?.message || 'Data belum lengkap atau tidak valid.', details);
  }
  return r.data;
}

export const id = z.coerce.number().int().positive();
export const money = z.coerce.number().int('Nominal harus bilangan bulat rupiah.').positive('Nominal harus lebih dari 0.').max(10_000_000_000);
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD.');
export const text = (max = 255) => z.string().trim().max(max);
export const reqText = (max = 255, msg = 'Wajib diisi.') => z.string({ error: msg }).trim().min(1, msg).max(max);

export function paramId(req, name = 'id') {
  return parse(id, req.params[name]);
}
