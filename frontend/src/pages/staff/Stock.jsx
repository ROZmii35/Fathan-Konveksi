import { useState } from 'react';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Badge, ErrorBox, Field, Icon, Loading, Modal, Tabs, useAction, useColors, useLoad, useToast, colorHex } from '../../ui.jsx';
import { dateShort, dateTime } from '../../format.js';

const CAT = { kain: 'Kain', benang: 'Benang', aksesori: 'Aksesori', kemasan: 'Kemasan' };
const fmt = (n) => Number(n).toLocaleString('id-ID');

function MoveModal({ type, materials, onClose, onSaved }) {
  const orders = useLoad('/orders?status=pesanan_masuk,diproses,finishing');
  const [f, setF] = useState({ material_id: '', quantity: '', order_id: '', note: '' });
  const { busy, error, run } = useAction();
  const m = materials.find((x) => String(x.id) === String(f.material_id));
  const save = () => run(async () => {
    await api('/materials/movements', { method: 'POST', body: { material_id: Number(f.material_id), type, quantity: Number(String(f.quantity).replace(',', '.')), order_id: f.order_id ? Number(f.order_id) : null, note: f.note } });
    onSaved();
  });
  return (
    <Modal title={type === 'masuk' ? 'Catat bahan masuk' : 'Catat bahan keluar'} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Batal</button><button className="btn btn-primary" disabled={busy || !f.material_id} onClick={save}>Simpan</button></>}>
      <ErrorBox error={error} />
      <Field label="Bahan">
        <select className="input" value={f.material_id} onChange={(e) => setF({ ...f, material_id: e.target.value })}>
          <option value="">Pilih bahan</option>
          {materials.map((x) => <option key={x.id} value={x.id}>{x.name}{x.color !== '-' ? `, ${x.color}` : ''} (stok {fmt(x.stock)} {x.unit})</option>)}
        </select>
      </Field>
      <Field label={`Jumlah${m ? ` (${m.unit})` : ''}`}><input className="input" inputMode="decimal" value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} /></Field>
      {type === 'keluar' && (
        <Field label="Untuk pesanan" hint="Pemakaian bahan dicatat ke data produksi pesanan.">
          <select className="input" value={f.order_id} onChange={(e) => setF({ ...f, order_id: e.target.value })}>
            <option value="">Tanpa pesanan</option>
            {(orders.data || []).map((o) => <option key={o.id} value={o.id}>{o.order_number} · {o.customer}</option>)}
          </select>
        </Field>
      )}
      <Field label="Keterangan"><input className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder={type === 'masuk' ? 'Dari pemasok' : ''} /></Field>
    </Modal>
  );
}

function MaterialModal({ initial, onClose, onSaved }) {
  const [f, setF] = useState(initial ? { name: initial.name, color: initial.color, category: initial.category, unit: initial.unit, min_stock: initial.min_stock }
    : { name: '', color: '', category: 'kain', unit: 'm', min_stock: '', stock: '' });
  const { busy, error, run } = useAction();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = () => run(async () => {
    await api(initial ? `/materials/${initial.id}` : '/materials', { method: initial ? 'PUT' : 'POST', body: f });
    onSaved();
  });
  return (
    <Modal title={initial ? 'Ubah bahan' : 'Tambah bahan'} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Batal</button><button className="btn btn-primary" disabled={busy} onClick={save}>Simpan</button></>}>
      <ErrorBox error={error} />
      <div className="form-grid">
        <Field label="Nama bahan"><input className="input" value={f.name} onChange={set('name')} /></Field>
        <Field label="Warna"><input className="input" value={f.color} onChange={set('color')} /></Field>
        <Field label="Kelompok"><select className="input" value={f.category} onChange={set('category')}>{Object.entries(CAT).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Satuan"><input className="input" value={f.unit} onChange={set('unit')} placeholder="m, kg, cone, pcs" /></Field>
        <Field label="Batas minimum"><input className="input" inputMode="decimal" value={f.min_stock} onChange={set('min_stock')} /></Field>
        {!initial && <Field label="Stok awal"><input className="input" inputMode="decimal" value={f.stock} onChange={set('stock')} /></Field>}
      </div>
    </Modal>
  );
}

