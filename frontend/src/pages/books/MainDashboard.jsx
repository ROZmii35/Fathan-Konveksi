// Dashboard utama pemilik, susunannya mengikuti sheet DASHBOARD.
import { useState } from 'react';
import { ErrorBox, Loading, useLoad } from '../../ui.jsx';
import { MONTHS, rp } from '../../format.js';
import { BOOKS, BarList, BooksHead, MonthSelect, YearSelect, num, pctText, useYear } from './shared.jsx';

const nice = (v) => { const p = 10 ** Math.floor(Math.log10(Math.max(v, 1))); return [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= v) || v; };
const W = 640; const H = 250; const L = 44;
const x = (i) => L + ((W - L - 14) / 11) * i;
const short = (v) => (v / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 });

function Axis({ max }) {
  return [0, 0.25, 0.5, 0.75, 1].map((t) => (
    <g key={t}><line x1={L} x2={W} y1={H - t * (H - 20)} y2={H - t * (H - 20)} stroke="#e4e7e2" /><text x={L - 6} y={H - t * (H - 20) + 4} fontSize="10.5" fill="#6b7871" textAnchor="end">{short(max * t)}</text></g>
  ));
}

function AreaChart({ values }) {
  const max = nice(Math.max(...values));
  const y = (v) => H - (v / max) * (H - 20);
  const pts = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const peak = values.indexOf(Math.max(...values));
  return (
    <svg viewBox={`0 0 ${W} ${H + 24}`} width="100%" role="img" aria-label="Grafik total pendapatan pesanan per bulan">
      <Axis max={max} />
      <polygon points={`${x(0)},${H} ${pts} ${x(11)},${H}`} fill="#2b6248" opacity=".2" />
      <polyline points={pts} fill="none" stroke="#2b6248" strokeWidth="2" />
      {values.map((v, i) => <g key={i}><circle cx={x(i)} cy={y(v)} r="4" fill="#2b6248"><title>{`${MONTHS[i]}: ${rp(v)}`}</title></circle><circle cx={x(i)} cy={y(v)} r="16" fill="transparent"><title>{`${MONTHS[i]}: ${rp(v)}`}</title></circle><text x={x(i)} y={H + 18} fontSize="11" fill="#3b4a42" textAnchor="middle">{MONTHS[i].slice(0, 3)}</text></g>)}
      {values[peak] > 0 && <text x={x(peak)} y={y(values[peak]) - 9} fontSize="11.5" fontWeight="700" fill="#17251d" textAnchor={peak > 10 ? 'end' : 'middle'}>{short(values[peak])}</text>}
    </svg>
  );
}

function BarChart({ values }) {
  const max = nice(Math.max(...values));
  const step = (W - L) / 12;
  return (
    <svg viewBox={`0 0 ${W} ${H + 24}`} width="100%" role="img" aria-label="Grafik penjualan barang per bulan">
      <Axis max={max} />
      {values.map((v, i) => {
        const h = (v / max) * (H - 20); const cx = L + step * i + step / 2;
        return <g key={i}><rect x={cx - 13} y={H - h} width="26" height={h} rx="3" fill="#c98a1a"><title>{`${MONTHS[i]}: ${rp(v)}`}</title></rect>{v > 0 && <text x={cx} y={H - h - 5} fontSize="10.5" fontWeight="700" fill="#17251d" textAnchor="middle">{short(v)}</text>}<text x={cx} y={H + 18} fontSize="11" fill="#3b4a42" textAnchor="middle">{MONTHS[i].slice(0, 3)}</text></g>;
      })}
    </svg>
  );
}

function Donut({ done, open }) {
  const total = done + open; const C = 2 * Math.PI * 42; const part = total ? (done / total) * C : 0;
  return (
    <svg viewBox="0 0 120 120" width="112" role="img" aria-label={`${done} pesanan lunas, ${open} berjalan`}>
      <circle cx="60" cy="60" r="42" fill="none" stroke="#f3c233" strokeWidth="20" opacity={total ? 1 : 0.25} />
      {done > 0 && <circle cx="60" cy="60" r="42" fill="none" stroke="#2b6248" strokeWidth="20" strokeDasharray={`${part} ${C}`} transform="rotate(-90 60 60)" />}
      <text x="60" y="67" textAnchor="middle" fontSize="22" fontWeight="700" fill="#17251d">{total}</text>
    </svg>
  );
}

