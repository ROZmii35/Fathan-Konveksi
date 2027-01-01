import { useState } from 'react';
import { Badge, Empty, ErrorBox, Loading, useLoad } from '../../ui.jsx';
import { dateLong } from '../../format.js';
import { BOOKS, num } from './shared.jsx';

export default function ProjectProfit({ orders = [], settings }) {
  const [picked, setId] = useState('');
  const id = picked || orders[0]?.id;
  const { data: d, error } = useLoad(id ? `${BOOKS}/laba-rugi/pesanan/${id}` : null);
  if (!orders.length) return <Empty>Belum ada pesanan.</Empty>;
  return (
    <div className="page-grid cols-main">
      {!d ? <Loading /> : (
        <section className="card paper">
          <header><div className="paper-company">{settings?.company_name}</div><strong>LAPORAN LABA RUGI PER PESANAN</strong><div>{d.number} - {d.customer}</div><div className="muted">(dalam IDR)</div></header>
          <table className="report"><tbody>
            <tr className="r-head l1"><td colSpan={3}>PENDAPATAN</td></tr>
            <tr><td className="code">4-40000</td><td>Pendapatan Jasa{!d.recognised && ' (rencana, pesanan belum selesai)'}</td><td className="num">{num(d.revenue)}</td></tr>
            <tr className="r-total"><td colSpan={2}>Total dari Pendapatan</td><td className="num">{num(d.revenue)}</td></tr>
            <tr className="r-head l1"><td colSpan={3}>BEBAN POKOK PENDAPATAN</td></tr>
            {d.costs.map((c) => <tr key={c.code}><td className="code">{c.code}</td><td>{c.label}</td><td className="num">{num(c.amount)}</td></tr>)}
            <tr className="r-total"><td colSpan={2}>Total dari Beban Pokok Pendapatan</td><td className="num">{num(d.total_cost)}</td></tr>
            <tr className="r-grand"><td colSpan={2}>LABA (RUGI) BERSIH PESANAN</td><td className={`num ${d.net < 0 ? 'danger-text' : ''}`}>{num(d.net)}</td></tr>
          </tbody></table>
          <footer>Dibuat oleh,<div className="sign">{settings?.signer_name || '\u00a0'}</div><span className="muted">{settings?.signer_title}</span></footer>
        </section>
      )}
      <div className="card card-pad stack no-print" style={{ alignSelf: 'start' }}>
        <ErrorBox error={error} />
        <div className="card-title">Nomor pesanan</div>
        <select className="input" value={id} onChange={(e) => setId(e.target.value)} aria-label="Nomor pesanan">
          {orders.map((o) => <option key={o.id} value={o.id}>{o.order_number} - {o.customer}</option>)}
        </select>
        {d && <p className="small">Tanggal pesan {dateLong(d.date)} <Badge tone={d.recognised ? 'ok' : 'warn'}>{d.status_label}</Badge></p>}
        <div className="alert alert-info"><span>Biaya diambil dari jurnal dan pemakaian bahan yang mencantumkan nomor pesanan. Biaya tanpa nomor pesanan tidak ikut terhitung di sini.</span></div>
      </div>
    </div>
  );
}
