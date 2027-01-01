// Komponen bersama halaman pembukuan (tata letak mengikuti file Excel mitra, gaya mengikuti tema FMK).
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, download } from '../../api.js';
import { ErrorBox, Icon, useAction, useLoad, useToast } from '../../ui.jsx';
import { MONTHS, dateLong, todayISO } from '../../format.js';

export const BOOKS = '/finance/books';
export const thisYear = () => Number(todayISO().slice(0, 4));
export const nowMonth = () => Number(todayISO().slice(5, 7));

// Format laporan: nol = "-", minus dalam kurung.
export const num = (v) => {
  if (v === null || v === undefined) return '';
  const x = Math.round(Number(v) || 0);
  if (!x) return '-';
  const s = Math.abs(x).toLocaleString('id-ID');
  return x < 0 ? `(${s})` : s;
};
export const qtyText = (v) => (Number(v) || 0).toLocaleString('id-ID', { maximumFractionDigits: 3 });
export const pctText = (v) => (v === null || v === undefined ? '-' : `${(v * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`);

export function useYear() {
  const [sp, setSp] = useSearchParams();
  const year = Number(sp.get('tahun')) || thisYear();
  return [year, (y) => setSp((p) => { p.set('tahun', y); return p; }, { replace: true })];
}

export const useSetup = () => useLoad(`${BOOKS}/setup`);

export function YearSelect({ value, onChange, years }) {
  const list = [...new Set([...(years || []), thisYear(), thisYear() - 1, value])].sort((a, b) => b - a);
  return (
    <select className="input" style={{ width: 100 }} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label="Tahun">
      {list.map((y) => <option key={y}>{y}</option>)}
    </select>
  );
}

export function MonthSelect({ value, onChange, all }) {
  return (
    <select className="input" style={{ width: 150 }} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label="Bulan">
      {all && <option value={0}>{all}</option>}
      {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
    </select>
  );
}

function Clock() {
  const [t, setT] = useState(new Date());
  useEffect(() => { const i = setInterval(() => setT(new Date()), 1000); return () => clearInterval(i); }, []);
  return <span className="money">{t.toLocaleTimeString('id-ID', { hour12: false })}</span>;
}

export function BooksHead({ title, children }) {
  return (
    <>
      <div className="page-head book-head">
        <h1 className="display">{title}</h1>
        <div className="row wrap no-print">{children}</div>
      </div>
      <div className="book-strip"><strong>Fathan Mubina Konveksi</strong><span className="row"><span>Hari ini</span><Clock /><span>{dateLong(todayISO())}</span></span></div>
    </>
  );
}

export const Legend = () => (
  <div className="book-legend no-print"><span><i className="lg-manual" /> Diisi manual</span><span><i className="lg-auto" /> Dihitung otomatis</span></div>
);

// Tabel bergaya sheet: kepala kolom kuning = diisi manual, hijau = otomatis.
export function Sheet({ cols, rows, empty = 'Belum ada data.', foot, numbered = true, total }) {
  const list = cols.filter(Boolean);
  return (
    <div className="table-wrap sheet-wrap">
      <table className="table sheet">
        <thead><tr>{numbered && <th className="auto">No</th>}{list.map((c) => <th key={c.label} className={`${c.manual ? 'manual' : 'auto'} ${c.num ? 'num' : ''}`}>{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.key ? `${r.key}-${i}` : `${r.id ?? 'x'}-${r.number ?? ''}-${i}`}>
              {numbered && <td className="muted">{i + 1}</td>}
              {list.map((c) => <td key={c.label} className={c.num ? 'num' : ''} style={c.width ? { minWidth: c.width } : undefined}>{c.render ? c.render(r) : r[c.key]}</td>)}
            </tr>
          ))}
        </tbody>
        {total && rows.length > 0 && <tfoot><tr>{numbered && <td />}{list.map((c) => <td key={c.label} className={c.num ? 'num' : ''}>{total[c.key] ?? ''}</td>)}</tr></tfoot>}
      </table>
      {rows.length === 0 && <div className="empty">{empty}</div>}
      {foot && <div className="table-foot">{foot}</div>}
    </div>
  );
}

export function MoneyInput({ value, onChange, ...p }) {
  const digits = String(value ?? '').replace(/\D/g, '');
  return (
    <div className="input-prefix">Rp
      <input className="input" inputMode="numeric" placeholder="0" value={digits ? Number(digits).toLocaleString('id-ID') : ''} onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))} {...p} />
    </div>
  );
}

export function AccountSelect({ accounts, value, onChange, filter, placeholder = 'Pilih akun', extra }) {
  const groups = useMemo(() => {
    const g = {};
    for (const a of (accounts || []).filter(filter || (() => true))) (g[a.category] ??= []).push(a);
    return Object.entries(g);
  }, [accounts, filter]);
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)} aria-label={placeholder}>
      <option value="">{placeholder}</option>
      {extra}
      {groups.map(([k, list]) => <optgroup key={k} label={k}>{list.map((a) => <option key={a.code} value={a.code}>{a.code} {a.name}</option>)}</optgroup>)}
    </select>
  );
}
export const isCash = (a) => a.category === 'Kas & Bank';

export function useRemove(reload) {
  const toast = useToast();
  return async (path, label) => {
    if (!window.confirm(`Hapus ${label}? Laporan akan dihitung ulang tanpa data ini.`)) return;
    try { await api(`${BOOKS}${path}`, { method: 'DELETE' }); toast('Data dihapus.'); reload(); } catch (e) { toast(e.message, 'error'); }
  };
}
export const DelBtn = ({ onClick, label = 'Hapus' }) => <button className="icon-btn" title={label} aria-label={label} onClick={onClick}><Icon name="trash" size={16} /></button>;

export function ExportButton({ year }) {
  const { busy, run, error } = useAction();
  return (
    <>
      <button className="btn" disabled={busy} onClick={() => run(() => download(`${BOOKS}/export.xlsx?year=${year}`))}><Icon name="download" /> {busy ? 'Menyiapkan...' : 'Unduh Excel'}</button>
      {error && <ErrorBox error={error} />}
    </>
  );
}
export const PrintButton = ({ children = 'Cetak / simpan PDF', primary }) => <button className={`btn ${primary ? 'btn-primary' : ''}`} onClick={() => window.print()}><Icon name="file" /> {children}</button>;

export function BarList({ items, tone = '' }) {
  const max = Math.max(1, ...items.map((i) => i.amount));
  if (!items.length) return <div className="empty">Belum ada data.</div>;
  return items.map((i) => (
    <div key={i.id || i.label} className="bar-item">
      <div className="row-between small"><span className="bar-label" title={i.label}>{i.label}</span><strong className="money">{num(i.amount)}</strong></div>
      <div className={`bar ${tone}`}><span style={{ width: `${Math.max((i.amount / max) * 100, 0)}%` }} /></div>
    </div>
  ));
}
