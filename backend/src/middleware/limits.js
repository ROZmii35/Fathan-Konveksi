// Pembatasan laju (anti brute-force & DoS ringan). Kunci = IP (+ identitas login untuk endpoint masuk).
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { config } from '../config.js';

const msg = (m) => ({ error: m });
const scale = config.isTest ? 100 : 1;

export const apiLimiter = rateLimit({
  windowMs: 60_000, limit: 300 * scale, standardHeaders: 'draft-8', legacyHeaders: false,
  message: msg('Terlalu banyak permintaan, coba lagi sebentar.'),
});

export const loginLimiter = rateLimit({
  windowMs: 15 * 60_000, limit: 10 * scale, standardHeaders: 'draft-8', legacyHeaders: false,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${String(req.body?.identifier || '').toLowerCase().slice(0, 100)}`,
  message: msg('Terlalu banyak percobaan masuk. Coba lagi 15 menit lagi.'),
});

export const registerLimiter = rateLimit({
  windowMs: 60 * 60_000, limit: 10 * scale, standardHeaders: 'draft-8', legacyHeaders: false,
  message: msg('Terlalu banyak pendaftaran dari jaringan ini.'),
});

export const uploadLimiter = rateLimit({
  windowMs: 60 * 60_000, limit: 30 * scale, standardHeaders: 'draft-8', legacyHeaders: false,
  message: msg('Terlalu banyak unggahan, coba lagi nanti.'),
});
