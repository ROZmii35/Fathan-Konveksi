import { useMemo, useState } from 'react';
import { api } from '../../api.js';
import { ErrorBox, Field, Icon, Loading, Modal, Tabs, useAction, useLoad, useToast } from '../../ui.jsx';
import { MONTHS, dateShort, rp, todayISO } from '../../format.js';
import { AccountSelect, BOOKS, BooksHead, DelBtn, ExportButton, Legend, MoneyInput, Sheet, YearSelect, isCash, num, qtyText, useRemove, useSetup, useYear } from './shared.jsx';

function ItemSelect({ materials, value, onChange }) {
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Barang">
      <option value="">Pilih barang</option>
      {materials.map((m) => <option key={m.id} value={m.id}>{m.code} {m.name} (stok {qtyText(m.stock)} {m.unit})</option>)}
    </select>
  );
}

function PayFields({ f, set, setup, credit, label }) {
  return (
    <>
      <Field label={label}><AccountSelect accounts={setup.accounts} filter={isCash} value={f.pay_code} onChange={set('pay_code')} placeholder={credit} /></Field>
      {!f.pay_code && <Field label="Jatuh tempo"><input type="date" className="input" min={f.date} value={f.due_date} onChange={set('due_date')} /></Field>}
    </>
  );
}

function PurchaseModal({ materials, setup, onClose, onSaved }) {
  const [f, setF] = useState({ date: todayISO(), vendor: '', material_id: '', quantity: '', unit_price: '', shipping: '', return_amount: '', discount: '', damaged: '', pay_code: setup.settings.cash_default, due_date: '' });
  const { busy, error, run } = useAction();
  const set = (k) => (v) => setF({ ...f, [k]: v?.target ? v.target.value : v });
  const unit = materials.find((m) => String(m.id) === String(f.material_id))?.unit || '';
  const total = Math.round(Number(f.quantity || 0) * Number(f.unit_price || 0)) + Number(f.shipping || 0) - Number(f.return_amount || 0) - Number(f.discount || 0);
  const save = () => run(async () => {
    const n = (k) => Number(f[k] || 0);
    await api(`${BOOKS}/persediaan/pembelian`, { method: 'POST', body: { ...f, material_id: n('material_id'), quantity: n('quantity'), unit_price: n('unit_price'), shipping: n('shipping'), return_amount: n('return_amount'), discount: n('discount'), damaged: n('damaged'), pay_code: f.pay_code || null, due_date: (!f.pay_code && f.due_date) || null } });
    onSaved();
  });
  return (
    <Modal wide title="Catat pembelian barang" onClose={onClose} footer={<><strong className="grow">Total {rp(total)}</strong><button className="btn" onClick={onClose}>Batal</button><button className="btn btn-primary" disabled={busy || !f.material_id} onClick={save}>Simpan</button></>}>
      <ErrorBox error={error} />
      <div className="form-grid">
        <Field label="Tanggal pembelian"><input type="date" className="input" max={todayISO()} value={f.date} onChange={set('date')} /></Field>
        <Field label="Vendor"><input className="input" value={f.vendor} onChange={set('vendor')} placeholder="Nama pemasok" /></Field>
        <Field label="Kode dan nama barang" className="full" hint="Barang baru ditambahkan dari menu Stok bahan."><ItemSelect materials={materials} value={f.material_id} onChange={set('material_id')} /></Field>
        <Field label={`Kuantitas ${unit && `(${unit})`}`}><input className="input" type="number" min="0" step="any" value={f.quantity} onChange={set('quantity')} /></Field>
        <Field label="Harga satuan"><MoneyInput value={f.unit_price} onChange={set('unit_price')} /></Field>
        <Field label="Biaya pengiriman"><MoneyInput value={f.shipping} onChange={set('shipping')} /></Field>
        <Field label="Return"><MoneyInput value={f.return_amount} onChange={set('return_amount')} /></Field>
        <Field label="Potongan pembelian"><MoneyInput value={f.discount} onChange={set('discount')} /></Field>
        <Field label="Kuantitas rusak/cacat" hint="Mengurangi stok dan dicatat sebagai beban barang rusak."><input className="input" type="number" min="0" step="any" value={f.damaged} onChange={set('damaged')} placeholder="0" /></Field>
        <PayFields f={f} set={set} setup={setup} label="Dibayar dari" credit="Belum dibayar (jadi hutang)" />
      </div>
      <p className="small muted">Pembelian yang dicatat di sini langsung menambah stok. Jangan catat lagi sebagai pengeluaran bahan baku di Buku kas, supaya biayanya tidak terhitung dua kali.</p>
    </Modal>
  );
}

