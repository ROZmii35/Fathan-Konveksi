// KONTROL AKSES: RBAC + ABAC (deny by default)
//
// Lapis 1 - RBAC  : peran (owner/admin/customer) menentukan IZIN KASAR yang mungkin dimiliki.
// Lapis 2 - ABAC  : atribut SUBJEK (duties admin, customer_id, status akun), atribut RESOURCE
//                   (pemilik pesanan, status pesanan, umur transaksi, sisa tagihan) dan atribut
//                   LINGKUNGAN (jumlah pengajuan terbuka) memutuskan izin akhir untuk satu objek.
// Setiap penolakan dicatat ke audit trail.
import { config } from '../config.js';
import { audit } from './audit.js';
import { HttpError } from '../lib/http.js';

export const ROLES = { OWNER: 'owner', ADMIN: 'admin', CUSTOMER: 'customer' };

// Atribut "duties" admin (ABAC). Pemilik mengatur ini di halaman Pengguna dan hak akses.
export const DUTIES = {
  pesanan: 'Pesanan',
  pembayaran: 'Pembayaran',
  produksi: 'Produksi',
  stok: 'Stok bahan',
  pelanggan: 'Data pelanggan',
};

// RBAC: izin per peran. Untuk admin, setiap izin masih disaring oleh duty (lihat DUTY_FOR).
export const ROLE_PERMISSIONS = {
  owner: ['*'],
  admin: [
    'orders:read', 'orders:write', 'production:write', 'payments:read', 'payments:write',
    'stock:read', 'stock:write', 'customers:read', 'customers:write', 'products:write',
  ],
  customer: ['orders:own', 'requests:create', 'payments:upload', 'profile:own'],
};

// ABAC (atribut subjek): duty yang dibutuhkan admin untuk tiap izin (salah satu cukup).
const DUTY_FOR = {
  'orders:read': ['pesanan', 'produksi', 'pembayaran'],
  'orders:write': ['pesanan'],
  'production:write': ['produksi'],
  'payments:read': ['pembayaran', 'pesanan'],
  'payments:write': ['pembayaran'],
  'stock:read': ['stok', 'produksi'],
  'stock:write': ['stok', 'produksi'],
  'customers:read': ['pelanggan', 'pesanan', 'pembayaran'],
  'customers:write': ['pelanggan', 'pesanan'],
  'products:write': ['pesanan'],
};

export function hasPerm(user, perm) {
  if (!user || !user.is_active) return false;
  const perms = ROLE_PERMISSIONS[user.role] || [];
  if (perms.includes('*')) return true;
  if (!perms.includes(perm)) return false;
  if (user.role === ROLES.ADMIN && DUTY_FOR[perm]) {
    return DUTY_FOR[perm].some((d) => user.duties.includes(d));
  }
  return true;
}

const isOwner = (u) => u?.role === ROLES.OWNER;
const isCustomer = (u) => u?.role === ROLES.CUSTOMER;
const ownsOrder = (u, order) => isCustomer(u) && u.customer_id && Number(order.customer_id) === Number(u.customer_id);
const daysSince = (isoDate) => (Date.now() - new Date(isoDate).getTime()) / 86400000;

const EDITABLE = ['pengajuan', 'penawaran', 'menunggu_dp', 'pesanan_masuk'];
export const FLOW = ['menunggu_dp', 'pesanan_masuk', 'diproses', 'finishing', 'selesai', 'diserahkan'];

