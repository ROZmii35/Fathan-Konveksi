import { useState } from 'react';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Badge, ErrorBox, Field, Icon, Loading, Modal, useAction, useLoad, useToast } from '../../ui.jsx';
import { rp } from '../../format.js';

function ProductModal({ initial, categories, onClose, onSaved }) {
  const [f, setF] = useState(initial ? { ...initial, materials: initial.materials.join(', '), sizes: initial.sizes.join(', ') }
    : { name: '', category_id: categories[0]?.id || '', description: '', materials: '', typical_use: '', sizes: '', selling_price: '', is_active: true });
  const { busy, error, run } = useAction();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const split = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
  const save = () => run(async () => {
    const body = {
      name: f.name, category_id: f.category_id ? Number(f.category_id) : null, description: f.description, materials: split(f.materials),
      typical_use: f.typical_use, sizes: split(f.sizes), selling_price: Number(String(f.selling_price).replace(/\D/g, '')) || 0, is_active: f.is_active,
    };
    await api(initial ? `/products/${initial.id}` : '/products', { method: initial ? 'PUT' : 'POST', body });
    onSaved();
  });
  return (
    <Modal title={initial ? 'Ubah produk' : 'Tambah produk'} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Batal</button><button className="btn btn-primary" disabled={busy} onClick={save}>Simpan</button></>}>
      <ErrorBox error={error} />
      <div className="form-grid">
        <Field label="Nama produk"><input className="input" value={f.name} onChange={set('name')} /></Field>
        <Field label="Kategori"><select className="input" value={f.category_id || ''} onChange={set('category_id')}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Deskripsi singkat" className="full"><input className="input" value={f.description} onChange={set('description')} /></Field>
        <Field label="Bahan yang bisa dipilih" hint="Pisahkan dengan koma" className="full"><input className="input" value={f.materials} onChange={set('materials')} /></Field>
        <Field label="Biasa dipesan untuk" className="full"><input className="input" value={f.typical_use} onChange={set('typical_use')} /></Field>
        <Field label="Ukuran" hint="Pisahkan dengan koma"><input className="input" value={f.sizes} onChange={set('sizes')} /></Field>
        <Field label="Harga mulai (per pcs)"><div className="input-prefix">Rp<input className="input" inputMode="numeric" value={f.selling_price} onChange={set('selling_price')} /></div></Field>
      </div>
      <label className="check"><input type="checkbox" checked={f.is_active} onChange={set('is_active')} /> Tampilkan di katalog publik</label>
    </Modal>
  );
}

export default function Products() {
  const { can } = useAuth();
  const toast = useToast();
  const list = useLoad('/products');
  const cats = useLoad('/product-categories');
  const [modal, setModal] = useState(null);
  const { error, run } = useAction();
  const write = can('products:write');
  const remove = (p) => run(async () => {
    if (!window.confirm(`Hapus produk ${p.name}?`)) return;
    const r = await api(`/products/${p.id}`, { method: 'DELETE' });
    toast(r.deactivated ? 'Produk sudah dipakai pesanan, jadi dinonaktifkan.' : 'Produk dihapus.');
    list.reload();
  });
  return (
    <div className="page">
      <div className="page-head">
        <div><h1 className="display">Katalog produk</h1><p>Produk yang tampil di halaman depan dan bisa diajukan pelanggan.</p></div>
        {write && <button className="btn btn-primary" onClick={() => setModal({})}><Icon name="plus" /> Tambah produk</button>}
      </div>
      <ErrorBox error={error || list.error} />
      <div className="card">
        {!list.data ? <Loading /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Produk</th><th>Bahan</th><th>Ukuran</th><th className="num">Harga mulai</th><th>Status</th>{write && <th />}</tr></thead>
              <tbody>
                {list.data.map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.name}</strong><div className="small muted">{p.category} · {p.typical_use}</div></td>
                    <td>{p.materials.join(', ')}</td>
                    <td>{p.sizes.join(', ')}</td>
                    <td className="num">{rp(p.selling_price)}</td>
                    <td>{p.is_active ? <Badge tone="ok">Tampil</Badge> : <Badge tone="muted">Disembunyikan</Badge>}</td>
                    {write && <td className="right" style={{ whiteSpace: 'nowrap' }}><button className="btn btn-sm" onClick={() => setModal(p)}>Ubah</button> <button className="icon-btn" aria-label="Hapus" onClick={() => remove(p)}><Icon name="trash" size={16} /></button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {modal && <ProductModal initial={modal.id ? modal : null} categories={cats.data || []} onClose={() => setModal(null)} onSaved={() => { setModal(null); toast('Produk disimpan.'); list.reload(); }} />}
    </div>
  );
}
