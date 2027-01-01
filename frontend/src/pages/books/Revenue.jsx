import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { Badge, ErrorBox, Field, Icon, Loading, Modal, useAction, useLoad, useToast } from '../../ui.jsx';
import { MONTHS, dateShort, rp } from '../../format.js';
import { BOOKS, BarList, BooksHead, ExportButton, Legend, Sheet, YearSelect, num, pctText, useYear } from './shared.jsx';

function TaxModal({ row, onClose, onSaved }) {
  const [f, setF] = useState({ ppn_pct: row.ppn_pct, pph_pct: row.pph_pct, description: row.description });
  const { busy, error, run } = useAction();
  const dpp = Math.round(row.total / (1 + Number(f.ppn_pct || 0) / 100));
  const pph = Math.round((dpp * Number(f.pph_pct || 0)) / 100);
  const save = () => run(async () => { await api(`${BOOKS}/pendapatan/${row.id}`, { method: 'PUT', body: { ...f, ppn_pct: Number(f.ppn_pct || 0), pph_pct: Number(f.pph_pct || 0) } }); onSaved(); });
  return (
    <Modal title={`Pajak dan deskripsi ${row.number}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Batal</button><button className="btn btn-primary" disabled={busy} onClick={save}>Simpan</button></>}>
      <ErrorBox error={error} />
      <div className="form-grid">
        <Field label="PPN (%)" hint="Isi 0 bila usaha belum memungut PPN."><input className="input" type="number" min="0" max="100" step="0.1" value={f.ppn_pct} onChange={(e) => setF({ ...f, ppn_pct: e.target.value })} /></Field>
        <Field label="PPh final (%)"><input className="input" type="number" min="0" max="100" step="0.1" value={f.pph_pct} onChange={(e) => setF({ ...f, pph_pct: e.target.value })} /></Field>
        <Field label="Deskripsi" className="full"><textarea className="input" maxLength={500} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      </div>
      <p className="small muted">Total tagihan tetap {rp(row.total)}. PPN dianggap sudah termasuk: DPP {rp(dpp)}, PPN {rp(row.total - dpp)}, PPh final {rp(pph)}.</p>
    </Modal>
  );
}

export default function Revenue() {
  const toast = useToast();
  const [year, setYear] = useYear();
  const [edit, setEdit] = useState(null);
  const { data: d, error, reload } = useLoad(`${BOOKS}/pendapatan?year=${year}`);
  const M = (label, key, manual) => ({ label, key, manual, num: true, render: (r) => num(r[key]) });
  const rows = d ? [...d.rows].reverse() : [];
  const sum = (k) => num(rows.reduce((s, r) => s + r[k], 0));
  return (
    <div className="page page-wide">
      <BooksHead title="Pendapatan Usaha"><YearSelect value={year} onChange={setYear} years={d?.years} /><ExportButton year={year} /><Link className="btn btn-primary" to="/kelola/pesanan/baru"><Icon name="plus" /> Catat pesanan</Link></BooksHead>
      <ErrorBox error={error} />
      {!d ? <Loading /> : (
        <>
          <div className="card"><div className="card-head"><Legend /><span className="small muted">{d.status.completed} lunas, {d.status.in_progress} berjalan</span></div>
            <Sheet rows={rows} empty="Belum ada pesanan tahun ini." total={{ project: 'Total', ...Object.fromEntries(['dpp', 'ppn', 'pph', 'total', 'net', 'dp', 'bill_rest', 'paid', 'remaining'].map((k) => [k, sum(k)])) }}
              foot="Data berasal dari pesanan. Pesanan baru diakui sebagai pendapatan di Laba Rugi setelah statusnya Selesai."
              cols={[{ label: 'Tanggal pesanan', manual: true, render: (r) => dateShort(r.date) }, { label: 'Tenggang waktu', num: true, render: (r) => (r.term_days === null ? '-' : `${r.term_days} hari`) }, { label: 'Jatuh tempo', manual: true, render: (r) => dateShort(r.due_date) }, { label: 'Bulan', render: (r) => MONTHS[Number(r.date.slice(5, 7)) - 1] }, { label: 'Tahun', render: (r) => r.date.slice(0, 4) },
                { label: 'No. pesanan', render: (r) => <Link to={`/kelola/pesanan/${r.id}`}>{r.number}</Link> }, { label: 'Nama pelanggan', key: 'contact', manual: true, width: 130 }, { label: 'Instansi', key: 'company', manual: true, width: 160 }, { label: 'Kota', key: 'city', manual: true },
                { label: 'Pesanan', key: 'project', manual: true, width: 150 }, { label: 'Deskripsi', manual: true, width: 190, render: (r) => r.description }, M('Harga dasar (DPP)', 'dpp'), M('PPN', 'ppn', true), M('PPh final', 'pph', true), { label: 'Nominal pesanan', key: 'total', num: true, render: (r) => <strong>{num(r.total)}</strong> }, M('Pendapatan bersih', 'net'),
                M('Down payment', 'dp', true), M('Tagihan setelah DP', 'bill_rest'), M('Terbayar setelah DP', 'paid'), M('Nominal sisa', 'remaining'),
                { label: 'Progress pembayaran', width: 110, render: (r) => <><div className="bar"><span style={{ width: `${r.progress * 100}%` }} /></div><small>{pctText(r.progress)}</small></> },
                { label: 'Status', render: (r) => <Badge tone={r.status === 'Completed' ? 'ok' : 'warn'}>{r.status}</Badge> }, { label: 'Tahap', key: 'stage' }, { label: 'Tindakan', render: (r) => <span className="row"><button className="btn btn-sm" onClick={() => setEdit(r)}>Pajak</button><Link to={`/kelola/invoice?jenis=jasa&id=${r.id}&tahun=${year}`}>Invoice</Link></span> }]} /></div>
          <div className="page-grid summary-grid">
            {[['Pendapatan per produk', d.per_product], ['Top 10 pesanan terbesar', d.top_projects.slice(0, 10)], ['Pendapatan per bulan', d.per_month.map((amount, i) => ({ label: MONTHS[i], amount })).filter((x) => x.amount)], ['Top 10 client highest purchase', d.top_clients], ['Revenue per kota', d.per_city]]
              .map(([t, items]) => <div key={t} className="card card-pad"><div className="card-title">{t}</div><BarList items={items} /></div>)}
          </div>
        </>
      )}
      {edit && <TaxModal row={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); toast('Data pesanan diperbarui.'); reload(); }} />}
    </div>
  );
}
