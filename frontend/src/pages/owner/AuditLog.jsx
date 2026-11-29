import { useState } from 'react';
import { api } from '../../api.js';
import { Badge, ErrorBox, Icon, Loading, useAction, useLoad } from '../../ui.jsx';
import { dateTime } from '../../format.js';

export default function AuditLog() {
  const [page, setPage] = useState(1);
  const [outcome, setOutcome] = useState('');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const logs = useLoad(`/audit-logs?page=${page}&outcome=${outcome}&q=${encodeURIComponent(query)}`);
  const [check, setCheck] = useState(null);
  const { busy, error, run } = useAction();
  const d = logs.data;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="display">Audit trail</h1>
          <p>Catatan semua aktivitas penting: masuk/keluar, perubahan pesanan, pembayaran, stok, keuangan, dan akses yang ditolak.</p>
        </div>
        <button className="btn btn-primary" disabled={busy} onClick={() => run(async () => { setCheck(await api('/audit-logs/verify')); logs.reload(); })}>
          <Icon name="shield" /> Verifikasi integritas log
        </button>
      </div>
      <ErrorBox error={error || logs.error} />
      {check && (
        <div className={`alert ${check.valid ? 'alert-ok' : 'alert-danger'}`} style={{ marginBottom: 16 }}>
          <Icon name={check.valid ? 'check' : 'alert'} />
          {check.valid
            ? `Rantai hash utuh: ${check.total} entri terverifikasi, tidak ada yang diubah atau dihapus.`
            : `PERINGATAN: rantai hash rusak di entri #${check.brokenAt}. Log kemungkinan telah dimanipulasi langsung di database.`}
        </div>
      )}
      <div className="card">
        <div className="card-head">
          <form className="row wrap" onSubmit={(e) => { e.preventDefault(); setPage(1); setQuery(q); }}>
            <input className="input" style={{ width: 260 }} placeholder="Cari aktor atau keterangan" value={q} onChange={(e) => setQ(e.target.value)} />
            <select className="input" style={{ width: 160 }} value={outcome} onChange={(e) => { setPage(1); setOutcome(e.target.value); }} aria-label="Hasil">
              <option value="">Semua hasil</option><option value="success">Berhasil</option><option value="denied">Ditolak</option><option value="failure">Gagal</option>
            </select>
            <button className="btn">Cari</button>
          </form>
          {d && <span className="small muted">{d.total} entri</span>}
        </div>
        {!d ? <Loading /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>#</th><th>Waktu</th><th>Aktor</th><th>Aksi</th><th>Keterangan</th><th>Hasil</th><th>IP</th><th>Hash</th></tr></thead>
              <tbody>
                {d.rows.map((r) => (
                  <tr key={r.id}>
                    <td className="muted">{r.id}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{dateTime(r.created_at)}</td>
                    <td>{r.actor}</td>
                    <td><code className="small">{r.action}</code></td>
                    <td style={{ maxWidth: 360 }}>{r.description}{r.entity && <div className="small muted">{r.entity} #{r.entity_id}</div>}</td>
                    <td>{r.outcome === 'success' ? <Badge tone="ok">Berhasil</Badge> : r.outcome === 'denied' ? <Badge tone="danger">Ditolak</Badge> : <Badge tone="warn">Gagal</Badge>}</td>
                    <td className="small muted">{r.ip}</td>
                    <td className="audit-hash" title={`prev ${r.prev_hash}\nhash ${r.hash}`}>{r.hash.slice(0, 10)}…</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {d && (
          <div className="row-between table-foot">
            <span>Halaman {d.page} dari {Math.max(1, Math.ceil(d.total / d.size))}</span>
            <div className="row">
              <button className="btn btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Sebelumnya</button>
              <button className="btn btn-sm" disabled={page * d.size >= d.total} onClick={() => setPage(page + 1)}>Berikutnya</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
