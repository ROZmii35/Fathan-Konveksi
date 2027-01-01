import { useState } from 'react';
import { ErrorBox, Loading, useLoad } from '../../ui.jsx';
import { MONTHS, dateShort } from '../../format.js';
import { AccountSelect, BOOKS, BooksHead, ExportButton, Sheet, YearSelect, num, useSetup, useYear } from './shared.jsx';

function Panel({ accounts, start, year }) {
  const [code, setCode] = useState(start);
  const { data: d, error } = useLoad(`${BOOKS}/buku-besar?code=${code}&year=${year}`);
  return (
    <div className="card">
      <div className="card-head"><div className="row grow"><span className="book-code">{code}</span><div className="grow"><AccountSelect accounts={accounts} value={code} onChange={(v) => v && setCode(v)} placeholder="Nama akun" /></div></div></div>
      <ErrorBox error={error} />
      {!d ? <Loading /> : (
        <>
          <div className="row-between ledger-total"><span>Saldo awal {num(d.opening)}</span><strong>Total balance: Rp {num(d.closing)}</strong></div>
          <Sheet rows={d.rows} empty="Belum ada transaksi di akun ini." cols={[
            { label: 'Tanggal', render: (r) => dateShort(r.date) }, { label: 'Bulan', render: (r) => MONTHS[Number(r.date.slice(5, 7)) - 1] }, { label: 'Tahun', render: (r) => r.date.slice(0, 4) },
            { label: 'Deskripsi transaksi', width: 190, render: (r) => <>{r.description}{r.order_number && <small className="muted"> ({r.order_number})</small>}</> },
            { label: 'Debet', num: true, render: (r) => num(r.debit) }, { label: 'Kredit', num: true, render: (r) => num(r.credit) }, { label: 'Balance', num: true, render: (r) => <strong>{num(r.balance)}</strong> }]} />
        </>
      )}
    </div>
  );
}

export default function GeneralLedger() {
  const [year, setYear] = useYear();
  const s = useSetup();
  return (
    <div className="page page-wide">
      <BooksHead title="Buku Besar"><YearSelect value={year} onChange={setYear} /><ExportButton year={year} /></BooksHead>
      <ErrorBox error={s.error} />
      {!s.data ? <Loading /> : <div className="page-grid ledger-grid"><Panel accounts={s.data.accounts} start="1-10100" year={year} /><Panel accounts={s.data.accounts} start="1-10004" year={year} /></div>}
    </div>
  );
}
