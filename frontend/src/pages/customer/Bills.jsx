import { useState } from 'react';
import { download } from '../../api.js';
import { Badge, ErrorBox, Icon, Loading, useAction, useLoad, useToast } from '../../ui.jsx';
import { rp, dateShort } from '../../format.js';
import { ProofModal } from './MyOrders.jsx';

export default function Bills() {
  const toast = useToast();
  const list = useLoad('/orders');
  const [proof, setProof] = useState(null);
  const { error, run } = useAction();
  if (!list.data) return list.error ? <ErrorBox error={list.error} /> : <Loading />;
  const bills = list.data.filter((o) => o.total > 0 && o.status !== 'dibatalkan');
  const outstanding = bills.reduce((s, o) => s + o.remaining, 0);

  return (
    <div>
      <div className="page-head">
        <div><h1 className="display">Tagihan</h1><p>Total sisa tagihan Anda <strong>{rp(outstanding)}</strong> dari {bills.filter((b) => b.remaining > 0).length} pesanan.</p></div>
      </div>
      <ErrorBox error={error} />
      <div className="card">
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Pesanan</th><th className="num">Total</th><th className="num">Dibayar</th><th className="num">Sisa</th><th>Pembayaran</th><th /></tr></thead>
            <tbody>
              {bills.map((o) => (
                <tr key={o.id}>
                  <td><strong>{o.order_number}</strong><div className="small muted">{o.product}, {o.quantity} pcs · {o.status_label}</div></td>
                  <td className="num">{rp(o.total)}</td>
                  <td className="num ok-text">{rp(o.paid)}</td>
                  <td className="num">{o.remaining ? <strong className="warn-text">{rp(o.remaining)}</strong> : <Badge tone="ok">Lunas</Badge>}</td>
                  <td className="small">{o.payments.map((p) => <div key={p.id}>{p.type} {rp(p.amount)} · {dateShort(p.date)} {p.status !== 'terverifikasi' && <Badge tone={p.status === 'menunggu' ? 'warn' : 'danger'}>{p.status}</Badge>}</div>)}</td>
                  <td className="right" style={{ whiteSpace: 'nowrap' }}>
                    {o.remaining > 0 && <button className="btn btn-sm btn-primary" onClick={() => setProof(o)}><Icon name="upload" size={14} /> Bayar</button>}{' '}
                    <button className="btn btn-sm" onClick={() => run(() => download(`/orders/${o.id}/invoice.pdf`))}><Icon name="download" size={14} /> Nota</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {bills.length === 0 && <div className="empty">Belum ada tagihan.</div>}
        </div>
      </div>
      {proof && <ProofModal order={proof} onClose={() => setProof(null)} onSaved={() => { setProof(null); toast('Bukti transfer terkirim.'); list.reload(); }} />}
    </div>
  );
}
