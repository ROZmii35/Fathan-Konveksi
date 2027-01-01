import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { ErrorBox, Field, Icon, Loading, Modal, useAction, useLoad, useToast } from '../../ui.jsx';
import { MONTHS, dateShort, rp, todayISO } from '../../format.js';
import { AccountSelect, BOOKS, BooksHead, DelBtn, ExportButton, Legend, MoneyInput, Sheet, YearSelect, isCash, num, useRemove, useSetup, useYear } from './shared.jsx';

const INC = [['base', 'Gaji pokok'], ['overtime', 'Upah lembur'], ['allowance', 'Allowance'], ['bonus', 'Tunjangan / bonus']];
const CUT = [['tax', 'Pajak'], ['absence', 'Potongan absensi'], ['bpjs', 'BPJS']];
const QUARTER = ['I', 'II', 'III', 'IV'];

function PayrollModal({ employees, last, setup, onClose, onSaved }) {
  const [f, setF] = useState({ employee_id: '', date: todayISO(), pay_code: setup.settings.cash_default });
  const { busy, error, run } = useAction();
  const n = (k) => Number(f[k] || 0);
  const net = INC.reduce((s, [k]) => s + n(k), 0) - CUT.reduce((s, [k]) => s + n(k), 0);
  const pick = (id) => { const p = last(id); setF({ ...f, employee_id: id, base: p ? String(p.base) : '', bpjs: p ? String(p.bpjs) : '' }); };
  const save = () => run(async () => {
    await api(`${BOOKS}/gaji`, { method: 'POST', body: { employee_id: Number(f.employee_id), date: f.date, pay_code: f.pay_code, ...Object.fromEntries([...INC, ...CUT].map(([k]) => [k, n(k)])) } });
    onSaved();
  });
  const money = ([k, label]) => <Field key={k} label={label}><MoneyInput value={f[k]} onChange={(v) => setF({ ...f, [k]: v })} /></Field>;
  return (
    <Modal wide title="Catat gaji karyawan" onClose={onClose} footer={<><strong className="grow">Gaji bersih {rp(net)}</strong><button className="btn" onClick={onClose}>Batal</button><button className="btn btn-primary" disabled={busy || !f.employee_id} onClick={save}>Simpan</button></>}>
      <ErrorBox error={error} />
      <div className="form-grid">
        <Field label="Nama karyawan"><select className="input" value={f.employee_id} onChange={(e) => pick(e.target.value)}><option value="">Pilih karyawan</option>{employees.filter((e) => e.is_active).map((e) => <option key={e.id} value={e.id}>{e.name} - {e.position}</option>)}</select></Field>
        <Field label="Tanggal pencatatan"><input type="date" className="input" max={todayISO()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        {INC.map(money)}{CUT.map(money)}
        <Field label="Dibayar dari"><AccountSelect accounts={setup.accounts} filter={isCash} value={f.pay_code} onChange={(v) => setF({ ...f, pay_code: v })} /></Field>
      </div>
      {employees.length === 0 && <p className="small muted">Belum ada karyawan. Tambahkan dulu dari halaman <Link to="/kelola/setup">Setup</Link>.</p>}
    </Modal>
  );
}

export default function Payroll() {
  const toast = useToast();
  const [year, setYear] = useYear();
  const [open, setOpen] = useState(false);
  const { data: d, error, reload } = useLoad(`${BOOKS}/gaji?year=${year}`);
  const setup = useSetup();
  const del = useRemove(reload);
  const sum = (k) => num((d?.rows || []).reduce((s, r) => s + r[k], 0));
  const M = (label, key, manual) => ({ label, key, manual, num: true, render: (r) => num(r[key]) });
  const perMonth = MONTHS.map((m, i) => { const rs = (d?.rows || []).filter((r) => Number(r.date.slice(5, 7)) === i + 1); return { m, count: rs.length, gross: rs.reduce((s, r) => s + r.gross, 0), net: rs.reduce((s, r) => s + r.net, 0) }; }).filter((x) => x.count);
  return (
    <div className="page page-wide">
      <BooksHead title="Gaji Karyawan"><YearSelect value={year} onChange={setYear} /><ExportButton year={year} /><Link className="btn" to="/kelola/slip-gaji"><Icon name="file" /> Slip gaji</Link><button className="btn btn-primary" disabled={!d || !setup.data} onClick={() => setOpen(true)}><Icon name="plus" /> Catat gaji</button></BooksHead>
      <ErrorBox error={error || setup.error} />
      {!d ? <Loading /> : (
        <>
          <div className="card">
            <div className="card-head"><Legend /></div>
            <Sheet rows={d.rows} empty="Belum ada gaji tahun ini." total={{ name: 'Total', ...Object.fromEntries(['base', 'overtime', 'allowance', 'bonus', 'gross', 'tax', 'absence', 'bpjs', 'net'].map((k) => [k, sum(k)])) }}
              foot="Upah jahit borongan tetap dicatat sebagai pengeluaran di Buku kas, bukan di sini."
              cols={[{ label: 'Tanggal', manual: true, render: (r) => dateShort(r.date) }, { label: 'Bulan', render: (r) => MONTHS[Number(r.date.slice(5, 7)) - 1] }, { label: 'Kuartal', render: (r) => `Kuartal ${QUARTER[r.quarter - 1]}` }, { label: 'Tahun', render: (r) => r.date.slice(0, 4) },
                { label: 'Nama karyawan', key: 'name', manual: true, width: 140 }, { label: 'Status', key: 'position' }, ...INC.map(([k, l]) => M(l, k, true)), M('Gaji kotor', 'gross'), ...CUT.map(([k, l]) => M(l, k, true)), { label: 'Gaji bersih', key: 'net', num: true, render: (r) => <strong>{num(r.net)}</strong> },
                { label: 'Tindakan', render: (r) => <span className="row"><Link to={`/kelola/slip-gaji?id=${r.id}&tahun=${year}`}>Slip</Link><DelBtn onClick={() => del(`/gaji/${r.id}`, `gaji ${r.name}`)} /></span> }]} />
          </div>
          <div className="card" style={{ marginTop: 20, maxWidth: 640 }}><div className="card-head"><h3>Summary per bulan {year}</h3></div>
            <Sheet numbered={false} rows={perMonth} cols={[{ label: 'Bulan', key: 'm' }, { label: 'Karyawan dibayar', key: 'count', num: true }, M('Gaji kotor', 'gross'), M('Gaji bersih', 'net')]} /></div>
        </>
      )}
      {open && <PayrollModal employees={d.employees} last={(id) => d.rows.find((r) => String(r.employee_id) === String(id))} setup={setup.data} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); toast('Gaji dicatat.'); reload(); }} />}
    </div>
  );
}
