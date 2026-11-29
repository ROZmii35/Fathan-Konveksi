import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Avatar, ErrorBox, Field, Icon, Loading, Modal, useAction, useColors, useLoad, useToast } from '../../ui.jsx';
import { rp, todayISO } from '../../format.js';

export function CustomerModal({ onClose, onSaved, initial }) {
  const [f, setF] = useState(initial || { name: '', contact_name: '', phone: '', address: '', customer_type: 'sekolah' });
  const { busy, error, run } = useAction();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = () => run(async () => {
    const r = initial?.id
      ? await api(`/customers/${initial.id}`, { method: 'PUT', body: f })
      : await api('/customers', { method: 'POST', body: f });
    onSaved(r.id);
  });
  return (
    <Modal title={initial?.id ? 'Ubah data pelanggan' : 'Tambah pelanggan'} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Batal</button><button className="btn btn-primary" disabled={busy} onClick={save}>Simpan</button></>}>
      <ErrorBox error={error} />
      <div className="form-grid">
        <Field label="Nama sekolah/instansi/komunitas" className="full"><input className="input" value={f.name} onChange={set('name')} /></Field>
        <Field label="Nama kontak"><input className="input" value={f.contact_name} onChange={set('contact_name')} /></Field>
        <Field label="Nomor WhatsApp"><input className="input" inputMode="tel" value={f.phone} onChange={set('phone')} placeholder="0812xxxxxxxx" /></Field>
        <Field label="Jenis">
          <select className="input" value={f.customer_type} onChange={set('customer_type')}>
            {['sekolah', 'pesantren', 'komunitas', 'instansi', 'butik', 'perorangan'].map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}
          </select>
        </Field>
        <Field label="Alamat kirim" className="full" hint="Disimpan terenkripsi."><textarea className="input" value={f.address} onChange={set('address')} /></Field>
      </div>
    </Modal>
  );
}

