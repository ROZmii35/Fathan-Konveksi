import { useState } from 'react';
import { api } from '../../api.js';
import { ErrorBox, Field, Modal, useAction } from '../../ui.jsx';
import { rp, todayISO } from '../../format.js';

export default function PaymentModal({ order, onClose, onSaved }) {
  const first = order.paid === 0;
  const [f, setF] = useState({
    amount: String(first ? Math.round(order.total * 0.5) : order.remaining),
    type: first ? 'Uang muka' : 'Pelunasan', method: 'Transfer bank', date: todayISO(),
  });
  const [file, setFile] = useState(null);
  const { busy, error, run } = useAction();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = () => run(async () => {
    const form = new FormData();
    form.append('amount', String(f.amount).replace(/\D/g, ''));
    form.append('type', f.type);
    form.append('method', f.method);
    form.append('date', f.date);
    if (file) form.append('proof', file);
    onSaved(await api(`/orders/${order.id}/payments`, { method: 'POST', form }));
  });
  return (
    <Modal title={`Catat pembayaran ${order.order_number}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Batal</button><button className="btn btn-primary" disabled={busy} onClick={save}>Simpan pembayaran</button></>}>
      <ErrorBox error={error} />
      <div className="list-row"><span>Total pesanan</span><strong>{rp(order.total)}</strong></div>
      <div className="list-row"><span>Sudah dibayar</span><strong>{rp(order.paid)}</strong></div>
      <div className="list-row"><span>Sisa tagihan</span><strong className="warn-text">{rp(order.remaining)}</strong></div>
      <div className="chips">
        {first && [30, 50].map((p) => <button key={p} className="chip" onClick={() => setF({ ...f, type: 'Uang muka', amount: String(Math.round((order.total * p) / 100)) })}>DP {p}%</button>)}
        <button className="chip" onClick={() => setF({ ...f, type: 'Pelunasan', amount: String(order.remaining) })}>Lunasi</button>
      </div>
      <div className="form-grid">
        <Field label="Nominal"><div className="input-prefix">Rp<input className="input" inputMode="numeric" value={f.amount} onChange={set('amount')} /></div></Field>
        <Field label="Jenis">
          <select className="input" value={f.type} onChange={set('type')}><option>Uang muka</option><option>Cicilan</option><option>Pelunasan</option></select>
        </Field>
        <Field label="Metode">
          <select className="input" value={f.method} onChange={set('method')}><option>Transfer bank</option><option>Tunai</option><option>QRIS</option></select>
        </Field>
        <Field label="Tanggal bayar"><input type="date" className="input" max={todayISO()} value={f.date} onChange={set('date')} /></Field>
        <Field label="Bukti bayar (opsional)" hint="JPG, PNG, atau PDF, maksimal 5 MB. Disimpan terenkripsi." className="full">
          <input type="file" className="input" accept="image/jpeg,image/png,application/pdf" onChange={(e) => setFile(e.target.files[0] || null)} />
        </Field>
      </div>
    </Modal>
  );
}
