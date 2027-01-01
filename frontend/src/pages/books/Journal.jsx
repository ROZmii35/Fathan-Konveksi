import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { ErrorBox, Field, Icon, Loading, Modal, useAction, useLoad, useToast } from '../../ui.jsx';
import { MONTHS, dateShort, todayISO } from '../../format.js';
import { AccountSelect, BOOKS, BooksHead, DelBtn, ExportButton, Legend, MoneyInput, MonthSelect, Sheet, YearSelect, num, nowMonth, useRemove, useSetup, useYear } from './shared.jsx';

const blank = () => ({ account_code: '', debit: '', credit: '', order_id: '', debt_id: '', asset_note: '' });

function JournalModal({ setup, onClose, onSaved }) {
  const [f, setF] = useState({ date: todayISO(), description: '' });
  const [lines, setLines] = useState([blank(), blank()]);
  const { busy, error, run } = useAction();
  const set = (i, patch) => setLines(lines.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  const sum = (k) => lines.reduce((s, l) => s + Number(l[k] || 0), 0);
  const diff = sum('debit') - sum('credit');
  const save = () => run(async () => {
    const body = { ...f, lines: lines.filter((l) => l.account_code || l.debit || l.credit).map((l) => ({
      account_code: l.account_code, debit: Number(l.debit || 0), credit: Number(l.credit || 0), order_id: l.order_id || null, debt_id: l.debt_id || null, asset_note: l.asset_note || null })) };
    await api(`${BOOKS}/jurnal`, { method: 'POST', body });
    onSaved();
  });
  return (
    <Modal wide title="Catat jurnal umum" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Batal</button><button className="btn btn-primary" disabled={busy || diff !== 0 || !sum('debit')} onClick={save}>Simpan jurnal</button></>}>
      <ErrorBox error={error} />
      <div className="form-grid">
        <Field label="Tanggal pencatatan"><input type="date" className="input" max={todayISO()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Deskripsi transaksi"><input className="input" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Contoh: Setoran modal dari pemilik" /></Field>
      </div>
      {lines.map((l, i) => {
        const acc = setup.accounts.find((a) => a.code === l.account_code);
        const debts = setup.debts.filter((d) => d.account_code === l.account_code);
        return (
          <div key={i} className="jline">
            <div className="jline-main">
              <AccountSelect accounts={setup.accounts} value={l.account_code} onChange={(v) => set(i, { account_code: v, debt_id: '', asset_note: '' })} placeholder="Nama akun" />
              <MoneyInput aria-label="Debet" placeholder="Debet" value={l.debit} onChange={(v) => set(i, { debit: v, credit: v ? '' : l.credit })} />
              <MoneyInput aria-label="Kredit" placeholder="Kredit" value={l.credit} onChange={(v) => set(i, { credit: v, debit: v ? '' : l.debit })} />
              <button className="icon-btn" disabled={lines.length < 3} aria-label="Hapus baris" onClick={() => setLines(lines.filter((_, k) => k !== i))}><Icon name="trash" size={16} /></button>
            </div>
            {acc && (
              <div className="jline-extra">
                <span className="small muted">{acc.cash_activity} - {acc.category}</span>
                <select className="input" value={l.order_id} onChange={(e) => set(i, { order_id: e.target.value })} aria-label="Nomor pesanan"><option value="">Tanpa nomor pesanan</option>{setup.orders.map((o) => <option key={o.id} value={o.id}>{o.order_number} - {o.customer}</option>)}</select>
                {debts.length > 0 && <select className="input" value={l.debt_id} onChange={(e) => set(i, { debt_id: e.target.value })} aria-label="Nomor piutang atau hutang"><option value="">Tanpa nomor piutang/hutang</option>{debts.map((d) => <option key={d.id} value={d.id}>{d.number} - {d.party}</option>)}</select>}
                {acc.category === 'Aktiva Tetap' && <select className="input" value={l.asset_note} onChange={(e) => set(i, { asset_note: e.target.value })} aria-label="Catatan aset tetap"><option value="">Catatan aset tetap</option><option>Pembelian Aset Tetap</option><option>Penjualan Aset Tetap</option></select>}
              </div>
            )}
          </div>
        );
      })}
      <div className="row-between wrap">
        <button className="btn btn-sm" onClick={() => setLines([...lines, blank()])}><Icon name="plus" size={15} /> Tambah baris</button>
        <span className={diff ? 'danger-text' : 'ok-text'}>Debet {num(sum('debit'))}, kredit {num(sum('credit'))}{diff ? `, selisih ${num(Math.abs(diff))}` : ', seimbang'}</span>
      </div>
    </Modal>
  );
}

export default function Journal() {
  const toast = useToast();
  const [year, setYear] = useYear();
  const [month, setMonth] = useState(nowMonth());
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const { data: d, error, reload } = useLoad(`${BOOKS}/jurnal?year=${year}&month=${month}`);
  const setup = useSetup();
  const del = useRemove(reload);
  const rows = useMemo(() => (d?.rows || []).filter((r) => !q || `${r.description} ${r.name} ${r.code} ${r.order_number || ''} ${r.debt_number || ''}`.toLowerCase().includes(q.toLowerCase())), [d, q]);
  return (
    <div className="page page-wide">
      <BooksHead title="Jurnal Umum"><MonthSelect value={month} onChange={setMonth} all="Semua bulan" /><YearSelect value={year} onChange={setYear} years={d?.years} /><ExportButton year={year} />
        <button className="btn btn-primary" disabled={!setup.data} onClick={() => setOpen(true)}><Icon name="plus" /> Catat jurnal</button></BooksHead>
      <ErrorBox error={error || setup.error} />
      {!d ? <Loading /> : (
        <>
          <div className="card">
            <div className="card-head"><Legend /><input className="input no-print" style={{ width: 260 }} placeholder="Cari deskripsi, akun, atau nomor" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <Sheet rows={rows} total={{ description: 'Total', debit: num(rows.reduce((s, r) => s + r.debit, 0)), credit: num(rows.reduce((s, r) => s + r.credit, 0)) }}
              foot="Pembayaran pesanan, buku kas, pembelian barang, gaji, dan aset masuk ke jurnal secara otomatis. Jurnal manual dipakai untuk transaksi lainnya, misalnya setoran modal atau prive."
              cols={[
                { label: 'Tanggal', manual: true, render: (r) => dateShort(r.date) }, { label: 'Bulan', render: (r) => MONTHS[Number(r.date.slice(5, 7)) - 1] }, { label: 'Tahun', render: (r) => r.date.slice(0, 4) },
                { label: 'No. pesanan', manual: true, render: (r) => r.order_id && <Link to={`/kelola/pesanan/${r.order_id}`}>{r.order_number}</Link> },
                { label: 'No. urut piutang', manual: true, render: (r) => r.debt_kind === 'piutang' && r.debt_number }, { label: 'No. urut hutang', manual: true, render: (r) => r.debt_kind === 'hutang' && r.debt_number },
                { label: 'Aktivitas arus kas', key: 'activity' }, { label: 'Kategori akun', key: 'category', width: 130 }, { label: 'No. akun', key: 'code' }, { label: 'Nama akun', key: 'name', manual: true, width: 170 },
                { label: 'Catatan aset tetap', key: 'asset_note', manual: true }, { label: 'Deskripsi transaksi', key: 'description', manual: true, width: 240 },
                { label: 'Debet', key: 'debit', manual: true, num: true, render: (r) => num(r.debit) }, { label: 'Kredit', key: 'credit', manual: true, num: true, render: (r) => num(r.credit) },
                { label: 'Saldo (balance)', num: true, render: (r) => num(['Kewajiban Usaha', 'Ekuitas', 'Pendapatan', 'Pendapatan Lainnya'].includes(r.category) ? r.credit - r.debit : r.debit - r.credit) },
                { label: 'Sumber', width: 130, render: (r) => (r.manual_id ? <span className="row">Manual <DelBtn label="Hapus jurnal" onClick={() => del(`/jurnal/${r.manual_id}`, `jurnal "${r.description}"`)} /></span> : <span className="muted">{r.source}</span>) },
              ]} />
          </div>
          <div className="page-grid cols-2" style={{ marginTop: 20 }}>
            <div className="card"><div className="card-head"><h3>Overview kas usaha per bulan {year}</h3></div>
              <Sheet numbered={false} rows={d.per_month} cols={[{ label: 'Bulan', render: (r) => MONTHS[r.month - 1] }, { label: 'Debet', num: true, render: (r) => num(r.debit) }, { label: 'Kredit', num: true, render: (r) => num(r.credit) }, { label: 'Balance', num: true, render: (r) => num(r.debit - r.credit) }]} /></div>
            <div className="card"><div className="card-head"><h3>Overview per nama akun{month ? `, ${MONTHS[month - 1]}` : ''}</h3></div>
              <Sheet numbered={false} rows={d.per_account} cols={[{ label: 'No. akun', key: 'code' }, { label: 'Nama akun', key: 'name' }, { label: 'Debet', num: true, render: (r) => num(r.debit) }, { label: 'Kredit', num: true, render: (r) => num(r.credit) }]} /></div>
          </div>
        </>
      )}
      {open && <JournalModal setup={setup.data} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); toast('Jurnal dicatat.'); reload(); }} />}
    </div>
  );
}