export default function Stock() {
  const { can } = useAuth();
  const toast = useToast();
  const colors = useColors();
  const list = useLoad('/materials');
  const moves = useLoad('/materials/movements?limit=8');
  const [tab, setTab] = useState('all');
  const [modal, setModal] = useState(null);
  const mats = list.data || [];
  const low = mats.filter((m) => m.low);
  const shown = mats.filter((m) => tab === 'all' || m.category === tab);
  const saved = (msg) => { setModal(null); toast(msg); list.reload(); moves.reload(); };
  const write = can('stock:write');

  return (
    <div className="page">
      <div className="page-head">
        <div><h1 className="display">Stok bahan</h1><p>Catat setiap bahan masuk dan keluar. Bahan di bawah batas minimum ditandai supaya bisa dibeli sebelum habis.</p></div>
        {write && (
          <div className="row wrap">
            <button className="btn" onClick={() => setModal({ t: 'new' })}><Icon name="plus" /> Tambah bahan</button>
            <button className="btn" onClick={() => setModal({ t: 'keluar' })}>Catat bahan keluar</button>
            <button className="btn btn-primary" onClick={() => setModal({ t: 'masuk' })}>Catat bahan masuk</button>
          </div>
        )}
      </div>
      <ErrorBox error={list.error} />
      {low.length > 0 && (
        <div className="alert alert-danger" style={{ marginBottom: 18 }}>
          <Icon name="alert" />
          <span><strong>{low.length} bahan di bawah batas minimum.</strong> {low.map((m) => `${m.name}${m.color !== '-' ? ` ${m.color}` : ''}`).join(', ')}.</span>
        </div>
      )}
      <div className="page-grid cols-main">
        <div className="card">
          <div className="card-head">
            <h3>Persediaan</h3>
            <Tabs value={tab} onChange={setTab} items={[{ value: 'all', label: `Semua (${mats.length})` }, ...Object.entries(CAT).map(([k, l]) => ({ value: k, label: `${l} (${mats.filter((m) => m.category === k).length})` }))]} />
          </div>
          {!list.data ? <Loading /> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Bahan</th><th>Warna</th><th className="num">Stok</th><th className="num">Batas min.</th><th style={{ minWidth: 170 }}>Kondisi</th><th>Diperbarui</th>{write && <th />}</tr></thead>
                <tbody>
                  {shown.map((m) => {
                    const scale = Math.max(m.stock, m.min_stock * 2, 1);
                    return (
                      <tr key={m.id}>
                        <td><strong style={{ fontWeight: 600 }}>{m.name}</strong></td>
                        <td><span className="row" style={{ gap: 6 }}>{m.color !== '-' && <span className="swatch" style={{ width: 12, height: 12, background: colorHex(colors, m.color) }} />}{m.color === '-' ? 'Tanpa warna' : m.color}</span></td>
                        <td className={`num ${m.low ? 'danger-text' : ''}`}><strong>{fmt(m.stock)} {m.unit}</strong></td>
                        <td className="num muted">{fmt(m.min_stock)} {m.unit}</td>
                        <td>
                          <div className={`bar ${m.low ? 'amber' : ''}`} style={{ height: 8 }}>
                            <span style={{ width: `${(m.stock / scale) * 100}%`, background: m.low ? 'var(--red)' : undefined }} />
                            <i className="marker" style={{ left: `${(m.min_stock / scale) * 100}%` }} />
                          </div>
                          <div className={`small ${m.low ? 'danger-text' : 'muted'}`} style={{ marginTop: 4 }}>{m.low ? `Di bawah batas, beli ${fmt(m.shortfall)} ${m.unit}` : 'Aman'}</div>
                        </td>
                        <td className="small muted">{dateShort(m.updated_at)}</td>
                        {write && <td><button className="btn btn-sm" onClick={() => setModal({ t: 'edit', m })}>Ubah</button></td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="table-foot">Garis tegak pada batang menandai batas minimum.</div>
            </div>
          )}
        </div>
        <div className="card card-pad side-panel">
          <div className="card-title">Mutasi terakhir</div>
          {(moves.data || []).map((mv) => (
            <div key={mv.id} className="list-row small">
              <div>
                <Badge tone={mv.type === 'masuk' ? 'ok' : 'warn'}>{mv.type === 'masuk' ? 'Masuk' : 'Keluar'}</Badge>{' '}
                <strong>{mv.name}{mv.color !== '-' ? ` ${mv.color}` : ''}, {fmt(mv.quantity)} {mv.unit}</strong>
                <div className="muted">{mv.order_number ? `Untuk ${mv.order_number}` : mv.note || 'Tanpa keterangan'}, {dateTime(mv.created_at)}, dicatat {mv.by?.split(' ')[0] || '-'}</div>
              </div>
            </div>
          ))}
          {moves.data?.length === 0 && <div className="empty">Belum ada mutasi.</div>}
        </div>
      </div>
      {(modal?.t === 'masuk' || modal?.t === 'keluar') && <MoveModal type={modal.t} materials={mats} onClose={() => setModal(null)} onSaved={() => saved('Mutasi stok dicatat.')} />}
      {modal?.t === 'new' && <MaterialModal onClose={() => setModal(null)} onSaved={() => saved('Bahan ditambahkan.')} />}
      {modal?.t === 'edit' && <MaterialModal initial={modal.m} onClose={() => setModal(null)} onSaved={() => saved('Bahan diperbarui.')} />}
    </div>
  );
}
