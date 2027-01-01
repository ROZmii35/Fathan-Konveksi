// Laba Rugi, Neraca, Arus Kas: kiri laporan per bulan, kanan akumulasi (YTD), plus rincian 12 bulan.
import { Fragment, useState } from 'react';
import { ErrorBox, Loading, Tabs, useLoad } from '../../ui.jsx';
import { MONTHS, dateLong, todayISO } from '../../format.js';
import { BOOKS, BooksHead, ExportButton, MonthSelect, PrintButton, YearSelect, num, nowMonth, pctText, thisYear, useYear } from './shared.jsx';
import ProjectProfit from './ProjectProfit.jsx';

const visible = (rows, hide) => (hide ? rows.filter((r) => r.type !== 'acct' || !r.code || r.ytd || r.months.some(Boolean)) : rows);
const endOf = (y, m) => { const t = todayISO(); const d = `${y}-${String(m).padStart(2, '0')}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`; return d > t ? t : d; };

function Paper({ title, subtitle, column, rows, pick, settings }) {
  return (
    <section className="card paper">
      <header>
        <div className="paper-company">{settings?.company_name || 'Fathan Mubina Konveksi'}</div>
        <strong>{title}</strong>
        <div>{subtitle}</div>
        <div className="muted">(dalam IDR)</div>
      </header>
      <table className="report">
        <thead><tr><th colSpan={2}>Tanggal cetak {dateLong(todayISO())}</th><th className="num">{column}</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (r.type === 'head'
            ? <tr key={i} className={`r-head l${r.level}`}><td colSpan={3}>{r.label}</td></tr>
            : <tr key={i} className={`r-${r.type}`}>{r.code ? <><td className="code">{r.code}</td><td>{r.label}</td></> : <td colSpan={2}>{r.label}</td>}<td className={`num ${pick(r) < 0 ? 'danger-text' : ''}`}>{num(pick(r))}</td></tr>))}
        </tbody>
      </table>
      <footer>Dibuat oleh,<div className="sign">{settings?.signer_name || '\u00a0'}</div><span className="muted">{settings?.signer_title}</span></footer>
    </section>
  );
}

function Wide({ rows }) {
  return (
    <div className="card table-wrap sheet-wrap">
      <table className="table sheet report-wide">
        <thead><tr><th className="auto">No. akun</th><th className="auto">Pos</th><th className="auto num">YTD</th>{MONTHS.map((m) => <th key={m} className="auto num">{m}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (r.type === 'head'
            ? <tr key={i} className="r-head"><td /><td>{r.label}</td><td colSpan={13} /></tr>
            : <tr key={i} className={`r-${r.type}`}><td className="code">{r.code}</td><td>{r.label}</td><td className="num"><strong>{num(r.ytd)}</strong></td>{r.months.map((v, k) => <td key={k} className="num">{num(v)}</td>)}</tr>))}
        </tbody>
      </table>
    </div>
  );
}

const CONFIG = {
  'laba-rugi': { title: 'Laba Rugi', name: 'LAPORAN LABA RUGI', sub: (y, m) => `Periode dari 1 ${MONTHS[m - 1]} ${y} sampai ${dateLong(endOf(y, m))}` },
  neraca: { title: 'Neraca', name: 'LAPORAN NERACA', sub: (y, m) => `Posisi per ${dateLong(endOf(y, m))}` },
  'arus-kas': { title: 'Arus Kas', name: 'LAPORAN ARUS KAS', sub: (y, m) => `Periode dari 1 ${MONTHS[m - 1]} ${y} sampai ${dateLong(endOf(y, m))}` },
};

export default function Report({ kind }) {
  const c = CONFIG[kind];
  const [year, setYear] = useYear();
  const [month, setMonth] = useState(nowMonth());
  const [view, setView] = useState('main');
  const [hide, setHide] = useState(false);
  const { data: d, error } = useLoad(`${BOOKS}/${kind}?year=${year}`);
  const setup = useLoad(`${BOOKS}/setup`);
  const rows = d && visible(d.rows, hide);
  const settings = setup.data?.settings;
  const tabs = [{ value: 'main', label: 'Per bulan & YTD' }, { value: 'wide', label: 'Rincian 12 bulan' }];
  if (kind === 'laba-rugi') tabs.push({ value: 'overview', label: 'Overview per bulan' }, { value: 'project', label: 'Per pesanan' });
  const future = year === thisYear() && month > nowMonth();

  return (
    <div className="page page-wide">
      <BooksHead title={c.title}><MonthSelect value={month} onChange={setMonth} /><YearSelect value={year} onChange={setYear} years={d?.years} /><ExportButton year={year} /><PrintButton /></BooksHead>
      <div className="row-between wrap no-print" style={{ marginBottom: 16 }}>
        <Tabs value={view} onChange={setView} items={tabs} />
        {['main', 'wide'].includes(view) && <label className="check"><input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} /> Sembunyikan akun kosong</label>}
      </div>
      <ErrorBox error={error} />
      {view === 'project' ? <ProjectProfit orders={setup.data?.orders} settings={settings} /> : !d ? <Loading /> : (
        <Fragment>
          {kind === 'neraca' && !d.balanced && <div className="alert alert-danger" style={{ marginBottom: 16 }}>Total aset tidak sama dengan total liabilitas dan modal. Hubungi tim pengembang.</div>}
          {future && view === 'main' && <div className="alert alert-info no-print" style={{ marginBottom: 16 }}>Bulan {MONTHS[month - 1]} {year} belum berjalan, jadi laporannya masih kosong.</div>}
          {view === 'main' && (
            <div className="page-grid paper-grid">
              <Paper title={c.name} subtitle={c.sub(year, month)} column={MONTHS[month - 1]} rows={rows} pick={(r) => r.months[month - 1]} settings={settings} />
              <Paper title={c.name} subtitle={`Year to date (YTD) ${year}`} column="YTD" rows={rows} pick={(r) => r.ytd} settings={settings} />
            </div>
          )}
          {view === 'wide' && <Wide rows={rows} />}
          {view === 'overview' && d.overview && (
            <div className="card table-wrap sheet-wrap">
              <table className="table sheet">
                <thead><tr><th className="auto">Bulan</th><th className="auto num">Revenue</th><th className="auto num">Beban usaha</th><th className="auto num">Laba rugi</th><th className="auto num">Revenue MoM</th></tr></thead>
                <tbody>{d.overview.map((o) => <tr key={o.month}><td>{MONTHS[o.month - 1]}</td><td className="num">{num(o.revenue)}</td><td className="num">{num(o.expenses)}</td><td className={`num ${o.net < 0 ? 'danger-text' : ''}`}>{num(o.net)}</td><td className="num">{pctText(o.mom)}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </Fragment>
      )}
    </div>
  );
}
