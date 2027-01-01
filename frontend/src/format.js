export const rp = (n) => `Rp ${Math.round(Number(n) || 0).toLocaleString('id-ID')}`;
export const rpShort = (n) => {
  const v = Number(n) || 0;
  if (Math.abs(v) >= 1e6) return `Rp ${(v / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`;
  return rp(v);
};

export const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const parse = (d) => (d instanceof Date ? d : new Date(String(d).length === 10 ? `${d}T00:00:00` : d));

export const dateLong = (d) => { if (!d) return '-'; const x = parse(d); return `${x.getDate()} ${MONTHS[x.getMonth()]} ${x.getFullYear()}`; };
export const dateShort = (d) => { if (!d) return '-'; const x = parse(d); return `${x.getDate()} ${MONTHS[x.getMonth()].slice(0, 3)}`; };
export const dateDay = (d) => { const x = parse(d); return `${DAYS[x.getDay()]}, ${dateLong(x)}`; };
export const monthLabel = (ym) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
export const monthShort = (ym) => MONTHS[Number(ym.slice(5, 7)) - 1].slice(0, 3);
export const dateTime = (iso) => {
  if (!iso) return '-';
  const x = new Date(iso);
  const today = new Date();
  const hm = `${String(x.getHours()).padStart(2, '0')}.${String(x.getMinutes()).padStart(2, '0')}`;
  const diff = Math.round((new Date(today.toDateString()) - new Date(x.toDateString())) / 86400000);
  if (diff === 0) return `Hari ini, ${hm}`;
  if (diff === 1) return `Kemarin, ${hm}`;
  return `${dateShort(x)}, ${hm}`;
};

export const todayISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const thisMonth = () => todayISO().slice(0, 7);
export const daysLeft = (d) => Math.round((parse(d) - parse(todayISO())) / 86400000);
export const dueText = (d) => {
  if (!d) return 'Tanpa tenggat';
  const n = daysLeft(d);
  if (n < 0) return `${Math.abs(n)} hari terlambat`;
  if (n === 0) return 'hari ini';
  return `${n} hari lagi`;
};

export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0].toUpperCase()).join('');

export const STAGES = [
  { key: 'pesanan_masuk', label: 'Pesanan masuk' },
  { key: 'diproses', label: 'Diproses' },
  { key: 'finishing', label: 'Finishing' },
  { key: 'selesai', label: 'Selesai' },
  { key: 'diserahkan', label: 'Diserahkan' },
];
export const NEXT = { menunggu_dp: 'pesanan_masuk', pesanan_masuk: 'diproses', diproses: 'finishing', finishing: 'selesai', selesai: 'diserahkan' };
export const STATUS_LABEL = {
  pengajuan: 'Pengajuan', penawaran: 'Menunggu persetujuan', menunggu_dp: 'Menunggu DP', pesanan_masuk: 'Pesanan masuk',
  diproses: 'Diproses', finishing: 'Finishing', selesai: 'Selesai', diserahkan: 'Diserahkan', dibatalkan: 'Dibatalkan',
};

export function payBadge(o) {
  if (o.total > 0 && o.remaining === 0) return { text: 'Lunas', tone: 'ok' };
  if (o.paid === 0) return { text: 'Menunggu DP', tone: 'warn' };
  if (o.payments.some((p) => p.type === 'Cicilan' && p.status === 'terverifikasi')) return { text: 'Cicilan berjalan', tone: 'info' };
  return { text: 'DP dibayar', tone: 'ok' };
}

export const DUTY_LABEL = { pesanan: 'Pesanan', pembayaran: 'Pembayaran', produksi: 'Produksi', stok: 'Stok', pelanggan: 'Pelanggan' };
export const dutyText = (duties = []) => {
  const l = duties.map((d) => DUTY_LABEL[d] || d);
  if (!l.length) return '-';
  if (l.length === 1) return l[0];
  return `${l.slice(0, -1).join(', ')} dan ${l.at(-1).toLowerCase()}`;
};

// Angka ke kata bahasa Indonesia, dipakai di invoice.
const ANGKA = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
export function terbilang(value) {
  const f = (n) => {
    if (n < 12) return ANGKA[n];
    if (n < 20) return `${f(n - 10)} belas`;
    if (n < 100) return `${f(Math.floor(n / 10))} puluh ${f(n % 10)}`;
    if (n < 200) return `seratus ${f(n - 100)}`;
    if (n < 1000) return `${f(Math.floor(n / 100))} ratus ${f(n % 100)}`;
    if (n < 2000) return `seribu ${f(n - 1000)}`;
    for (const [unit, name] of [[1e12, 'triliun'], [1e9, 'miliar'], [1e6, 'juta'], [1e3, 'ribu']]) if (n >= unit) return `${f(Math.floor(n / unit))} ${name} ${f(n % unit)}`;
    return '';
  };
  const n = Math.round(Math.abs(Number(value) || 0));
  return `${n ? f(n).replace(/\s+/g, ' ').trim() : 'nol'} rupiah`;
}
