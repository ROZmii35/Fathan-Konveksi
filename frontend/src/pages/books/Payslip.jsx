import { useSearchParams } from 'react-router-dom';
import { Empty, ErrorBox, Loading, useLoad } from '../../ui.jsx';
import { dateLong } from '../../format.js';
import { BOOKS, BooksHead, PrintButton, YearSelect, num, useSetup, useYear } from './shared.jsx';

export default function Payslip() {
  const [year, setYear] = useYear();
  const [sp, setSp] = useSearchParams();
  const { data: d, error } = useLoad(`${BOOKS}/gaji?year=${year}`);
  const s = useSetup().data?.settings;
  const r = d?.rows.find((x) => String(x.id) === sp.get('id')) || d?.rows[0];
  return (
    <div className="page">
      <BooksHead title="Slip Gaji">
        {r && <select className="input" style={{ width: 280 }} value={r.id} onChange={(e) => setSp((p) => { p.set('id', e.target.value); return p; }, { replace: true })} aria-label="Karyawan dan tanggal">{d.rows.map((x) => <option key={x.id} value={x.id}>{x.name}, {dateLong(x.date)}</option>)}</select>}
        <YearSelect value={year} onChange={setYear} />{r && <PrintButton primary />}
      </BooksHead>
      <ErrorBox error={error} />
      {!d || !s ? <Loading /> : !r ? <Empty>Belum ada gaji yang dicatat tahun {year}.</Empty> : (
        <article className="card doc">
          <div className="doc-head"><div><div className="paper-company">{s.company_name}</div><p>{s.company_address}</p></div><h2>Salary Slip</h2></div>
          <dl className="kv" style={{ margin: '18px 0' }}><dt>Nama / NIK</dt><dd>{r.name}{r.nik && ` / ${r.nik}`}</dd><dt>Jabatan</dt><dd>{r.position}</dd><dt>Tanggal</dt><dd>{dateLong(r.date)}</dd></dl>
          <div className="slip-cols">
            <table className="report"><thead><tr><th colSpan={2}>Income</th></tr></thead><tbody>{[['Gaji pokok', r.base], ['Upah lembur', r.overtime], ['Allowance', r.allowance], ['Tunjangan / bonus', r.bonus]].map(([k, v]) => <tr key={k}><td>{k}</td><td className="num">{num(v)}</td></tr>)}<tr className="r-total"><td>Total income</td><td className="num">{num(r.gross)}</td></tr></tbody></table>
            <table className="report"><thead><tr><th colSpan={2}>Potongan</th></tr></thead><tbody>{[['Pajak', r.tax], ['Potongan absensi', r.absence], ['BPJS', r.bpjs], ['\u00a0', null]].map(([k, v]) => <tr key={k}><td>{k}</td><td className="num">{num(v)}</td></tr>)}<tr className="r-total"><td>Total potongan</td><td className="num">{num(r.gross - r.net)}</td></tr></tbody></table>
          </div>
          <div className="doc-foot"><div className="signature">Hormat kami,<div className="sign">{s.signer_name || '\u00a0'}</div><span className="muted">{s.signer_title}</span></div><div className="slip-net"><span>Gaji bersih diterima</span><strong className="big-money">Rp {num(r.net)}</strong></div></div>
        </article>
      )}
    </div>
  );
}
