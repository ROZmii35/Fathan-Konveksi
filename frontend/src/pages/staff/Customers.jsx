import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Badge, ErrorBox, Icon, Loading, useAction, useLoad, useToast, waLink } from '../../ui.jsx';
import { dateLong, dateShort, dateTime, rp } from '../../format.js';
import { CustomerModal } from './OrderNew.jsx';

function Detail({ id, onEdit }) {
  const { can } = useAuth();
  const toast = useToast();
  const d = useLoad(`/customers/${id}`);
  const [note, setNote] = useState('');
  const { busy, error, run } = useAction();
  if (!d.data) return <div className="card card-pad"><Loading /></div>;
  const c = d.data;
  const addNote = () => run(async () => {
    await api(`/customers/${id}/interactions`, { method: 'POST', body: { description: note } });
    setNote(''); toast('Catatan disimpan.'); d.reload();
  });
  return (
    <div className="card card-pad stack side-panel">
      <div className="small muted">Pelanggan sejak {dateLong(c.created_at)}</div>
      <h2 className="display">{c.name}</h2>
      <dl className="kv">
        <dt>Kontak</dt><dd>{c.contact_name || '-'}</dd>
        <dt>WhatsApp</dt><dd>{c.phone || '-'}</dd>
        <dt>Alamat kirim</dt><dd>{c.address || '-'}</dd>
        <dt>Akun</dt><dd>{c.has_account ? 'Punya akun pelanggan' : 'Belum punya akun'}</dd>
      </dl>
      {!c.contact_visible && <div className="alert alert-info small"><Icon name="eye" /> Kontak disamarkan. Hanya admin bertugas Pelanggan/Pesanan yang bisa melihat lengkap.</div>}
      <div className="row wrap">
        {can('orders:write') && <Link className="btn btn-primary btn-sm" to={`/kelola/pesanan/baru?customer=${c.id}`}>Catat pesanan</Link>}
        {c.phone_raw && <a className="btn btn-sm" href={waLink(c.phone_raw)} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" /> Kirim pesan WhatsApp</a>}
        {can('customers:write') && <button className="btn btn-sm" onClick={() => onEdit(c)}>Ubah data</button>}
      </div>
      <div>
        <div className="card-title">Riwayat pesanan</div>
        {c.orders_list.length === 0 && <div className="small muted">Belum ada pesanan.</div>}
        {c.orders_list.map((o) => (
          <Link key={o.id} to={`/kelola/pesanan/${o.id}`} className="list-row small" style={{ textDecoration: 'none', color: 'inherit' }}>
            <span><strong>{o.order_number}</strong> <span className="muted">{dateShort(o.order_date)}</span><br />{o.product} {o.material?.toLowerCase()}, {o.quantity} pcs, {o.items[0]?.color}</span>
            <span className="right">{o.status_label}<br />{o.remaining > 0 ? <span className="warn-text">Sisa {rp(o.remaining)}</span> : o.total > 0 ? <span className="ok-text">Lunas</span> : ''}</span>
          </Link>
        ))}
      </div>
      <div>
        <div className="card-title">Catatan interaksi</div>
        {can('customers:write') && (
          <div className="row" style={{ marginBottom: 8 }}>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: minta contoh kain warna Sage" />
            <button className="btn btn-sm" disabled={busy || !note.trim()} onClick={addNote}>Simpan</button>
          </div>
        )}
        <ErrorBox error={error} />
        {c.interactions.map((i) => <div key={i.id} className="list-row small"><span>{i.description}</span><span className="muted right" style={{ whiteSpace: 'nowrap' }}>{dateTime(i.interaction_date)}<br />{i.by}</span></div>)}
      </div>
    </div>
  );
}

export default function Customers() {
  const { can } = useAuth();
  const toast = useToast();
  const list = useLoad('/customers');
  const [sel, setSel] = useState(null);
  const [q, setQ] = useState('');
  const [modal, setModal] = useState(null);
  const [key, setKey] = useState(0);
  const rows = useMemo(() => (list.data || []).filter((c) => !q || `${c.name} ${c.contact_name}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => String(b.last_order || '').localeCompare(String(a.last_order || ''))), [list.data, q]);

  return (
    <div className="page">
      <div className="page-head">
        <div><h1 className="display">Pelanggan</h1><p>Kontak dan riwayat pesanan setiap pelanggan, termasuk yang belum punya akun.</p></div>
        <div className="row">
          <input className="input" style={{ width: 220 }} placeholder="Cari pelanggan" value={q} onChange={(e) => setQ(e.target.value)} />
          {can('customers:write') && <button className="btn btn-primary" onClick={() => setModal({})}><Icon name="plus" /> Tambah pelanggan</button>}
        </div>
      </div>
      <ErrorBox error={list.error} />
      <div className="page-grid cols-main">
        <div className="card">
          {!list.data ? <Loading /> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Pelanggan</th><th className="num">Pesanan</th><th className="num">Total belanja</th><th>Terakhir pesan</th></tr></thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c.id} className="clickable" onClick={() => setSel(c.id)} style={sel === c.id ? { background: 'var(--green-50)' } : undefined}>
                      <td><strong>{c.name}</strong> {!c.has_account && <Badge tone="muted">Tanpa akun</Badge>}<div className="small muted">{c.contact_name}{c.phone ? `, ${c.phone}` : ''}</div></td>
                      <td className="num">{c.orders}</td>
                      <td className="num">{rp(c.spent)}</td>
                      <td>{c.last_order ? dateLong(c.last_order) : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {sel ? <Detail key={`${sel}-${key}`} id={sel} onEdit={(c) => setModal({ id: c.id, name: c.name, contact_name: c.contact_name, phone: c.phone_raw || '', address: c.address, customer_type: c.customer_type })} />
          : <div className="card card-pad empty">Pilih pelanggan untuk melihat kontak dan riwayat pesanan.</div>}
      </div>
      {modal && <CustomerModal initial={modal.id ? modal : null} onClose={() => setModal(null)} onSaved={(id) => { setModal(null); toast('Data pelanggan disimpan.'); list.reload(); setSel(id); setKey((k) => k + 1); }} />}
    </div>
  );
}
