// Tiga jenis invoice seperti di Excel: Barang (penjualan stok), Jasa (pesanan), Tagihan (DP/termin).
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Empty, ErrorBox, Field, Loading, Tabs, useLoad } from '../../ui.jsx';
import { dateLong, terbilang, todayISO } from '../../format.js';
import { BOOKS, BooksHead, MoneyInput, PrintButton, YearSelect, num, qtyText, useSetup, useYear } from './shared.jsx';

const KINDS = [{ value: 'barang', label: 'Invoice barang' }, { value: 'jasa', label: 'Invoice jasa (pesanan)' }, { value: 'tagihan', label: 'Invoice tagihan (DP/termin)' }];

export default function Invoice() {
  const [year, setYear] = useYear();
  const [sp, setSp] = useSearchParams();
  const kind = KINDS.some((k) => k.value === sp.get('jenis')) ? sp.get('jenis') : 'jasa';
  const projects = useLoad(`${BOOKS}/pendapatan?year=${year}`);
  const stock = useLoad(`${BOOKS}/persediaan`);
  const clients = useLoad(`${BOOKS}/klien`);
  const s = useSetup().data?.settings;
  const put = (o) => setSp((p) => { for (const [k, v] of Object.entries(o)) p.set(k, v); return p; }, { replace: true });

  const docs = useMemo(() => {
    if (kind !== 'barang') return [...(projects.data?.rows || [])].reverse().map((r) => ({ id: String(r.id), label: `${r.number} - ${r.company}`, row: r }));
    const g = {};
    for (const x of (stock.data?.out || []).filter((r) => r.activity === 'Penjualan' && r.date.startsWith(String(year)))) (g[x.order_no] ??= { id: x.order_no, label: `${x.order_no} - ${x.customer}`, items: [] }).items.push(x);
    return Object.values(g);
  }, [kind, projects.data, stock.data, year]);
  const doc = docs.find((d) => d.id === sp.get('id')) || docs[0];

  const [f, setF] = useState({});
  const base = doc?.row?.number || doc?.id || '';
  const total = doc?.row?.total || 0;
  useEffect(() => {
    setF({ no: `INV/${base.replace(/^FMK-/, '')}`, date: todayISO(), due: doc?.row?.due_date || todayISO(), discount: '', note: 'Pembayaran down payment (DP)', pct: '50' });
  }, [doc?.id, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (v) => setF({ ...f, [k]: v?.target ? v.target.value : v });

  const c = kind === 'barang' ? clients.data?.find((x) => [x.name, x.company].includes(doc?.items[0].customer)) : clients.data?.find((x) => x.id === doc?.row?.customer_id);
  const subtotal = doc?.items ? doc.items.reduce((a, x) => a + x.amount, 0) : total;
  const discount = kind === 'barang' ? Math.min(Number(f.discount || 0), subtotal) : 0;
  const amount = kind === 'tagihan' ? Math.round((total * Number(f.pct || 0)) / 100) : kind === 'jasa' ? doc?.row?.remaining ?? 0 : subtotal - discount;
  const ready = projects.data && stock.data && clients.data && s;

  return (
    <div className="page">
      <BooksHead title="Invoice"><YearSelect value={year} onChange={setYear} />{doc && <PrintButton primary />}</BooksHead>
      <div className="no-print" style={{ marginBottom: 16 }}><Tabs value={kind} onChange={(v) => put({ jenis: v, id: '' })} items={KINDS} /></div>
      <ErrorBox error={projects.error || stock.error || clients.error} />
      {!ready ? <Loading /> : !doc ? <Empty>{kind === 'barang' ? 'Belum ada penjualan barang. Catat dulu dari halaman Persediaan.' : 'Belum ada pesanan tahun ini.'}</Empty> : (
        <div className="page-grid cols-main">
          <article className="card doc">
            <div className="doc-head"><div><div className="paper-company">{s.company_name}</div><p>{s.company_address}</p><p>{s.company_contact}</p></div><h2>Invoice</h2></div>
            <div className="doc-meta">
              <div><span className="muted">Kepada</span><strong>{doc.row?.contact || doc.items?.[0].customer}</strong>{doc.row && doc.row.company !== doc.row.contact && <div>{doc.row.company}</div>}<div>{c?.phone}</div><div>{c?.address}</div><div>{[c?.city, c?.postal_code].filter(Boolean).join(' ')}</div></div>
              <dl className="kv"><dt>Tanggal</dt><dd>{dateLong(f.date)}</dd><dt>Nomor</dt><dd>{f.no}</dd><dt>{kind === 'barang' ? 'No. order' : 'No. pesanan'}</dt><dd>{base}</dd><dt>Jatuh tempo</dt><dd>{dateLong(f.due)}</dd></dl>
            </div>
            <table className="report doc-table">
              {kind === 'tagihan' ? (
                <><thead><tr><th>No</th><th>Pesanan</th><th className="num">Nominal pesanan</th><th>Keterangan</th><th className="num">Persentase</th><th className="num">Nominal</th></tr></thead>
                  <tbody><tr><td>1</td><td>{doc.row.project}</td><td className="num">{num(total)}</td><td>{f.note}</td><td className="num">{f.pct || 0}%</td><td className="num">{num(amount)}</td></tr></tbody></>
              ) : (
                <><thead><tr><th>No</th>{kind === 'barang' && <th>Kode</th>}<th>{kind === 'barang' ? 'Nama barang' : 'Pesanan'}</th><th className="num">Qty</th><th className="num">Harga satuan</th><th className="num">Nominal</th></tr></thead>
                  <tbody>{kind === 'barang' ? doc.items.map((x, i) => <tr key={x.key}><td>{i + 1}</td><td>{x.code}</td><td>{x.name}</td><td className="num">{qtyText(x.quantity)} {x.unit}</td><td className="num">{num(x.unit_price)}</td><td className="num">{num(x.amount)}</td></tr>)
                    : doc.row.items.map((x, i) => <tr key={x.id}><td>{i + 1}</td><td>{x.product}<small className="muted"> {[x.material, x.color, x.size].filter(Boolean).join(', ')}</small></td><td className="num">{qtyText(x.quantity)} pcs</td><td className="num">{num(x.unit_price)}</td><td className="num">{num(x.subtotal)}</td></tr>)}</tbody></>
              )}
            </table>
            <div className="doc-foot">
              <div className="doc-bank"><span className="muted">Pembayaran ditransfer ke</span>
                {s.bank_account ? <dl className="kv"><dt>Bank</dt><dd>{s.bank_name}</dd>{s.bank_branch && <><dt>Cabang</dt><dd>{s.bank_branch}</dd></>}<dt>Atas nama</dt><dd>{s.bank_beneficiary}</dd><dt>No. rekening</dt><dd>{s.bank_account}</dd>{s.bank_swift && <><dt>Swift code</dt><dd>{s.bank_swift}</dd></>}</dl> : <p className="warn-text">Rekening belum diisi. <Link className="no-print" to="/kelola/setup">Isi di Setup</Link></p>}
              </div>
              <table className="report doc-sum"><tbody>
                {kind === 'jasa' && <>{doc.row.ppn > 0 && <><tr><td>Harga dasar (DPP)</td><td className="num">{num(doc.row.dpp)}</td></tr><tr><td>PPN {doc.row.ppn_pct}%</td><td className="num">{num(doc.row.ppn)}</td></tr></>}<tr><td>Total</td><td className="num">{num(total)}</td></tr>{doc.row.payments.map((p) => <tr key={p.id}><td>{p.type}, {dateLong(p.date)}</td><td className="num">({num(p.amount)})</td></tr>)}</>}
                {kind === 'barang' && <><tr><td>Subtotal</td><td className="num">{num(subtotal)}</td></tr>{discount > 0 && <tr><td>Potongan</td><td className="num">({num(discount)})</td></tr>}</>}
                <tr className="r-grand"><td>{kind === 'jasa' ? 'Sisa yang harus dibayar' : 'Total'}</td><td className="num">Rp {num(amount)}</td></tr>
              </tbody></table>
            </div>
            <p className="terbilang"><span className="muted">Terbilang:</span> {terbilang(amount)}</p>
            <div className="signature">Hormat kami,<br />{s.company_name}<div className="sign">{s.signer_name || '\u00a0'}</div><span className="muted">{s.signer_title}</span></div>
          </article>
          <div className="card card-pad stack no-print" style={{ alignSelf: 'start' }}>
            <Field label={kind === 'barang' ? 'Nomor order' : 'Nomor pesanan'}><select className="input" value={doc.id} onChange={(e) => put({ id: e.target.value })}>{docs.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</select></Field>
            <Field label="Nomor invoice"><input className="input" value={f.no || ''} onChange={set('no')} /></Field>
            <Field label="Tanggal"><input type="date" className="input" value={f.date || ''} onChange={set('date')} /></Field>
            <Field label="Tanggal jatuh tempo"><input type="date" className="input" value={f.due || ''} onChange={set('due')} /></Field>
            {kind === 'tagihan' && <><Field label="Keterangan"><input className="input" value={f.note || ''} onChange={set('note')} /></Field><Field label="Persentase (%)"><input type="number" min="1" max="100" className="input" value={f.pct || ''} onChange={set('pct')} /></Field>
              {amount > doc.row.remaining && <div className="alert alert-warn">Nominal ini melebihi sisa tagihan (Rp {num(doc.row.remaining)}).</div>}</>}
            {kind === 'barang' && <Field label="Potongan" hint="Hanya tampil di invoice, tidak mengubah catatan penjualan."><MoneyInput value={f.discount} onChange={set('discount')} /></Field>}
            <p className="small muted">Isian di sini hanya untuk dokumen yang dicetak dan tidak disimpan.</p>
          </div>
        </div>
      )}
    </div>
  );
}
