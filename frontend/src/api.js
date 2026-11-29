// Klien API. Access token hanya disimpan di MEMORI (bukan localStorage) agar tidak bisa dibaca skrip XSS
// dari storage; refresh token berada di cookie HttpOnly yang tidak bisa diakses JavaScript sama sekali.
let accessToken = null;
let refreshing = null;
let onExpired = () => {};

export const session = {
  set: (t) => { accessToken = t; },
  clear: () => { accessToken = null; },
  onExpired: (fn) => { onExpired = fn; },
  has: () => Boolean(accessToken),
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CSRF = { 'X-Requested-With': 'fmk-web' };

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function doRefresh() {
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await fetch('/api/auth/refresh', { method: 'POST', headers: CSRF, credentials: 'same-origin' });
    if (r.status === 409) { await sleep(400); continue; }
    if (!r.ok) return null;
    const j = await r.json();
    accessToken = j.access_token;
    return j;
  }
  return null;
}

export function refreshSession() {
  refreshing ??= doRefresh().finally(() => { refreshing = null; });
  return refreshing;
}

async function request(path, { method = 'GET', body, form, retry = true } = {}) {
  const headers = { ...CSRF };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const r = await fetch(`/api${path}`, { method, headers, body: payload, credentials: 'same-origin' });
  if (r.status === 401 && retry && !path.startsWith('/auth/')) {
    const ok = await refreshSession();
    if (ok) return request(path, { method, body, form, retry: false });
    accessToken = null;
    onExpired();
  }
  return r;
}

export async function api(path, opts = {}) {
  const r = await request(path, opts);
  const isJson = r.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await r.json() : null;
  if (!r.ok) throw new ApiError(r.status, data?.error || 'Terjadi kesalahan, coba lagi.', data?.details);
  return data;
}

// Unduh file (PDF/Excel/bukti bayar) dengan Authorization header, lalu simpan lewat blob.
export async function download(path, fallbackName = 'unduhan') {
  const r = await request(path);
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw new ApiError(r.status, j.error || 'Gagal mengunduh file.');
  }
  const cd = r.headers.get('content-disposition') || '';
  const name = /filename="([^"]+)"/.exec(cd)?.[1] || fallbackName;
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
