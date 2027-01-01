import { useState } from 'react';
import { api } from '../../api.js';
import { ErrorBox, Field, Icon, Loading, Modal, useAction, useLoad, useToast } from '../../ui.jsx';
import { MONTHS, dateLong, rp, todayISO } from '../../format.js';
import { AccountSelect, BOOKS, BooksHead, DelBtn, ExportButton, Legend, MoneyInput, Sheet, isCash, num, thisYear, useRemove, useSetup } from './shared.jsx';

function AssetModal({ types, next, setup, onClose, onSaved }) {
  const [f, setF] = useState({ code: next, name: '', account_code: '1-10704', purchase_date: todayISO(), amount: '', life_years: '5', residual: '', contra_code: setup.settings.cash_default });
  const { busy, error, run } = useAction();
  const set = (k) => (v) => setF({ ...f, [k]: v?.target ? v.target.value : v });
  const land = f.account_code === '1-10700';
  const perMonth = land ? 0 : Math.max((Number(f.amount || 0) - Number(f.residual || 0)) / (Number(f.life_years || 0) * 12 || 1), 0);
  const save = () => run(async () => { await api(`${BOOKS}/aset`, { method: 'POST', body: { ...f, amount: Number(f.amount), life_years: Number(f.life_years || (land ? 1 : 0)), residual: Number(f.residual || 0) } }); onSaved(); });
  return (
    <Modal wide title="Tambah aset" onClose={onClose} footer={<><strong className="grow">Depresiasi {rp(perMonth)} per bulan</strong><button className="btn" onClick={onClose}>Batal</button><button className="btn btn-primary" disabled={busy} onClick={save}>Simpan</button></>}>
      <ErrorBox error={error} />
      <div className="form-grid">
        <Field label="Kode aset"><input className="input" value={f.code} onChange={set('code')} /></Field>
        <Field label="Nama aset"><input className="input" value={f.name} onChange={set('name')} placeholder="Contoh: Mesin jahit" /></Field>
        <Field label="Jenis aset"><select className="input" value={f.account_code} onChange={set('account_code')}>{types.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</select></Field>
        <Field label="Tanggal pembelian"><input type="date" className="input" max={todayISO()} value={f.purchase_date} onChange={set('purchase_date')} /></Field>
        <Field label="Nominal"><MoneyInput value={f.amount} onChange={set('amount')} /></Field>
        <Field label="Nilai akhir residu"><MoneyInput value={f.residual} onChange={set('residual')} /></Field>
        {!land && <Field label="Umur manfaat (tahun)"><input className="input" type="number" min="0.5" step="0.5" value={f.life_years} onChange={set('life_years')} /></Field>}
        <Field label="Dibayar dari"><AccountSelect accounts={setup.accounts} filter={isCash} value={f.contra_code} onChange={set('contra_code')} extra={<option value="3-30999">Sudah dimiliki sebelumnya (saldo awal)</option>} /></Field>
      </div>
    </Modal>
  );
}

export default function Assets() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const { data: d, error, reload } = useLoad(`${BOOKS}/aset`);
  const setup = useSetup();
  const del = useRemove(reload);
  const M = (label, key, manual) => ({ label, key, manual, num: true, render: (r) => num(r[key]) });
  const sum = (k) => num((d?.rows || []).reduce((s, r) => s + r[k], 0));
  const used = (d?.rows || []).map((r) => Number(/^AS(\d+)$/.exec(r.code)?.[1] || 0));
  return (
    <div className="page page-wide">
      <BooksHead title="Aset & Depresiasi"><ExportButton year={thisYear()} /><button className="btn btn-primary" disabled={!d || !setup.data} onClick={() => setOpen(true)}><Icon name="plus" /> Tambah aset</button></BooksHead>
      <ErrorBox error={error || setup.error} />
      {!d ? <Loading /> : (
        <>
          <div className="card"><div className="card-head"><Legend /></div>
            <Sheet rows={d.rows} empty="Belum ada aset." total={{ name: 'Total', ...Object.fromEntries(['amount', 'residual', 'per_year', 'accumulated', 'book_value', 'per_month'].map((k) => [k, sum(k)])) }} foot="Depresiasi dihitung garis lurus dan masuk ke laporan setiap akhir bulan. Umur berjalan bertambah sendiri."
              cols={[{ label: 'Kode', key: 'code', manual: true }, { label: 'Nama aset', key: 'name', manual: true, width: 170 }, { label: 'Jenis aset', key: 'type', manual: true }, { label: 'Tanggal pembelian', manual: true, render: (r) => dateLong(r.date) }, M('Nominal', 'amount', true),
                { label: 'Umur manfaat (thn)', key: 'life_years', manual: true, num: true }, M('Nilai akhir residu', 'residual', true), M('Depresiasi / thn', 'per_year'), { label: 'Umur berjalan (thn)', num: true, render: (r) => r.age_years.toLocaleString('id-ID', { maximumFractionDigits: 1 }) },
                M('Akumulasi depresiasi', 'accumulated'), M('Nilai residu aset', 'book_value'), M('Depresiasi / bulan', 'per_month'), { label: 'Tindakan', render: (r) => <DelBtn onClick={() => del(`/aset/${r.id}`, `aset ${r.name}`)} /> }]} /></div>
          <div className="page-grid cols-2" style={{ marginTop: 20 }}>
            <div className="card"><div className="card-head"><h3>Depresiasi berdasarkan jenis aset</h3></div><Sheet numbered={false} rows={d.by_type} cols={[{ label: 'Jenis', key: 'type' }, M('Nominal', 'amount'), M('Akumulasi', 'accumulated'), M('Nilai residu', 'book_value')]} /></div>
            <div className="card"><div className="card-head"><h3>Depresiasi per bulan {d.year}</h3></div><Sheet numbered={false} rows={MONTHS.map((m, i) => ({ m, i }))} cols={[{ label: 'Bulan', key: 'm' }, ...d.per_month.map((t) => ({ label: t.type, num: true, render: (r) => num(t.months[r.i]) }))]} /></div>
          </div>
        </>
      )}
      {open && <AssetModal types={d.types} next={`AS${String(Math.max(0, ...used) + 1).padStart(3, '0')}`} setup={setup.data} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); toast('Aset dicatat.'); reload(); }} />}
    </div>
  );
}
