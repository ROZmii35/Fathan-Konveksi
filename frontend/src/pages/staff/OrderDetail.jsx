import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, download } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Badge, ErrorBox, Field, Icon, Loading, Modal, Swatches, useAction, useColors, useLoad, useToast } from '../../ui.jsx';
import { OrderTracker } from '../../components.jsx';
import { NEXT, STATUS_LABEL, dateLong, dateShort, dateTime, dueText, payBadge, rp, todayISO } from '../../format.js';
import PaymentModal from './PaymentModal.jsx';

function QuoteModal({ order, onClose, onSaved }) {
  const [items, setItems] = useState(order.items.map((i) => ({
    product_id: i.product_id, material: i.material, size: i.size, color: i.color, quantity: i.quantity, unit_price: i.unit_price || '',
  })));
  const [due, setDue] = useState(order.due_date || order.needed_date || '');
  const [notes, setNotes] = useState(order.notes || '');
  const { busy, error, run } = useAction();
  const upd = (i, k, v) => setItems(items.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const total = items.reduce((s, i) => s + Number(i.quantity || 0) * Number(i.unit_price || 0), 0);
  const save = () => run(async () => onSaved(await api(`/orders/${order.id}/quote`, {
    method: 'PUT', body: { items: items.map((i) => ({ ...i, quantity: Number(i.quantity), unit_price: Number(String(i.unit_price).replace(/\D/g, '')) })), due_date: due, notes },
  })));
  return (
    <Modal wide title={order.status === 'pengajuan' ? 'Buat penawaran' : 'Ubah rincian pesanan'} onClose={onClose}
      footer={<><span className="grow">Total <strong>{rp(total)}</strong></span><button className="btn" onClick={onClose}>Batal</button><button className="btn btn-primary" disabled={busy} onClick={save}>Simpan{order.status === 'pengajuan' ? ' dan kirim ke pelanggan' : ''}</button></>}>
      <ErrorBox error={error} />
      <p className="small muted">Pisahkan warna menjadi baris sendiri bila jumlahnya berbeda. Pelanggan akan menyetujui penawaran dari akunnya.</p>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Warna</th><th>Bahan</th><th>Ukuran</th><th>Jumlah</th><th>Harga/pcs</th><th /></tr></thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={i}>
                <td><input className="input" value={it.color} onChange={(e) => upd(i, 'color', e.target.value)} /></td>
                <td><input className="input" value={it.material} onChange={(e) => upd(i, 'material', e.target.value)} /></td>
                <td><input className="input" value={it.size} onChange={(e) => upd(i, 'size', e.target.value)} /></td>
                <td><input className="input" style={{ width: 80 }} inputMode="numeric" value={it.quantity} onChange={(e) => upd(i, 'quantity', e.target.value.replace(/\D/g, ''))} /></td>
                <td><input className="input" style={{ width: 110 }} inputMode="numeric" value={it.unit_price} onChange={(e) => upd(i, 'unit_price', e.target.value.replace(/\D/g, ''))} /></td>
                <td>{items.length > 1 && <button className="icon-btn" aria-label="Hapus baris" onClick={() => setItems(items.filter((_, j) => j !== i))}><Icon name="trash" size={16} /></button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button className="btn btn-sm" onClick={() => setItems([...items, { ...items[0], color: '', quantity: '' }])}><Icon name="plus" size={14} /> Tambah warna</button>
      <div className="form-grid">
        <Field label="Tenggat selesai"><input type="date" className="input" min={todayISO()} value={due} onChange={(e) => setDue(e.target.value)} /></Field>
        <Field label="Catatan produksi" className="full"><textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function NoteModal({ order, onClose, onSaved }) {
  const [note, setNote] = useState(order.update_note || '');
  const { busy, error, run } = useAction();
  return (
    <Modal title="Kabar untuk pelanggan" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Batal</button><button className="btn btn-primary" disabled={busy} onClick={() => run(async () => onSaved(await api(`/orders/${order.id}/note`, { method: 'POST', body: { note } })))}>Kirim kabar</button></>}>
      <ErrorBox error={error} />
      <Field label="Pesan ini tampil di akun pelanggan" hint="Contoh: Jahitan tepi sedang dirapikan, dikemas per 10 pcs.">
        <textarea className="input" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Modal>
  );
}

export default function OrderDetail() {
  const { id } = useParams();
  const { can, user } = useAuth();
  const toast = useToast();
  const colors = useColors();
  const { data: o, error: loadErr, setData } = useLoad(`/orders/${id}`);
  const [modal, setModal] = useState(null);
  const { busy, error, run } = useAction();

  if (loadErr) return <div className="page"><ErrorBox error={loadErr} /></div>;
  if (!o) return <div className="page"><Loading /></div>;
  const next = NEXT[o.status];
  const badge = payBadge(o);
  const editable = ['pengajuan', 'penawaran', 'menunggu_dp', 'pesanan_masuk'].includes(o.status);
  const done = (u, msg) => { setData(u); setModal(null); if (msg) toast(msg); };

  const advance = () => run(async () => done(await api(`/orders/${o.id}/advance`, { method: 'POST', body: { target: next } }), `Pesanan dipindah ke ${STATUS_LABEL[next]}.`));
  const verify = (p, approve) => run(async () => done(await api(`/payments/${p.id}/verify`, { method: 'POST', body: { approve } }), approve ? 'Pembayaran diverifikasi.' : 'Bukti bayar ditolak.'));
  const cancel = () => run(async () => {
    const reason = window.prompt('Alasan pembatalan?');
    if (reason === null) return;
    done(await api(`/orders/${o.id}/cancel`, { method: 'POST', body: { reason } }), 'Pesanan dibatalkan.');
  });

  return (
    <div className="page">
      <Link to="/kelola/produksi" className="auth-back"><Icon name="back" size={16} /> Kembali ke papan produksi</Link>
      <div className="page-head" style={{ marginTop: 10 }}>
        <div>
          <div className="row"><strong>{o.order_number}</strong><Badge tone={o.status === 'dibatalkan' ? 'danger' : o.status === 'pengajuan' ? 'warn' : 'info'}>{o.status_label}</Badge>{o.total > 0 && <Badge tone={badge.tone}>{badge.text}</Badge>}</div>
          <h1 className="display" style={{ marginTop: 6 }}>{o.product} {o.material?.toLowerCase()}</h1>
          <p>{o.customer}{o.contact_name ? `, a.n. ${o.contact_name}` : ''} · dipesan {dateLong(o.order_date)}</p>
        </div>
        <div className="row wrap">
          {o.total > 0 && <button className="btn" onClick={() => run(() => download(`/orders/${o.id}/invoice.pdf`))}><Icon name="download" /> Nota PDF</button>}
          {next && o.status !== 'menunggu_dp' && can('production:write') && <button className="btn btn-primary" disabled={busy} onClick={advance}>{next === 'diserahkan' ? 'Tandai diserahkan' : `Pindah ke ${STATUS_LABEL[next]}`}</button>}
        </div>
      </div>
      <ErrorBox error={error} />
      {o.status === 'pengajuan' && <div className="alert alert-warn" style={{ marginBottom: 16 }}><Icon name="bell" /> Pengajuan dari pelanggan. Tentukan harga dan tenggat lalu kirim penawaran.</div>}
      {o.status === 'penawaran' && <div className="alert alert-info" style={{ marginBottom: 16 }}><Icon name="bell" /> Penawaran sudah dikirim, menunggu persetujuan pelanggan.</div>}

      <div className="page-grid cols-main">
        <div className="stack">
          <div className="card card-pad">
            <div className="row-between"><div className="card-title">Tahap jahitan</div><span className="small muted"><Icon name="calendar" size={14} /> Tenggat {dateLong(o.due_date)}{o.due_date ? `, ${dueText(o.due_date)}` : ''}</span></div>
            {o.status !== 'dibatalkan' && !['pengajuan', 'penawaran'].includes(o.status) && <OrderTracker order={o} />}
            <div className="note-box">
              <div className="row-between"><strong>Kabar dari FMK untuk pelanggan</strong>{(can('production:write') || can('orders:write')) && <button className="link-btn small" onClick={() => setModal('note')}>Perbarui kabar</button>}</div>
              <p>{o.update_note || <span className="muted">Belum ada kabar.</span>}</p>
              {o.update_note_at && <span className="small muted">Diperbarui {o.update_note_by}, {dateTime(o.update_note_at)}</span>}
            </div>
          </div>

          <div className="card">
            <div className="card-head"><h3>Rincian pesanan</h3>{editable && can('orders:write') && <button className="btn btn-sm" onClick={() => setModal('quote')}>{o.status === 'pengajuan' ? 'Buat penawaran' : 'Ubah rincian'}</button>}</div>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Warna</th><th>Bahan</th><th>Ukuran</th><th className="num">Jumlah</th><th className="num">Harga</th><th className="num">Subtotal</th></tr></thead>
                <tbody>
                  {o.items.map((i) => (
                    <tr key={i.id}>
                      <td><span className="row" style={{ gap: 8 }}><Swatches names={i.color} colors={colors} />{i.color}</span></td>
                      <td>{i.material}</td><td>{i.size || '-'}</td><td className="num">{i.quantity} pcs</td><td className="num">{rp(i.unit_price)}</td><td className="num">{rp(i.subtotal)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr><td colSpan={3}><strong>Total</strong></td><td className="num"><strong>{o.quantity} pcs</strong></td><td /><td className="num"><strong>{rp(o.total)}</strong></td></tr></tfoot>
              </table>
            </div>
            <div className="card-pad stack" style={{ paddingTop: 4 }}>
              {o.customer_note && <div><div className="small muted">Catatan pelanggan</div>{o.customer_note}</div>}
              {o.notes && <div><div className="small muted">Catatan produksi</div><span style={{ whiteSpace: 'pre-line' }}>{o.notes}</span></div>}
              {o.needed_date && <div className="small muted">Pelanggan membutuhkan tanggal {dateLong(o.needed_date)}</div>}
              {o.has_attachment && <button className="btn btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => run(() => download(`/orders/${o.id}/attachment`))}><Icon name="file" /> Unduh lampiran desain</button>}
            </div>
          </div>
        </div>

        <div className="side-panel stack">
          <div className="card card-pad stack">
            <div className="card-title">Tagihan</div>
            <div className="list-row"><span>Total harga</span><strong>{rp(o.total)}</strong></div>
            <div className="list-row"><span>Sudah dibayar</span><strong className="ok-text">{rp(o.paid)}</strong></div>
            <div><div className="small muted">Sisa tagihan</div><div className="big-money money">{rp(o.remaining)}</div></div>
            {o.total > 0 && <div className="bar"><span style={{ width: `${Math.min(100, (o.paid / o.total) * 100)}%` }} /></div>}
            {can('payments:write') && o.remaining > 0 && !['pengajuan', 'penawaran', 'dibatalkan'].includes(o.status) && (
              <button className="btn btn-primary btn-block" onClick={() => setModal('pay')}>Catat pembayaran</button>
            )}
          </div>
          <div className="card card-pad">
            <div className="card-title">Riwayat pembayaran</div>
            {o.payments.length === 0 && <div className="small muted">Belum ada pembayaran.</div>}
            {o.payments.map((p) => (
              <div key={p.id} className="list-row">
                <div>
                  <strong>{p.type}</strong> <span className="small muted">{p.method}</span>
                  <div className="small muted">{dateShort(p.date)} {p.status === 'menunggu' && <Badge tone="warn">Menunggu verifikasi</Badge>}{p.status === 'ditolak' && <Badge tone="danger">Ditolak</Badge>}</div>
                  {p.has_proof && can('payments:read') && <button className="link-btn small" onClick={() => run(() => download(`/payments/${p.id}/proof`))}>Lihat bukti</button>}
                  {p.status === 'menunggu' && can('payments:write') && (
                    <div className="row" style={{ marginTop: 6 }}>
                      <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => verify(p, true)}>Verifikasi</button>
                      <button className="btn btn-sm btn-danger" disabled={busy} onClick={() => verify(p, false)}>Tolak</button>
                    </div>
                  )}
                </div>
                <strong className={`money ${p.status !== 'terverifikasi' ? 'muted' : ''}`}>{rp(p.amount)}</strong>
              </div>
            ))}
          </div>
          {o.status !== 'dibatalkan' && !['selesai', 'diserahkan'].includes(o.status) && (user.role === 'owner' || can('orders:write')) && (
            <button className="btn btn-danger" disabled={busy} onClick={cancel}>Batalkan pesanan</button>
          )}
        </div>
      </div>
      {modal === 'pay' && <PaymentModal order={o} onClose={() => setModal(null)} onSaved={(u) => done(u, 'Pembayaran dicatat.')} />}
      {modal === 'quote' && <QuoteModal order={o} onClose={() => setModal(null)} onSaved={(u) => done(u, 'Rincian pesanan disimpan.')} />}
      {modal === 'note' && <NoteModal order={o} onClose={() => setModal(null)} onSaved={(u) => done(u, 'Kabar terkirim ke akun pelanggan.')} />}
    </div>
  );
}