export default function MainDashboard() {
  const [year, setYear] = useYear();
  const [month, setMonth] = useState(0);
  const { data: d, error } = useLoad(`${BOOKS}/dashboard?year=${year}&month=${month}`);
  const kpi = (title, value, label, ratio, tone) => (
    <div className="card kpi"><h2>{title}</h2><div className="kpi-unit">(Angka dalam satuan rupiah)</div><div className={`kpi-value money ${value < 0 ? 'danger-text' : ''}`}>{num(value)}</div><div className="kpi-foot"><span>{label}</span><strong className={tone}>{ratio}</strong></div></div>
  );
  return (
    <div className="page page-wide">
      <BooksHead title="Dashboard Keuangan"><span className="field-label">Periode</span><MonthSelect value={month} onChange={setMonth} all="YTD" /><YearSelect value={year} onChange={setYear} years={d?.years} /></BooksHead>
      <ErrorBox error={error} />
      {!d ? !error && <Loading /> : (
        <div className="dash">
          <div className="dash-kpis">
            {kpi('Total Revenue', d.revenue, `Growth Revenue MoM (${MONTHS[d.growth_month - 1]})`, pctText(d.growth), d.growth < 0 ? 'danger-text' : 'ok-text')}
            {kpi('Total Expenses', d.expenses, 'Beban usaha atas pendapatan', pctText(d.expense_ratio))}
            {kpi('Total Net Profit', d.net, 'Laba / rugi dihasilkan', pctText(d.profit_ratio), d.net < 0 ? 'danger-text' : 'ok-text')}
          </div>
          <section className="card dash-area"><h3 className="band">Total Pendapatan Pesanan Per Bulan</h3><p className="unit">Nilai pesanan menurut tanggal pesan, dalam juta rupiah</p><div className="dash-chart"><AreaChart values={d.projects_per_month} /></div></section>
          <section className="card dash-cash">
            <h3 className="band dark">Arus Kas Usaha</h3>
            {[['Kas masuk (debet)', d.cash_in, ''], ['Kas keluar (kredit)', d.cash_out, d.cash_in ? `${pctText(d.cash_out / d.cash_in)} dari kas masuk` : ''], ['Kas bersih (balance)', d.cash_net, d.cash_in ? `${pctText(d.cash_net / d.cash_in)} dari kas masuk` : '']].map(([k, v, note]) => (
              <div key={k} className="cash-item"><div className="cash-label">{k}</div><div className={`kpi-value money ${v < 0 ? 'danger-text' : ''}`}>{num(v)}</div><div className="small muted">{note || '\u00a0'}</div></div>
            ))}
          </section>
          <section className="card dash-bar"><h3 className="band">Penjualan Barang Per Bulan</h3><p className="unit">Penjualan di luar pesanan, dalam juta rupiah</p><div className="dash-chart"><BarChart values={d.goods_per_month} /></div></section>
          <section className="card dash-status"><h3 className="band">Status Pesanan {year}</h3><p className="unit">Dalam satuan pesanan, menurut pelunasan</p>
            <div className="status-body"><Donut done={d.status.completed} open={d.status.in_progress} /><div><div className="status-key"><i style={{ background: '#2b6248' }} />Completed</div><strong>{d.status.completed}</strong><div className="status-key"><i style={{ background: '#f3c233' }} />In Progress</div><strong>{d.status.in_progress}</strong></div></div>
          </section>
          <section className="card dash-top"><h3 className="band dark">Top 15 Penjualan Tertinggi {year}</h3><p className="unit">(Angka dalam satuan rupiah)</p><div className="dash-list"><BarList items={d.top} /></div></section>
        </div>
      )}
    </div>
  );
}