// Kebijakan ABAC: kembalikan true jika diizinkan, atau string alasan penolakan.
const POLICIES = {
  'order:view': (u, o) => hasPerm(u, 'orders:read') || ownsOrder(u, o) || 'Pesanan ini bukan milik Anda.',

  'order:edit': (u, o) => {
    if (!hasPerm(u, 'orders:write')) return 'Butuh tugas "Pesanan".';
    return EDITABLE.includes(o.status) || 'Pesanan yang sudah masuk produksi tidak bisa diubah lagi.';
  },

  'order:advance': (u, o, env) => {
    if (!hasPerm(u, 'production:write')) return 'Butuh tugas "Produksi".';
    const i = FLOW.indexOf(o.status);
    if (i < 0 || i === FLOW.length - 1) return 'Tahap pesanan ini tidak bisa dimajukan.';
    const next = FLOW[i + 1];
    if (env.target && env.target !== next) return `Tahap berikutnya harus "${next}".`;
    if (next === 'diproses' && !(env.paid > 0)) return 'Produksi dimulai setelah DP tercatat.';
    if (next === 'pesanan_masuk' && !(env.paid > 0)) return 'Pesanan masuk antrean setelah DP diterima.';
    return true;
  },

  'order:accept-quote': (u, o) => (ownsOrder(u, o) && o.status === 'penawaran') || 'Penawaran tidak bisa disetujui.',

  'order:cancel': (u, o, env) => {
    if (['diserahkan', 'dibatalkan', 'selesai'].includes(o.status)) return 'Pesanan ini tidak bisa dibatalkan.';
    if (isOwner(u)) return true;
    if (ownsOrder(u, o)) return ['pengajuan', 'penawaran'].includes(o.status) || 'Hubungi admin untuk membatalkan pesanan yang sudah berjalan.';
    if (hasPerm(u, 'orders:write')) return !(env.paid > 0) || 'Pesanan yang sudah dibayar hanya bisa dibatalkan pemilik.';
    return 'Tidak berwenang membatalkan pesanan.';
  },

  'order:note': (u) => hasPerm(u, 'production:write') || hasPerm(u, 'orders:write') || 'Tidak berwenang.',

  'payment:record': (u, o) => {
    if (!hasPerm(u, 'payments:write')) return 'Butuh tugas "Pembayaran".';
    return !['pengajuan', 'penawaran', 'dibatalkan'].includes(o.status) || 'Pesanan belum/tidak bisa menerima pembayaran.';
  },

  'payment:upload': (u, o, env) => {
    if (!ownsOrder(u, o)) return 'Pesanan ini bukan milik Anda.';
    if (['pengajuan', 'penawaran', 'dibatalkan'].includes(o.status)) return 'Pesanan belum bisa dibayar.';
    return env.remaining > 0 || 'Tagihan pesanan ini sudah lunas.';
  },

  'payment:proof': (u, o) => hasPerm(u, 'payments:read') || ownsOrder(u, o) || 'Tidak berwenang melihat bukti bayar.',

  'request:create': (u, _r, env) => {
    if (!isCustomer(u) || !u.customer_id) return 'Hanya akun pelanggan yang bisa mengajukan pesanan.';
    return env.openRequests < config.security.maxOpenRequestsPerCustomer
      || `Maksimal ${config.security.maxOpenRequestsPerCustomer} pengajuan menunggu. Tunggu balasan admin dulu.`;
  },

  'customer:contact': (u, c) => hasPerm(u, 'customers:write') || (isCustomer(u) && Number(u.customer_id) === Number(c.id)) || 'Kontak disamarkan.',

  'finance:delete': (u, t) => {
    if (!isOwner(u)) return 'Hanya pemilik.';
    if (t.order_id && t.source === 'pesanan') return 'Pemasukan otomatis dari pesanan tidak bisa dihapus manual.';
    return daysSince(t.created_at) <= config.security.financeLockDays || 'Transaksi sudah tutup buku dan tidak bisa dihapus.';
  },

  'user:manage': (u, target) => {
    if (!isOwner(u)) return 'Hanya pemilik.';
    if (target && Number(target.id) === Number(u.id)) return 'Tidak bisa mengubah akun sendiri dari sini.';
    if (target && target.role === ROLES.OWNER) return 'Akun pemilik lain tidak bisa diubah.';
    return true;
  },
};

export function can(user, action, resource = {}, env = {}) {
  if (!user || !user.is_active) return { allow: false, reason: 'Akun tidak aktif.' };
  const policy = POLICIES[action];
  if (!policy) return { allow: false, reason: 'Aksi tidak dikenal.' };
  const r = policy(user, resource, env);
  return r === true ? { allow: true } : { allow: false, reason: r || 'Ditolak.' };
}

export async function enforce(req, action, resource = {}, env = {}) {
  const res = can(req.user, action, resource, env);
  if (!res.allow) {
    audit(req, 'ACCESS_DENIED', {
      description: `${action}: ${res.reason}`, entity: resource?.__entity || null, entityId: resource?.id, outcome: 'denied',
    });
    throw new HttpError(403, res.reason);
  }
}

// Middleware RBAC (+ filter duty) untuk level rute.
export function requirePerm(...perms) {
  return (req, _res, next) => {
    if (perms.some((p) => hasPerm(req.user, p))) return next();
    audit(req, 'ACCESS_DENIED', { description: `${req.method} ${req.originalUrl} butuh ${perms.join('|')}`, outcome: 'denied' });
    next(new HttpError(403, 'Anda tidak punya akses ke bagian ini.'));
  };
}

export const requireRole = (...roles) => (req, _res, next) => {
  if (req.user && roles.includes(req.user.role)) return next();
  audit(req, 'ACCESS_DENIED', { description: `${req.method} ${req.originalUrl} butuh peran ${roles.join('|')}`, outcome: 'denied' });
  next(new HttpError(403, 'Anda tidak punya akses ke bagian ini.'));
};

// Matriks hak akses untuk ditampilkan di UI (halaman Pengguna dan hak akses).
export function accessMatrix() {
  return [
    { section: 'Ringkasan usaha', owner: 'full', admin: 'none', customer: 'none' },
    { section: 'Pesanan dan produksi', owner: 'full', admin: 'Lihat dan ubah (tugas Pesanan/Produksi)', customer: 'Pesanan sendiri' },
    { section: 'Stok bahan', owner: 'full', admin: 'Lihat dan ubah (tugas Stok/Produksi)', customer: 'none' },
    { section: 'Data pelanggan', owner: 'full', admin: 'Lihat dan ubah (tugas Pelanggan/Pesanan)', customer: 'Profil sendiri' },
    { section: 'Pembayaran pesanan', owner: 'full', admin: 'Catat DP dan pelunasan (tugas Pembayaran)', customer: 'Tagihan sendiri' },
    { section: 'Keuangan dan laporan', owner: 'full', admin: 'none', customer: 'none' },
    { section: 'Pengguna dan hak akses', owner: 'full', admin: 'none', customer: 'none' },
    { section: 'Audit trail', owner: 'full', admin: 'none', customer: 'none' },
  ];
}

export function permissionsOf(user) {
  const all = Object.keys(DUTY_FOR).concat(['finance:read', 'users:manage', 'audit:read']);
  return all.filter((p) => (isOwner(user) ? true : hasPerm(user, p)));
}
