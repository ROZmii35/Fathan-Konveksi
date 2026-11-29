import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import { ErrorBox, Field, Loading, useAction, useColors, useLoad, useToast, waLink } from '../../ui.jsx';
import { todayISO } from '../../format.js';

const DRAFT = 'fmk_request_draft';

export default function RequestOrder() {
  const nav = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const colors = useColors();
  const catalog = useLoad('/public/catalog');
  const biz = useLoad('/public/business');
  const [f, setF] = useState(() => {
    try { return { ...JSON.parse(sessionStorage.getItem(DRAFT) || '{}') }; } catch { return {}; }
  });
  const [file, setFile] = useState(null);
  const { busy, error, run } = useAction();
  const products = catalog.data || [];
  const product = products.find((p) => String(p.id) === String(f.product_id));

  useEffect(() => {
    if (!f.product_id && products.length) {
      const pre = products.find((p) => String(p.id) === params.get('product')) || products[0];
      setF((x) => ({ colors: [], quantity: '', size: '', needed_date: '', note: '', ...x, product_id: pre.id, material: x.material || pre.materials[0] }));
    }
  }, [products, f.product_id, params]);

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const toggle = (c) => set('colors', (f.colors || []).includes(c) ? f.colors.filter((x) => x !== c) : [...(f.colors || []), c]);
  const saveDraft = () => { sessionStorage.setItem(DRAFT, JSON.stringify(f)); toast('Draf disimpan di perangkat ini.'); };
  const submit = () => run(async () => {
    const form = new FormData();
    form.append('product_id', f.product_id);
    form.append('material', f.material || '');
    form.append('colors', (f.colors || []).join(','));
    form.append('quantity', String(f.quantity || '').replace(/\D/g, ''));
    form.append('size', f.size || '');
    form.append('needed_date', f.needed_date || '');
    form.append('note', f.note || '');
    if (file) form.append('attachment', file);
    const o = await api('/orders/requests', { method: 'POST', form });
    sessionStorage.removeItem(DRAFT);
    toast(`Pengajuan ${o.order_number} terkirim.`);
    nav('/akun');
  });

  if (!catalog.data) return <Loading />;
  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="display">Ajukan pesanan</h1>
          <p>Ceritakan kebutuhan Anda. Admin FMK akan membalas dengan harga dan tenggat lewat akun ini dan WhatsApp. Pesanan baru diproses setelah Anda setuju.</p>
        </div>
      </div>
      <div className="page-grid cols-main">
        <div className="stack">
          <div className="card card-pad stack">
            <div className="card-title">Mau dibuatkan apa?</div>
            <div className="product-pick">
              {products.map((p) => (
                <button key={p.id} className={String(p.id) === String(f.product_id) ? 'active' : ''} onClick={() => setF({ ...f, product_id: p.id, material: p.materials[0] })}>
                  <strong>{p.name}</strong><span>{p.description}</span>
                </button>
              ))}
            </div>
            {product && (
              <Field label="Bahan">
                <div className="chips">
                  {[...product.materials, 'Belum tahu, minta saran'].map((m) => <button key={m} className={`chip ${f.material === m ? 'active' : ''}`} onClick={() => set('material', m)}>{m}</button>)}
                </div>
              </Field>
            )}
          </div>
          <div className="card card-pad stack">
            <div><div className="card-title">Warna</div><div className="small muted">Boleh pilih lebih dari satu. Warna lain bisa ditulis di catatan.</div></div>
            <div className="color-grid">
              {colors.map((c) => <button key={c.name} className={(f.colors || []).includes(c.name) ? 'active' : ''} aria-pressed={(f.colors || []).includes(c.name)} onClick={() => toggle(c.name)}><span style={{ background: c.hex }} />{c.name}</button>)}
            </div>
          </div>
          <div className="card card-pad stack">
            <div className="card-title">Jumlah dan waktu</div>
            <div className="form-grid">
              <Field label="Perkiraan jumlah (pcs)"><input className="input" inputMode="numeric" value={f.quantity || ''} onChange={(e) => set('quantity', e.target.value.replace(/\D/g, ''))} /></Field>
              <Field label="Ukuran">
                <input className="input" list="req-sizes" value={f.size || ''} onChange={(e) => set('size', e.target.value)} />
                <datalist id="req-sizes">{product?.sizes.map((s) => <option key={s} value={s} />)}</datalist>
              </Field>
              <Field label="Dibutuhkan tanggal"><input type="date" className="input" min={todayISO()} value={f.needed_date || ''} onChange={(e) => set('needed_date', e.target.value)} /></Field>
            </div>
          </div>
          <div className="card card-pad stack">
            <div className="card-title">Catatan dan lampiran</div>
            <Field label="Catatan untuk admin (opsional)"><textarea className="input" maxLength={2000} value={f.note || ''} onChange={(e) => set('note', e.target.value)} /></Field>
            <Field label="Unggah contoh desain atau logo label" hint="JPG, PNG, atau PDF, maksimal 5 MB">
              <input type="file" className="input" accept="image/jpeg,image/png,application/pdf" onChange={(e) => setFile(e.target.files[0] || null)} />
            </Field>
          </div>
        </div>
        <div className="summary stack">
          <div className="card card-pad stack">
            <div className="card-title">Pengajuan Anda</div>
            <dl className="kv">
              <dt>Produk</dt><dd>{product?.name || '-'}</dd>
              <dt>Bahan</dt><dd>{f.material || '-'}</dd>
              <dt>Warna</dt><dd>{(f.colors || []).join(', ') || '-'}</dd>
              <dt>Jumlah</dt><dd>{f.quantity ? `${f.quantity} pcs` : '-'}</dd>
            </dl>
            <ErrorBox error={error} />
            <button className="btn btn-primary btn-lg btn-block" disabled={busy} onClick={submit}>{busy ? 'Mengirim...' : 'Kirim pengajuan'}</button>
            <button className="btn btn-block" onClick={saveDraft}>Simpan dulu</button>
          </div>
          <div className="card card-pad">
            <div className="card-title">Setelah Anda mengirim</div>
            <ol className="small" style={{ paddingLeft: 18, margin: '8px 0 0', color: 'var(--ink-2)' }}>
              <li>Admin memeriksa pengajuan dan mengirim penawaran harga serta tenggat.</li>
              <li>Anda menyetujui penawaran dan membayar uang muka.</li>
              <li>Pesanan mendapat nomor dan tahap jahitannya bisa dipantau di Pesanan saya.</li>
            </ol>
          </div>
          {biz.data?.whatsapp && <p className="small muted">Bingung memilih bahan? <a href={waLink(biz.data.whatsapp, 'Halo admin FMK, saya mau tanya soal bahan.')} target="_blank" rel="noopener noreferrer">Tanya admin lewat WhatsApp</a></p>}
        </div>
      </div>
    </div>
  );
}