function OutModal({ materials, setup, onClose, onSaved }) {
  const [f, setF] = useState({ date: todayISO(), activity: 'Penjualan', order_no: '', material_id: '', customer_name: '', quantity: '', unit_cost: '', margin_pct: '30', unit_price: '', note: '', pay_code: setup.settings.cash_tunai, due_date: '' });
  const { busy, error, run } = useAction();
  const price = (cost, margin) => (cost ? String(Math.ceil(Number(cost) / (1 - Math.min(Number(margin || 0), 99) / 100) / 1000) * 1000) : '');
  const patch = (p) => setF((x) => { const y = { ...x, ...p }; if ('unit_cost' in p || 'margin_pct' in p) y.unit_price = price(y.unit_cost, y.margin_pct); return y; });
  const set = (k) => (v) => patch({ [k]: v?.target ? v.target.value : v });
  const m = materials.find((x) => String(x.id) === String(f.material_id));
  const sale = f.activity === 'Penjualan';
  const save = () => run(async () => {
    const n = (k) => Number(f[k] || 0);
    await api(`${BOOKS}/persediaan/keluar`, { method: 'POST', body: { ...f, material_id: n('material_id'), quantity: n('quantity'), unit_cost: n('unit_cost'), margin_pct: n('margin_pct'), unit_price: n('unit_price'), pay_code: f.pay_code || null, due_date: (!f.pay_code && f.due_date) || null } });
    onSaved();
  });
  return (
    <Modal wide title="Catat barang keluar" onClose={onClose} footer={<>{sale && <strong className="grow">Nominal {rp(Number(f.quantity || 0) * Number(f.unit_price || 0))}</strong>}<button className="btn" onClick={onClose}>Batal</button><button className="btn btn-primary" disabled={busy || !f.material_id} onClick={save}>Simpan</button></>}>
      <ErrorBox error={error} />
      <div className="chips">{['Penjualan', 'Pemindahan', 'Penggunaan'].map((a) => <button key={a} className={`chip ${f.activity === a ? 'active' : ''}`} onClick={() => patch({ activity: a })}>{a}</button>)}</div>
      <div className="form-grid">
        <Field label="Tanggal"><input type="date" className="input" max={todayISO()} value={f.date} onChange={set('date')} /></Field>
        <Field label="No. order" hint="Pakai nomor yang sama untuk beberapa barang dalam satu invoice."><input className="input" value={f.order_no} onChange={set('order_no')} placeholder={`BRG/${todayISO().slice(0, 4)}/001`} /></Field>
        <Field label="Kode dan nama barang" className="full"><ItemSelect materials={materials} value={f.material_id} onChange={(v) => patch({ material_id: v, unit_cost: String(materials.find((x) => String(x.id) === v)?.unit_cost || '') })} /></Field>
        <Field label={`Kuantitas ${m ? `(${m.unit})` : ''}`}><input className="input" type="number" min="0" step="any" value={f.quantity} onChange={set('quantity')} /></Field>
        {sale && (
          <>
            <Field label="Nama pelanggan"><input className="input" value={f.customer_name} onChange={set('customer_name')} /></Field>
            <Field label="Harga modal" hint="Terisi dari harga beli stok yang ada."><MoneyInput value={f.unit_cost} onChange={set('unit_cost')} /></Field>
            <Field label="Profit margin (%)"><input className="input" type="number" min="0" max="99" value={f.margin_pct} onChange={set('margin_pct')} /></Field>
            <Field label="Harga jual" hint="Dihitung dari modal dan margin, dibulatkan ke atas per Rp 1.000. Bisa diubah."><MoneyInput value={f.unit_price} onChange={set('unit_price')} /></Field>
            <PayFields f={f} set={set} setup={setup} label="Uang diterima di" credit="Belum dibayar (jadi piutang)" />
          </>
        )}
        <Field label="Keterangan" className="full"><input className="input" value={f.note} onChange={set('note')} /></Field>
      </div>
    </Modal>
  );
}

