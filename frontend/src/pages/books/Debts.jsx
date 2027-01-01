import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { Badge, ErrorBox, Field, Icon, Loading, Modal, Tabs, useAction, useLoad, useToast } from '../../ui.jsx';
import { MONTHS, dateLong, dateShort, rp, todayISO } from '../../format.js';
import { AccountSelect, BOOKS, BooksHead, DelBtn, ExportButton, Legend, MoneyInput, Sheet, isCash, num, thisYear, useRemove, useSetup } from './shared.jsx';

const T = {
  piutang: { title: 'Piutang Usaha', noun: 'piutang', party: 'Penerima piutang', acc: 'Akun piutang', start: '1-10100', cats: ['Akun Piutang', 'Aktiva Lancar Lainnya'], from: 'Uang diberikan dari', opening: 'Sudah ada sebelumnya (saldo awal)' },
  hutang: { title: 'Hutang Usaha', noun: 'hutang', party: 'Kreditur', acc: 'Akun hutang', start: '2-20100', cats: ['Kewajiban Usaha'], from: 'Uang diterima ke', opening: 'Sudah ada sebelumnya (saldo awal)' },
};

function AddModal({ kind, setup, onClose, onSaved }) {
  const t = T[kind];
  const [f, setF] = useState({ date: todayISO(), account_code: t.start, party: '', description: '', due_date: '', principal: '', interest_pct: '', contra_code: setup.settings.cash_default });
  const { busy, error, run } = useAction();
  const set = (k) => (v) => setF({ ...f, [k]: v?.target ? v.target.value : v });
  const save = () => run(async () => {
    await api(`${BOOKS}/debts`, { method: 'POST', body: { ...f, kind, principal: Number(f.principal), interest_pct: Number(f.interest_pct || 0), due_date: f.due_date || null } });
    onSaved();
  });
  const total = Number(f.principal || 0) * (1 + Number(f.interest_pct || 0) / 100);
  return (
    <Modal title={`Catat ${t.noun}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Batal</button><button className="btn btn-primary" disabled={busy} onClick={save}>Simpan</button></>}>
      <ErrorBox error={error} />
      <div className="form-grid">
        <Field label="Tanggal dibuat"><input type="date" className="input" max={todayISO()} value={f.date} onChange={set('date')} /></Field>
        <Field label="Jatuh tempo"><input type="date" className="input" min={f.date} value={f.due_date} onChange={set('due_date')} /></Field>
        <Field label={t.party} className="full"><input className="input" value={f.party} onChange={set('party')} /></Field>
        <Field label={t.acc}><AccountSelect accounts={setup.accounts} filter={(a) => t.cats.includes(a.category)} value={f.account_code} onChange={set('account_code')} /></Field>
        <Field label={t.from}><AccountSelect accounts={setup.accounts} filter={isCash} value={f.contra_code} onChange={set('contra_code')} extra={<option value="3-30999">{t.opening}</option>} /></Field>
        <Field label="Nominal awal"><MoneyInput value={f.principal} onChange={set('principal')} /></Field>
        <Field label="Bunga (%)" hint={`Nominal akhir ${rp(total)}`}><input className="input" type="number" min="0" max="100" step="0.1" value={f.interest_pct} onChange={set('interest_pct')} placeholder="0" /></Field>
        <Field label="Keterangan" className="full"><input className="input" value={f.description} onChange={set('description')} /></Field>
      </div>
    </Modal>
  );
}

function PayModal({ debt, setup, onClose, onSaved }) {
  const [f, setF] = useState({ date: todayISO(), amount: String(debt.remaining), pay_code: setup.settings.cash_default });
  const { busy, error, run } = useAction();
  const save = () => run(async () => { await api(`${BOOKS}/debts/${debt.id}/payments`, { method: 'POST', body: { ...f, amount: Number(f.amount) } }); onSaved(); });
  return (
    <Modal title={`Catat pembayaran ${debt.number}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Batal</button><button className="btn btn-primary" disabled={busy} onClick={save}>Simpan pembayaran</button></>}>
      <ErrorBox error={error} />
      <p>{debt.party}, sisa <strong>{rp(debt.remaining)}</strong></p>
      <div className="form-grid">
        <Field label="Tanggal"><input type="date" className="input" min={debt.date} max={todayISO()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Nominal"><MoneyInput value={f.amount} onChange={(v) => setF({ ...f, amount: v })} /></Field>
        <Field label={debt.kind === 'piutang' ? 'Diterima di' : 'Dibayar dari'} className="full"><AccountSelect accounts={setup.accounts} filter={isCash} value={f.pay_code} onChange={(v) => setF({ ...f, pay_code: v })} /></Field>
      </div>
    </Modal>
  );
}

export default function Debts({ kind }) {
  const t = T[kind];
  const toast = useToast();
  const [tab, setTab] = useState('open');
  const [modal, setModal] = useState(null);
  const { data, error, reload } = useLoad(`${BOOKS}/${kind}`);
  const setup = useSetup();
  const del = useRemove(reload);
  const rows = useMemo(() => (data || []).filter((r) => tab === 'all' || (tab === 'open' ? r.remaining > 0 : r.remaining <= 0)), [data, tab]);
  const tot = (k) => num(rows.reduce((s, r) => s + r[k], 0));
  const summary = useMemo(() => {
    const g = {};
    for (const r of data || []) { const x = (g[r.party] ??= { party: r.party, total: 0, paid: 0, remaining: 0 }); x.total += r.total; x.paid += r.paid; x.remaining += r.remaining; }
    return Object.values(g).sort((a, b) => b.remaining - a.remaining);
  }, [data]);
  const saved = (msg) => () => { setModal(null); toast(msg); reload(); setup.reload(); };
  return (
    <div className="page page-wide">
      <BooksHead title={t.title}><ExportButton year={thisYear()} /><button className="btn btn-primary" disabled={!setup.data} onClick={() => setModal('add')}><Icon name="plus" /> Catat {t.noun}</button></BooksHead>
      <ErrorBox error={error || setup.error} />
      {!data ? <Loading /> : (
        <>
          <div className="card">
            <div className="card-head"><Tabs value={tab} onChange={setTab} items={[{ value: 'open', label: 'Belum lunas' }, { value: 'done', label: 'Lunas' }, { value: 'all', label: 'Semua' }]} /><Legend /></div>
            <Sheet rows={rows} empty={`Tidak ada ${t.noun} di daftar ini.`} total={{ description: 'Total', principal: tot('principal'), total: tot('total'), paid: tot('paid'), interest: tot('interest'), remaining: tot('remaining') }}
              foot={kind === 'piutang' ? 'Pesanan yang sudah selesai tetapi belum lunas masuk ke daftar ini secara otomatis. Pembayarannya dicatat dari halaman pesanan.' : 'Pembelian barang secara kredit masuk ke daftar ini secara otomatis.'}
              cols={[
                { label: 'Tanggal dibuat', manual: true, render: (r) => dateShort(r.date) }, { label: 'Bulan', render: (r) => MONTHS[Number(r.date.slice(5, 7)) - 1] }, { label: 'Tahun', render: (r) => r.date.slice(0, 4) },
                { label: 'Nomor urut', render: (r) => (r.order_id ? <Link to={`/kelola/pesanan/${r.order_id}`}>{r.number}</Link> : r.number) }, { label: t.acc, key: 'account_name', manual: true }, { label: t.party, key: 'party', manual: true, width: 150 },
                { label: 'Keterangan', key: 'description', manual: true, width: 170 },
                { label: 'Jatuh tempo', manual: true, render: (r) => (r.due_date ? <span className={r.remaining > 0 && r.due_date < todayISO() ? 'late' : ''}>{dateLong(r.due_date)}</span> : '-') },
                { label: 'Nominal awal', key: 'principal', manual: true, num: true, render: (r) => num(r.principal) }, { label: 'Bunga (%)', manual: true, num: true, render: (r) => r.interest_pct || '-' },
                { label: 'Nominal akhir', key: 'total', num: true, render: (r) => num(r.total) }, { label: kind === 'piutang' ? 'Nominal terbayar' : 'Nominal dibayarkan', key: 'paid', num: true, render: (r) => num(r.paid) },
                { label: kind === 'piutang' ? 'Pendapatan bunga' : 'Beban bunga', key: 'interest', num: true, render: (r) => num(r.interest) }, { label: 'Nominal sisa', key: 'remaining', num: true, render: (r) => <strong>{num(r.remaining)}</strong> },
                { label: 'Tindakan', render: (r) => (r.remaining <= 0 ? <Badge tone="ok">Lunas</Badge> : r.id ? <span className="row"><button className="btn btn-sm" disabled={!setup.data} onClick={() => setModal(r)}>Catat bayar</button>{!r.linked && <DelBtn onClick={() => del(`/debts/${r.id}`, `${t.noun} ${r.number}`)} />}</span> : <Link to={`/kelola/pesanan/${r.order_id}`}>Buka pesanan</Link>) },
              ]} />
          </div>
          <div className="card" style={{ marginTop: 20, maxWidth: 760 }}><div className="card-head"><h3>Summary per {t.party.toLowerCase()}</h3></div>
            <Sheet rows={summary} cols={[{ label: t.party, key: 'party' }, { label: 'Nominal akhir', num: true, render: (r) => num(r.total) }, { label: 'Terbayar', num: true, render: (r) => num(r.paid) }, { label: 'Sisa', num: true, render: (r) => num(r.remaining) }]} /></div>
        </>
      )}
      {modal === 'add' && <AddModal kind={kind} setup={setup.data} onClose={() => setModal(null)} onSaved={saved(`Data ${t.noun} dicatat.`)} />}
      {modal?.id && <PayModal debt={modal} setup={setup.data} onClose={() => setModal(null)} onSaved={saved('Pembayaran dicatat.')} />}
    </div>
  );
}
