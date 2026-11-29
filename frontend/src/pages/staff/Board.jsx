import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Badge, ErrorBox, Icon, Loading, Swatches, useAction, useColors, useLoad, useToast } from '../../ui.jsx';
import { NEXT, STATUS_LABEL, dateShort, dueText, daysLeft, payBadge, rp } from '../../format.js';
import PaymentModal from './PaymentModal.jsx';

const COLS = [
  { key: 'masuk', label: 'Pesanan masuk', statuses: ['menunggu_dp', 'pesanan_masuk'] },
  { key: 'diproses', label: 'Diproses', statuses: ['diproses'] },
  { key: 'finishing', label: 'Finishing', statuses: ['finishing'] },
  { key: 'selesai', label: 'Selesai', statuses: ['selesai'] },
  { key: 'diserahkan', label: 'Diserahkan minggu ini', statuses: ['diserahkan'] },
];

function OrderCard({ o, colors, canStage, canPay, onAdvance, onPay }) {
  const badge = payBadge(o);
  const next = NEXT[o.status];
  const late = o.due_date && daysLeft(o.due_date) < 0 && !['selesai', 'diserahkan'].includes(o.status);
  return (
    <div className="ocard">
      <Link to={`/kelola/pesanan/${o.id}`} style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
        <div className="row-between"><span className="ocard-no">{o.order_number}</span><Badge tone={badge.tone}>{badge.text}</Badge></div>
        <div className="ocard-name">{o.customer}</div>
        <div className="ocard-meta">{o.product}{o.material ? ` ${o.material.toLowerCase()}` : ''}, {o.quantity} pcs</div>
        <div className="row" style={{ marginTop: 6, gap: 6 }}><Swatches names={o.items.map((i) => i.color).join(',')} colors={colors} /><span className="small muted">{o.items.length > 1 ? `${o.items.length} warna` : o.items[0]?.color}</span></div>
        <div className={`small ${late ? 'late' : 'muted'}`} style={{ marginTop: 6 }}>
          {o.status === 'diserahkan' ? `Diserahkan ${dateShort(o.production?.handover_date)}` : <>{late && <Icon name="alert" size={13} />} Tenggat {dateShort(o.due_date)}, {dueText(o.due_date)}</>}
        </div>
        {o.pending_payments > 0 && <div className="small warn-text" style={{ marginTop: 4 }}>{o.pending_payments} bukti transfer menunggu verifikasi</div>}
      </Link>
      <div className="ocard-foot">
        {o.status === 'menunggu_dp'
          ? canPay && <button className="btn btn-yellow btn-sm btn-block" onClick={onPay}>Catat DP</button>
          : next && canStage && <button className="btn btn-sm btn-block" onClick={() => onAdvance(next)}>{next === 'diserahkan' ? 'Tandai diserahkan' : `Pindah ke ${STATUS_LABEL[next]}`}</button>}
      </div>
    </div>
  );
}

export default function Board() {
  const { can } = useAuth();
  const toast = useToast();
  const colors = useColors();
  const orders = useLoad('/orders');
  const pending = useLoad(can('payments:read') ? '/payments/pending' : null);
  const [q, setQ] = useState('');
  const [pay, setPay] = useState(null);
  const { error, run } = useAction();

  const list = useMemo(() => (orders.data || []).filter((o) => !q || `${o.order_number} ${o.customer}`.toLowerCase().includes(q.toLowerCase())), [orders.data, q]);
  const requests = list.filter((o) => ['pengajuan', 'penawaran'].includes(o.status));
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const inCol = (c) => list.filter((o) => c.statuses.includes(o.status) && (c.key !== 'diserahkan' || (o.production?.handover_date || '') >= weekAgo));
  const running = list.filter((o) => ['menunggu_dp', 'pesanan_masuk', 'diproses', 'finishing', 'selesai'].includes(o.status)).length;

  const advance = (o, target) => run(async () => {
    const updated = await api(`/orders/${o.id}/advance`, { method: 'POST', body: { target } });
    orders.setData((d) => d.map((x) => (x.id === o.id ? updated : x)));
    toast(`${o.order_number} dipindah ke ${STATUS_LABEL[target]}.${target === 'selesai' ? ' Pemasukan tercatat otomatis.' : ''}`);
  });

  return (
    <div className="page" style={{ maxWidth: 'none' }}>
      <div className="page-head">
        <div>
          <h1 className="display">Papan produksi</h1>
          <p>{running} pesanan berjalan. Perbarui status setiap kali tahap jahitan berubah, pelanggan langsung melihatnya di akun mereka.</p>
        </div>
        <div className="row">
          <input className="input" style={{ width: 240 }} placeholder="Cari pesanan atau pelanggan" value={q} onChange={(e) => setQ(e.target.value)} />
          {can('orders:write') && <Link className="btn btn-primary" to="/kelola/pesanan/baru"><Icon name="plus" /> Catat pesanan</Link>}
        </div>
      </div>
      <ErrorBox error={error || orders.error} />

      {(requests.length > 0 || pending.data?.length > 0) && (
        <div className="page-grid cols-2" style={{ marginBottom: 20 }}>
          {requests.length > 0 && (
            <div className="card card-pad">
              <div className="card-title">Pengajuan pelanggan ({requests.length})</div>
              {requests.map((o) => (
                <Link key={o.id} to={`/kelola/pesanan/${o.id}`} className="list-row" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <span><strong>{o.customer}</strong><br /><span className="small muted">{o.order_number} · {o.product}, {o.quantity} pcs, {o.items[0]?.color}</span></span>
                  <Badge tone={o.status === 'pengajuan' ? 'warn' : 'info'}>{o.status === 'pengajuan' ? 'Perlu penawaran' : 'Menunggu persetujuan'}</Badge>
                </Link>
              ))}
            </div>
          )}
          {pending.data?.length > 0 && (
            <div className="card card-pad">
              <div className="card-title">Bukti transfer menunggu verifikasi ({pending.data.length})</div>
              {pending.data.map((p) => (
                <Link key={p.id} to={`/kelola/pesanan/${p.order_id}`} className="list-row" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <span><strong>{p.customer}</strong><br /><span className="small muted">{p.order_number} · {p.type}, {dateShort(p.date)}</span></span>
                  <strong className="money">{rp(p.amount)}</strong>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {!orders.data ? <Loading /> : (
        <div className="board">
          {COLS.map((c, i) => {
            const items = inCol(c);
            return (
              <section key={c.key} className="col" aria-label={c.label}>
                <div className="col-head"><span className="col-num">{i + 1}</span>{c.label}<span className="col-count">{items.length}</span></div>
                {items.map((o) => (
                  <OrderCard key={o.id} o={o} colors={colors} canStage={can('production:write')} canPay={can('payments:write')}
                    onAdvance={(t) => advance(o, t)} onPay={() => setPay(o)} />
                ))}
                {items.length === 0 && <div className="small muted" style={{ padding: 8 }}>Kosong</div>}
              </section>
            );
          })}
        </div>
      )}
      {pay && <PaymentModal order={pay} onClose={() => setPay(null)} onSaved={(u) => { setPay(null); orders.setData((d) => d.map((x) => (x.id === u.id ? u : x))); toast('Pembayaran dicatat.'); }} />}
    </div>
  );
}