export default function Inventory() {
  const toast = useToast();
  const [year, setYear] = useYear();
  const [tab, setTab] = useState('in');
  const [modal, setModal] = useState(null);
  const { data: d, error, reload } = useLoad(`${BOOKS}/persediaan`);
  const setup = useSetup();
  const del = useRemove(reload);
  const inYear = (r) => r.date.startsWith(String(year));
  const buys = useMemo(() => (d?.purchases || []).filter(inYear), [d, year]); // eslint-disable-line react-hooks/exhaustive-deps
  const outs = useMemo(() => (d?.out || []).filter(inYear), [d, year]); // eslint-disable-line react-hooks/exhaustive-deps
  const sum = (rows, k) => num(rows.reduce((s, r) => s + r[k], 0));
  const date = [{ label: 'Tanggal', manual: true, render: (r) => dateShort(r.date) }, { label: 'Bulan', render: (r) => MONTHS[Number(r.date.slice(5, 7)) - 1] }, { label: 'Tahun', render: (r) => r.date.slice(0, 4) }];
  const M = (label, key, manual) => ({ label, key, manual, num: true, render: (r) => num(r[key]) });
  const Q = (label, key, manual) => ({ label, manual, num: true, render: (r) => qtyText(r[key]) });
  return (
    <div className="page page-wide">
      <BooksHead title="Persediaan Barang"><YearSelect value={year} onChange={setYear} /><ExportButton year={year} />
        <button className="btn" disabled={!setup.data || !d} onClick={() => setModal('out')}><Icon name="upload" /> Barang keluar</button><button className="btn btn-primary" disabled={!setup.data || !d} onClick={() => setModal('in')}><Icon name="plus" /> Catat pembelian</button></BooksHead>
      <ErrorBox error={error || setup.error} />
      {!d ? <Loading /> : (
        <div className="card">
          <div className="card-head"><Tabs value={tab} onChange={setTab} items={[{ value: 'in', label: 'Pembelian & persediaan' }, { value: 'out', label: 'Penjualan barang (stok keluar)' }, { value: 'sum', label: 'Ringkasan sisa' }]} /><Legend /></div>
          {tab === 'in' && <Sheet rows={buys} empty="Belum ada pembelian tahun ini." total={{ vendor: 'Total', gross: sum(buys, 'gross'), value_left: sum(buys, 'value_left'), damaged_value: sum(buys, 'damaged_value') }}
            foot="Barang yang dibeli lebih dulu dianggap keluar lebih dulu (FIFO). Stok lama yang belum punya harga beli dinilai Rp 0."
            cols={[...date, { label: 'Vendor', key: 'vendor', manual: true, width: 150 }, { label: 'Kode', key: 'code', manual: true }, { label: 'Nama barang', key: 'name', width: 160 }, M('Biaya pengiriman', 'shipping', true), M('Return', 'return_amount', true), Q('Kuantitas', 'quantity', true), { label: 'Satuan', key: 'unit' },
              M('Harga satuan', 'unit_price', true), M('Potongan pembelian', 'discount', true), M('Nominal awal', 'gross'), Q('Kuantitas keluar', 'qty_out'), Q('Kuantitas akhir', 'qty_left'), M('Nominal akhir', 'value_left'), Q('Kuantitas rusak', 'damaged', true), M('Nominal rusak', 'damaged_value'),
              { label: 'Tindakan', render: (r) => <DelBtn onClick={() => del(`/persediaan/pembelian/${r.id}`, `pembelian ${r.name} dari ${r.vendor}`)} /> }]} />}
          {tab === 'out' && <Sheet rows={outs} empty="Belum ada barang keluar tahun ini." total={{ order_no: 'Total', amount: sum(outs, 'amount') }}
            foot="Pemakaian bahan untuk pesanan yang dicatat staf dari menu Stok bahan ikut tampil sebagai Penggunaan."
            cols={[...date, { label: 'Aktivitas', key: 'activity', manual: true }, { label: 'No. order', key: 'order_no', manual: true }, { label: 'Kode', key: 'code', manual: true }, { label: 'Nama barang', key: 'name', width: 160 }, { label: 'Nama pelanggan', key: 'customer', manual: true, width: 130 }, Q('Kuantitas', 'quantity', true), { label: 'Satuan', key: 'unit' },
              M('Harga modal', 'unit_cost', true), { label: 'Profit margin', manual: true, num: true, render: (r) => (r.margin_pct ? `${r.margin_pct}%` : '-') }, M('Harga jual', 'unit_price'), M('Nominal', 'amount'), { label: 'Keterangan', key: 'note', manual: true, width: 150 },
              { label: 'Tindakan', render: (r) => r.id && <DelBtn onClick={() => del(`/persediaan/keluar/${r.id}`, `${r.activity.toLowerCase()} ${r.order_no}`)} /> }]} />}
          {tab === 'sum' && <Sheet rows={d.summary} foot="Hanya barang yang pembeliannya dicatat dengan harga." cols={[{ label: 'Kode', key: 'code' }, { label: 'Nama barang', key: 'name' }, Q('Total dibeli', 'bought'), Q('Total keluar', 'out'), Q('Sisa', 'left'), { label: 'Satuan', key: 'unit' }, M('Nilai sisa', 'value')]} />}
        </div>
      )}
      {modal === 'in' && <PurchaseModal materials={d.materials} setup={setup.data} onClose={() => setModal(null)} onSaved={() => { setModal(null); toast('Pembelian dicatat dan stok bertambah.'); reload(); }} />}
      {modal === 'out' && <OutModal materials={d.materials} setup={setup.data} onClose={() => setModal(null)} onSaved={() => { setModal(null); toast('Barang keluar dicatat.'); reload(); }} />}
    </div>
  );
}
