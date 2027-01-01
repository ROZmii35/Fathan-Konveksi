import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { ErrorBox, Field, Loading, Modal, useAction, useLoad, useToast } from '../../ui.jsx';
import { BOOKS, BooksHead, Legend, Sheet } from './shared.jsx';

function EditModal({ c, onClose, onSaved }) {
  const [f, setF] = useState({ city: c.city, postal_code: c.postal_code, payment_pref: c.payment_pref, bank_name: c.bank_name });
  const { busy, error, run } = useAction();
  const inp = (k, label, extra) => <Field label={label}><input className="input" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...extra} /></Field>;
  return (
    <Modal title={c.company} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Batal</button><button className="btn btn-primary" disabled={busy} onClick={() => run(async () => { await api(`${BOOKS}/klien/${c.id}`, { method: 'PUT', body: f }); onSaved(); })}>Simpan</button></>}>
      <ErrorBox error={error} />
      <div className="form-grid">{inp('city', 'Kota')}{inp('postal_code', 'Kode pos', { inputMode: 'numeric', maxLength: 10 })}
        <Field label="Pembayaran"><select className="input" value={f.payment_pref} onChange={(e) => setF({ ...f, payment_pref: e.target.value })}><option value="">Belum diisi</option>{[...new Set(['Cash', 'Transfer', 'E-Wallet', 'Kredit', f.payment_pref].filter(Boolean))].map((p) => <option key={p}>{p}</option>)}</select></Field>{inp('bank_name', 'Bank')}</div>
      <p className="small muted">Nama, nomor telepon, dan alamat diubah dari menu <Link to="/kelola/pelanggan">Pelanggan</Link>.</p>
    </Modal>
  );
}

export default function Clients() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const { data, error, reload } = useLoad(`${BOOKS}/klien`);
  const rows = (data || []).filter((c) => `${c.name} ${c.company} ${c.city}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="page page-wide">
      <BooksHead title="Bank Data Klien"><input className="input" style={{ width: 240 }} placeholder="Cari nama, instansi, atau kota" value={q} onChange={(e) => setQ(e.target.value)} /></BooksHead>
      <ErrorBox error={error} />
      {!data ? <Loading /> : <div className="card"><div className="card-head"><Legend /></div><Sheet rows={rows} cols={[
        { label: 'Nama', key: 'name', manual: true, width: 130 }, { label: 'Perusahaan / instansi', key: 'company', manual: true, width: 170 }, { label: 'Email', key: 'email' }, { label: 'No. telepon', key: 'phone', manual: true, width: 130 }, { label: 'Alamat', key: 'address', manual: true, width: 220 },
        { label: 'Kota', key: 'city', manual: true }, { label: 'Kode pos', key: 'postal_code', manual: true }, { label: 'Pembayaran', key: 'payment_pref', manual: true }, { label: 'Bank', key: 'bank_name', manual: true }, { label: 'Tindakan', render: (c) => <button className="btn btn-sm" onClick={() => setEdit(c)}>Lengkapi</button> }]} /></div>}
      {edit && <EditModal c={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); toast('Data klien disimpan.'); reload(); }} />}
    </div>
  );
}
