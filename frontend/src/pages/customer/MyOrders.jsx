import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, download } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Badge, ErrorBox, Field, Icon, Loading, Modal, useAction, useColors, useLoad, useToast, colorHex, waLink } from '../../ui.jsx';
import { OrderTracker } from '../../components.jsx';
import { rp, dateLong, dateShort, dateTime, dueText } from '../../format.js';

export function ProofModal({ order, onClose, onSaved }) {
  const [amount, setAmount] = useState(String(order.remaining));
  const [file, setFile] = useState(null);
  const { busy, error, run } = useAction();
  const save = () => run(async () => {
    const form = new FormData();
    form.append('amount', amount.replace(/\D/g, ''));
    if (file) form.append('proof', file);
    onSaved(await api(`/orders/${order.id}/payments/proof`, { method: 'POST', form }));
  });
  return (
    <Modal title="Kirim bukti transfer" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Batal</button><button className="btn btn-primary" disabled={busy || !file} onClick={save}>Kirim</button></>}>
      <ErrorBox error={error} />
      <p className="muted">Pesanan {order.order_number}. Sisa tagihan {rp(order.remaining)}. Admin akan memeriksa dan memverifikasi pembayaran Anda.</p>
      <Field label="Nominal yang ditransfer"><div className="input-prefix">Rp<input className="input" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} /></div></Field>
      <Field label="Foto atau PDF bukti transfer" hint="JPG, PNG, atau PDF, maksimal 5 MB. Disimpan terenkripsi.">
        <input type="file" className="input" accept="image/jpeg,image/png,application/pdf" onChange={(e) => setFile(e.target.files[0] || null)} />
      </Field>
    </Modal>
  );
}