export default function OrderNew() {
  const nav = useNavigate();
  const toast = useToast();
  const { can } = useAuth();
  const [params] = useSearchParams();
  const colors = useColors();
  const customers = useLoad('/customers');
  const products = useLoad('/products');
  const materials = useLoad(can('stock:read') ? '/materials' : null);
  const [custId, setCustId] = useState(params.get('customer') || '');
  const [pickCust, setPickCust] = useState(!params.get('customer'));
  const [newCust, setNewCust] = useState(false);
  const [f, setF] = useState({ product_id: '', material: '', size: '', unit_price: '', due_date: '', notes: '', initial_payment: 'none', payment_method: 'Transfer bank' });
  const [qty, setQty] = useState({});
  const { busy, error, run } = useAction();

  const prods = (products.data || []).filter((p) => p.is_active);
  const product = prods.find((p) => String(p.id) === String(f.product_id));
  useEffect(() => {
    if (!f.product_id && prods[0]) setF((x) => ({ ...x, product_id: prods[0].id, material: prods[0].materials[0] || '', size: prods[0].sizes[0] || '', unit_price: String(prods[0].selling_price || '') }));
  }, [prods, f.product_id]);

  const cust = (customers.data || []).find((c) => String(c.id) === String(custId));
  const items = Object.entries(qty).filter(([, q]) => Number(q) > 0).map(([color, q]) => ({ color, quantity: Number(q) }));
  const totalQty = items.reduce((s, i) => s + i.quantity, 0);
  const price = Number(String(f.unit_price).replace(/\D/g, '')) || 0;
  const total = totalQty * price;
  const pct = { none: 0, dp30: 30, dp50: 50, lunas: 100 }[f.initial_payment];
  const dp = Math.round((total * pct) / 100);
  const stockFor = (color) => (materials.data || []).find((m) => m.name.toLowerCase() === f.material.toLowerCase() && m.color.toLowerCase() === color.toLowerCase());
  const [cq, setCq] = useState('');
  const custList = useMemo(() => (customers.data || []).filter((c) => !cq || c.name.toLowerCase().includes(cq.toLowerCase()) || (c.contact_name || '').toLowerCase().includes(cq.toLowerCase())), [customers.data, cq]);

  const toggleColor = (name) => setQty((q) => { const n = { ...q }; if (name in n) delete n[name]; else n[name] = ''; return n; });
  const pickProduct = (p) => setF({ ...f, product_id: p.id, material: p.materials[0] || '', size: p.sizes[0] || '', unit_price: String(p.selling_price || f.unit_price) });

  const save = () => run(async () => {
    if (!custId) throw new Error('Pilih pelanggan dulu.');
    const o = await api('/orders', {
      method: 'POST',
      body: {
        customer_id: Number(custId), items: items.map((i) => ({ ...i, product_id: Number(f.product_id), material: f.material, size: f.size })),
        unit_price: price, due_date: f.due_date, notes: f.notes, initial_payment: f.initial_payment, payment_method: f.payment_method,
      },
    });
    toast(`Pesanan ${o.order_number} tersimpan.`);
    nav(`/kelola/pesanan/${o.id}`);
  });

  if (!customers.data || !products.data) return <div className="page"><Loading /></div>;
  return (
    <div className="page">
      <Link to="/kelola/produksi" className="auth-back"><Icon name="back" size={16} /> Kembali ke papan produksi</Link>
      <div className="page-head" style={{ marginTop: 10 }}>
        <div><h1 className="display">Catat pesanan baru</h1><p>Nomor pesanan dibuat otomatis saat disimpan.</p></div>
      </div>
      <div className="page-grid cols-main">
        <div className="stack">
          <div className="card card-pad stack">
            <div className="card-title">Pelanggan</div>
            {cust && !pickCust ? (
              <div className="row-between" style={{ background: 'var(--green-50)', border: '1px solid #c4dccd', borderRadius: 10, padding: 12 }}>
                <div className="row"><Avatar name={cust.name} /><div><strong>{cust.name}</strong><div className="small muted">{cust.contact_name}, WhatsApp {cust.phone}, {cust.active_orders} pesanan berjalan</div></div></div>
                <button className="btn btn-sm" onClick={() => setPickCust(true)}>Ganti pelanggan</button>
              </div>
            ) : (
              <>
                <input className="input" placeholder="Cari nama pelanggan" value={cq} onChange={(e) => setCq(e.target.value)} autoFocus />
                <div style={{ maxHeight: 240, overflowY: 'auto' }}>
                  {custList.map((c) => (
                    <button key={c.id} className="list-row" style={{ width: '100%', background: 'none', border: 0, borderBottom: '1px solid var(--line)', cursor: 'pointer', textAlign: 'left' }}
                      onClick={() => { setCustId(String(c.id)); setPickCust(false); }}>
                      <span><strong>{c.name}</strong><br /><span className="small muted">{c.contact_name} · {c.phone}</span></span>
                      <span className="small muted">{c.orders} pesanan</span>
                    </button>
                  ))}
                </div>
              </>
            )}
            {can('customers:write') && <button className="link-btn small" style={{ alignSelf: 'flex-start' }} onClick={() => setNewCust(true)}>Tambah pelanggan baru</button>}
          </div>

          <div className="card card-pad stack">
            <div className="card-title">Produk dan bahan</div>
            <div className="chips">{prods.map((p) => <button key={p.id} className={`chip ${String(p.id) === String(f.product_id) ? 'active' : ''}`} onClick={() => pickProduct(p)}>{p.name}</button>)}</div>
            {product && (
              <div className="form-grid">
                <Field label="Bahan"><select className="input" value={f.material} onChange={(e) => setF({ ...f, material: e.target.value })}>{product.materials.map((m) => <option key={m}>{m}</option>)}</select></Field>
                <Field label="Ukuran">
                  <input className="input" list="sizes" value={f.size} onChange={(e) => setF({ ...f, size: e.target.value })} />
                  <datalist id="sizes">{product.sizes.map((s) => <option key={s} value={s} />)}</datalist>
                </Field>
              </div>
            )}
          </div>

          <div className="card card-pad stack">
            <div><div className="card-title">Warna dan jumlah</div><div className="small muted">Pilih satu atau beberapa warna, lalu isi jumlah per warna.</div></div>
            <div className="color-grid">
              {colors.map((c) => <button key={c.name} className={c.name in qty ? 'active' : ''} aria-pressed={c.name in qty} onClick={() => toggleColor(c.name)}><span style={{ background: c.hex }} />{c.name}</button>)}
            </div>
            {Object.keys(qty).map((name) => {
              const s = stockFor(name);
              return (
                <div key={name} className="row wrap" style={{ borderTop: '1px solid var(--line)', paddingTop: 10 }}>
                  <span className="swatch" style={{ width: 22, height: 22, background: colors.find((c) => c.name === name)?.hex }} />
                  <strong style={{ width: 110 }}>{name}</strong>
                  <input className="input" style={{ width: 100 }} inputMode="numeric" placeholder="0" value={qty[name]} onChange={(e) => setQty({ ...qty, [name]: e.target.value.replace(/\D/g, '') })} aria-label={`Jumlah ${name}`} /> pcs
                  {s && <span className={`small ${s.low ? 'danger-text' : 'muted'}`}>{s.low && <Icon name="alert" size={13} />} Stok {f.material} {name}: {s.stock} {s.unit}{s.low ? ', di bawah batas' : ''}</span>}
                </div>
              );
            })}
          </div>

          <div className="card card-pad stack">
            <div className="card-title">Harga dan tenggat</div>
            <div className="form-grid">
              <Field label="Harga per pcs"><div className="input-prefix">Rp<input className="input" inputMode="numeric" value={f.unit_price} onChange={(e) => setF({ ...f, unit_price: e.target.value })} /></div></Field>
              <Field label="Tenggat selesai"><input type="date" className="input" min={todayISO()} value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></Field>
              <Field label="Catatan untuk produksi" className="full"><textarea className="input" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Contoh: label nama komunitas dijahit di sudut kanan bawah. Kemas per 10 pcs." /></Field>
            </div>
          </div>

          {can('payments:write') && (
            <div className="card card-pad stack">
              <div className="card-title">Pembayaran awal</div>
              <div className="chips">
                {[['dp30', 'DP 30%'], ['dp50', 'DP 50%'], ['lunas', 'Lunas di awal'], ['none', 'Belum bayar']].map(([k, l]) => <button key={k} className={`chip ${f.initial_payment === k ? 'active' : ''}`} onClick={() => setF({ ...f, initial_payment: k })}>{l}</button>)}
              </div>
              {f.initial_payment !== 'none' && (
                <Field label="Metode pembayaran"><select className="input" style={{ maxWidth: 260 }} value={f.payment_method} onChange={(e) => setF({ ...f, payment_method: e.target.value })}><option>Transfer bank</option><option>Tunai</option><option>QRIS</option></select></Field>
              )}
              <p className="small muted" style={{ margin: 0 }}>Bukti bayar bisa diunggah dari halaman detail pesanan setelah disimpan.</p>
            </div>
          )}
        </div>

        <div className="summary">
          <div className="card card-pad stack">
            <div className="row-between"><div className="card-title">Ringkasan pesanan</div><span className="small muted">Nomor otomatis</span></div>
            <div><strong>{cust?.name || 'Belum pilih pelanggan'}</strong><div className="small muted">{product?.name} {f.material.toLowerCase()}{f.size ? `, ${f.size}` : ''}</div></div>
            <div>
              {items.map((i) => <div key={i.color} className="list-row"><span className="row" style={{ gap: 6 }}><span className="swatch" style={{ width: 10, height: 10, background: colors.find((c) => c.name === i.color)?.hex }} />{i.color}</span><span>{i.quantity} pcs</span></div>)}
              <div className="list-row"><strong>Total jumlah</strong><strong>{totalQty} pcs</strong></div>
              <div className="list-row"><span>Harga per pcs</span><span>{rp(price)}</span></div>
            </div>
            <div><div className="small muted">Total harga</div><div className="big-money money">{rp(total)}</div></div>
            {pct > 0 && <><div className="list-row"><span>{f.initial_payment === 'lunas' ? 'Lunas' : `Uang muka ${pct}%`}</span><strong>{rp(dp)}</strong></div><div className="list-row"><span>Sisa tagihan</span><strong>{rp(total - dp)}</strong></div></>}
            <ErrorBox error={error} />
            <button className="btn btn-primary btn-lg btn-block" disabled={busy || !items.length || !custId || !f.due_date || !price} onClick={save}>{busy ? 'Menyimpan...' : 'Simpan pesanan'}</button>
            <p className="small muted" style={{ margin: 0 }}>Setelah disimpan, pesanan masuk kolom Pesanan masuk dan pelanggan bisa melihat nomornya di akun mereka.</p>
          </div>
        </div>
      </div>
      {newCust && <CustomerModal onClose={() => setNewCust(false)} onSaved={(id) => { setNewCust(false); customers.reload(); setCustId(String(id)); setPickCust(false); toast('Pelanggan ditambahkan.'); }} />}
    </div>
  );
}
