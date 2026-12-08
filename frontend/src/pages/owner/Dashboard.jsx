import { Link } from 'react-router-dom';
import { ErrorBox, Icon, Loading, useLoad } from '../../ui.jsx';
import { rp, dateDay, dateShort, monthLabel, monthShort, todayISO } from '../../format.js';
import { CountUp } from '../../motion.jsx';

function FlowChart({ flow }) {
  const max = Math.max(1, ...flow.flatMap((f) => [f.masuk, f.keluar]));
  const nice = Math.ceil(max / 10_000_000) * 10_000_000 || 10_000_000;
  const H = 180, W = 520, pad = 40, bw = 16;
  const step = (W - pad) / flow.length;
  const y = (v) => H - (v / nice) * H;
  return (
    <svg viewBox={`0 0 ${W} ${H + 28}`} width="100%" role="img" aria-label="Grafik kas masuk dan keluar enam bulan">
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t}>
          <line x1={pad} x2={W} y1={y(nice * t)} y2={y(nice * t)} stroke="#e4e7e2" />
          <text x={pad - 6} y={y(nice * t) + 4} fontSize="10" fill="#6b7871" textAnchor="end">{Math.round((nice * t) / 1e6)}jt</text>
        </g>
      ))}
      {flow.map((f, i) => {
        const x = pad + i * step + step / 2;
        return (
          <g key={f.month}>
            <rect x={x - bw - 2} y={y(f.masuk)} width={bw} height={H - y(f.masuk)} fill="#2b6248" rx="3" className="chart-bar" style={{ animationDelay: `${i * 80}ms` }}><title>{`Masuk ${rp(f.masuk)}`}</title></rect>
            <rect x={x + 2} y={y(f.keluar)} width={bw} height={H - y(f.keluar)} fill="#d9a51e" rx="3" className="chart-bar" style={{ animationDelay: `${i * 80 + 40}ms` }}><title>{`Keluar ${rp(f.keluar)}`}</title></rect>
            <text x={x} y={H + 18} fontSize="11" fill="#3b4a42" textAnchor="middle">{monthShort(f.month)}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default function Dashboard() {
  const { data: d, error, loading } = useLoad('/finance/dashboard');
  if (loading && !d) return <div className="page"><Loading /></div>;
  if (error) return <div className="page"><ErrorBox error={error} /></div>;
  const last = d.flow.at(-1);
  const prod = d.production;
  const prodTotal = Object.values(prod).reduce((s, v) => s + v, 0) || 1;
  const segs = [['pesanan_masuk', '#dfe6e0', 'Pesanan masuk'], ['menunggu_dp', '#f3c233', 'Menunggu DP'], ['diproses', '#7fae95', 'Diproses'], ['finishing', '#2b6248', 'Finishing'], ['selesai', '#183d2c', 'Selesai']];

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="display">Ringkasan usaha</h1>
          <p>{dateDay(todayISO())}</p>
        </div>
        <div className="row">
          {d.requests_waiting > 0 && <Link to="/kelola/produksi" className="btn"><Icon name="bell" /> {d.requests_waiting} pengajuan baru</Link>}
          <Link to="/kelola/keuangan" className="btn btn-primary">Buka buku kas</Link>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-head"><strong>Bulan ini, {monthLabel(d.month)} sampai {dateShort(todayISO())}</strong></div>
        <div className="stat-grid">
          <div className="stat"><div className="stat-label">Kas masuk</div><div className="stat-value money"><CountUp value={d.kas_masuk} format={rp} /></div><div className="stat-note">Dari {d.payments_count} pembayaran pelanggan</div></div>
          <div className="stat"><div className="stat-label">Kas keluar</div><div className="stat-value money"><CountUp value={d.kas_keluar} format={rp} /></div><div className="stat-note">Bahan, upah jahit, operasional, pengiriman</div></div>
          <div className="stat"><div className="stat-label">Arus kas bersih</div><div className="stat-value money"><CountUp value={d.kas_masuk - d.kas_keluar} format={rp} /></div><div className="stat-note">Saldo sekarang {rp(d.saldo)}</div></div>
          <div className="stat"><div className="stat-label">Pesanan aktif</div><div className="stat-value"><CountUp value={d.active_orders} /></div><div className="stat-note">{d.due_this_week} bertenggat 7 hari ke depan</div></div>
          <div className="stat"><div className="stat-label">Pesanan selesai</div><div className="stat-value"><CountUp value={d.finished_this_month} /></div><div className="stat-note">{d.handed_over_this_month} sudah diserahkan ke pelanggan</div></div>
          <div className="stat"><div className="stat-label">Tagihan belum lunas</div><div className="stat-value money"><CountUp value={d.receivables_total} format={rp} /></div><div className="stat-note">{d.receivables.length} pesanan, urut tenggat</div></div>
        </div>
      </div>

      <div className="page-grid cols-main">
        <div className="card card-pad">
          <div className="row-between wrap">
            <div className="card-title">Arus kas enam bulan terakhir</div>
            <div className="row small"><span className="swatch" style={{ width: 10, height: 10, background: '#2b6248' }} /> Kas masuk <span className="swatch" style={{ width: 10, height: 10, background: '#c98a1a' }} /> Kas keluar</div>
          </div>
          <div className="small muted">{monthLabel(last.month)}: masuk {rp(last.masuk)}, keluar {rp(last.keluar)}, selisih {rp(last.masuk - last.keluar)}</div>
          <FlowChart flow={d.flow} />
          <table className="table small" style={{ marginTop: 8 }}>
            <thead><tr><th>Bulan</th><th className="num">Masuk</th><th className="num">Keluar</th><th className="num">Selisih</th></tr></thead>
            <tbody>{d.flow.map((f) => <tr key={f.month}><td>{monthLabel(f.month)}</td><td className="num">{rp(f.masuk)}</td><td className="num">{rp(f.keluar)}</td><td className="num">{rp(f.masuk - f.keluar)}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="card card-pad">
          <div className="card-title">Tagihan belum lunas</div>
          <div className="small muted">Jatuh tempo terdekat di atas</div>
          {d.receivables.length === 0 && <div className="empty">Semua tagihan lunas.</div>}
          {d.receivables.map((r) => {
            const late = r.due_date && r.due_date < todayISO();
            return (
              <Link key={r.id} to={`/kelola/pesanan/${r.id}`} className="list-row" style={{ textDecoration: 'none', color: 'inherit' }}>
                <div><strong>{r.customer}</strong><div className="small muted">{r.order_number}</div></div>
                <div className="right"><strong className="money">{rp(r.remaining)}</strong><div className={`small ${late ? 'late' : 'muted'}`}>{late ? 'Lewat tenggat ' : 'Tenggat '}{dateShort(r.due_date)}</div></div>
              </Link>
            );
          })}
        </div>

        <div className="card card-pad">
          <div className="row-between"><div className="card-title">Produksi berjalan</div><span className="small muted">{d.active_orders} pesanan belum diserahkan</span></div>
          <div className="bar" style={{ height: 14, display: 'flex', margin: '12px 0' }}>
            {segs.map(([k, c]) => prod[k] ? <span key={k} style={{ width: `${(prod[k] / prodTotal) * 100}%`, background: c, borderRadius: 0 }} /> : null)}
          </div>
          <div className="row wrap small" style={{ gap: 18 }}>
            {segs.map(([k, c, l]) => <span key={k} className="row" style={{ gap: 6 }}><span className="swatch" style={{ width: 10, height: 10, background: c }} />{l} <strong>{prod[k] || 0}</strong></span>)}
          </div>
          <div className="card-title" style={{ marginTop: 18 }}>Tenggat terdekat</div>
          {d.deadlines.map((o) => (
            <Link key={o.id} to={`/kelola/pesanan/${o.id}`} className="list-row small" style={{ textDecoration: 'none', color: 'inherit' }}>
              <span><strong>{o.order_number}</strong> {o.customer}, tahap {o.status_label}</span>
              <span className={o.days_left <= 2 ? 'late' : 'muted'}>{o.days_left <= 2 && <Icon name="alert" size={14} />} {dateShort(o.due_date)}, {o.days_left < 0 ? `${-o.days_left} hari terlambat` : `${o.days_left} hari lagi`}</span>
            </Link>
          ))}
        </div>
        <div className="card card-pad">
          <div className="card-title">Stok di bawah batas</div>
          <div className="small muted">Perlu dibeli sebelum dipakai pesanan berikutnya</div>
          {d.low_stock.length === 0 && <div className="empty">Semua stok aman.</div>}
          {d.low_stock.map((m) => (
            <div key={m.id} className="list-row small">
              <span className="row" style={{ alignItems: 'flex-start' }}><Icon name="alert" size={15} className="danger-text" /><span><strong>{m.name}, {m.color}</strong><br /><span className="muted">Sisa {m.stock} {m.unit}, batas minimum {m.min_stock} {m.unit}</span></span></span>
            </div>
          ))}
          <Link to="/kelola/stok" className="small" style={{ display: 'inline-block', marginTop: 10 }}>Buka stok bahan</Link>
        </div>
      </div>
    </div>
  );
}