export default function MyOrders() {
  const { user } = useAuth();
  const toast = useToast();
  const colors = useColors();
  const list = useLoad('/orders');
  const biz = useLoad('/public/business');
  const [sel, setSel] = useState(null);
  const [proof, setProof] = useState(false);
  const { busy, error, run } = useAction();
  if (!list.data) return list.error ? <ErrorBox error={list.error} /> : <Loading />;

  const orders = list.data;
  const active = orders.filter((o) => !['diserahkan', 'dibatalkan'].includes(o.status));
  const finished = orders.filter((o) => o.status === 'diserahkan');
  const o = active.find((x) => x.id === sel) || active[0];
  const org = o?.customer || orders[0]?.customer || user.name;
  const replace = (u) => list.setData((d) => d.map((x) => (x.id === u.id ? u : x)));
  const accept = () => run(async () => { replace(await api(`/orders/${o.id}/accept`, { method: 'POST' })); toast('Penawaran disetujui. Silakan bayar uang muka.'); });
  const cancel = () => run(async () => {
    if (!window.confirm('Batalkan pengajuan ini?')) return;
    replace(await api(`/orders/${o.id}/cancel`, { method: 'POST', body: { reason: 'Dibatalkan pelanggan' } }));
    toast('Pengajuan dibatalkan.');
  });

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="display">Pesanan Anda</h1>
          <p>{org}. {active.length ? `${active.length} pesanan sedang dikerjakan.` : 'Belum ada pesanan berjalan.'}</p>
        </div>
        <Link to="/akun/ajukan" className="btn btn-primary btn-lg"><Icon name="plus" /> Ajukan pesanan baru</Link>
      </div>
      <ErrorBox error={error} />

      {active.length > 0 && (
        <div className="order-tabs" role="tablist">
          {active.map((x) => (
            <button key={x.id} role="tab" aria-selected={x.id === o.id} className={`order-tab ${x.id === o.id ? 'active' : ''}`} onClick={() => setSel(x.id)}>
              <strong>{x.order_number}</strong><span>{x.product}, {x.status_label}</span>
            </button>
          ))}
        </div>
      )}

      {o ? (
        <div className="page-grid cols-main" style={{ marginBottom: 20 }}>
          <div className="card card-pad">
            <div className="row-between small"><strong>{o.order_number}</strong><span className="muted"><Icon name="calendar" size={14} /> {o.due_date ? `Tenggat ${dateLong(o.due_date)}, ${dueText(o.due_date)}` : o.needed_date ? `Dibutuhkan ${dateLong(o.needed_date)}` : ''}</span></div>
            <h2 className="display" style={{ fontSize: 30, marginTop: 8 }}>{o.product} {o.material?.toLowerCase()}</h2>
            <div className="row muted" style={{ gap: 8, marginTop: 4 }}>
              <span className="swatch" style={{ width: 12, height: 12, background: colorHex(colors, o.items[0]?.color?.split(',')[0]) }} />
              {o.quantity} pcs, warna {o.items.map((i) => i.color).join(', ')}{o.size ? `, ukuran ${o.size}` : ''}
            </div>
            {o.status === 'pengajuan' && <div className="alert alert-info" style={{ marginTop: 18 }}><Icon name="bell" /> Pengajuan terkirim. Admin FMK sedang menghitung harga dan tenggat, kabar akan muncul di sini dan lewat WhatsApp.</div>}
            {o.status === 'penawaran' && (
              <div className="alert alert-warn" style={{ marginTop: 18, flexDirection: 'column' }}>
                <strong>Penawaran dari FMK: {rp(o.total)} ({rp(o.items[0]?.unit_price)}/pcs), selesai {dateLong(o.due_date)}.</strong>
                {o.notes && <span>{o.notes}</span>}
                <div className="row"><button className="btn btn-primary btn-sm" disabled={busy} onClick={accept}>Setujui penawaran</button><button className="btn btn-sm" disabled={busy} onClick={cancel}>Batalkan</button></div>
              </div>
            )}
            {o.status === 'menunggu_dp' && <div className="alert alert-warn" style={{ marginTop: 18 }}><Icon name="alert" /> Pesanan mulai dijahit setelah uang muka diterima. Kirim bukti transfer di samping.</div>}
            {!['pengajuan', 'penawaran'].includes(o.status) && <OrderTracker order={o} />}
            <div className="note-box">
              <strong>Kabar dari FMK</strong>
              <p>{o.update_note || 'Belum ada kabar terbaru.'}</p>
              {o.update_note_at && <span className="small muted">Diperbarui {o.update_note_by}, {dateTime(o.update_note_at)}</span>}
            </div>
          </div>
          <div className="card card-pad stack">
            <div className="card-title">Tagihan pesanan ini</div>
            <div className="list-row"><span>Total harga</span><strong>{o.total ? rp(o.total) : 'Menunggu penawaran'}</strong></div>
            {o.payments.filter((p) => p.status === 'terverifikasi').map((p) => <div key={p.id} className="list-row"><span>{p.type}, dibayar {dateShort(p.date)}</span><strong>{rp(p.amount)}</strong></div>)}
            {o.payments.filter((p) => p.status === 'menunggu').map((p) => <div key={p.id} className="list-row"><span>{p.type} <Badge tone="warn">Diperiksa admin</Badge></span><span className="muted">{rp(p.amount)}</span></div>)}
            <div><div className="small muted">Sisa tagihan</div><div className="big-money money">{rp(o.remaining)}</div></div>
            {o.total > 0 && <><div className="bar"><span style={{ width: `${Math.min(100, (o.paid / o.total) * 100)}%` }} /></div><div className="small muted">{Math.round((o.paid / o.total) * 100)}% sudah dibayar. Dilunasi saat serah terima.</div></>}
            <div style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }}><strong className="small">Transfer ke</strong><div className="small">{biz.data?.bank}</div></div>
            {o.remaining > 0 && !['pengajuan', 'penawaran'].includes(o.status) && <button className="btn btn-primary btn-block" onClick={() => setProof(true)}><Icon name="upload" /> Kirim bukti transfer</button>}
            {o.total > 0 && <button className="btn btn-block" onClick={() => run(() => download(`/orders/${o.id}/invoice.pdf`))}><Icon name="download" /> Unduh nota</button>}
          </div>
        </div>
      ) : (
        <div className="card card-pad empty">Belum ada pesanan berjalan. <Link to="/akun/ajukan">Ajukan pesanan pertama Anda.</Link></div>
      )}

      {finished.length > 0 && (
        <div className="card">
          <div className="card-head"><h3>Pesanan yang sudah selesai</h3></div>
          {finished.map((x) => (
            <div key={x.id} className="row-between" style={{ padding: '12px 22px', borderBottom: '1px solid var(--line)' }}>
              <div className="row">
                <span className="swatch" style={{ width: 28, height: 28, borderRadius: 4, background: colorHex(colors, x.items[0]?.color) }} />
                <div><strong>{x.product} {x.material?.toLowerCase()}, {x.quantity} pcs, {x.items.map((i) => i.color).join(', ')}</strong><div className="small muted">{x.order_number}, diserahkan {dateLong(x.production?.handover_date)}</div></div>
              </div>
              <div className="row">{x.remaining === 0 ? <span className="ok-text small">Lunas</span> : <span className="warn-text small">Sisa {rp(x.remaining)}</span>}<Link className="btn btn-sm" to={`/akun/ajukan?product=${x.items[0]?.product_id || ''}`}>Pesan lagi</Link></div>
            </div>
          ))}
        </div>
      )}
      {biz.data?.whatsapp && <p className="small muted" style={{ marginTop: 18 }}>Ada pertanyaan soal pesanan? <a href={waLink(biz.data.whatsapp, o ? `Halo admin FMK, saya mau tanya pesanan ${o.order_number}` : '')} target="_blank" rel="noopener noreferrer">Chat admin di WhatsApp</a></p>}
      {proof && <ProofModal order={o} onClose={() => setProof(false)} onSaved={(u) => { setProof(false); replace(u); toast('Bukti transfer terkirim, menunggu verifikasi admin.'); }} />}
    </div>
  );
}
