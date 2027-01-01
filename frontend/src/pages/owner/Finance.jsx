import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, download } from '../../api.js';
import { ErrorBox, Field, Icon, Loading, Modal, Tabs, useAction, useLoad, useToast } from '../../ui.jsx';
import { rp, dateShort, monthLabel, thisMonth, todayISO } from '../../format.js';

function lastMonths(n = 12) {
  const out = [];
  const d = new Date();
  for (let i = 0; i < n; i++) {
    const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

function TransactionModal({ onClose, onSaved }) {
  const cats = useLoad('/finance/expense-categories');
  const [f, setF] = useState({ direction: 'keluar', amount: '', date: todayISO(), description: '', category_id: '', source: 'whatsapp', pay_code: '' });
  const setup = useLoad('/finance/books/setup');
  const { busy, error, run } = useAction();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = () => run(async () => {
    const body = { direction: f.direction, amount: Number(String(f.amount).replace(/\D/g, '')), date: f.date, description: f.description };
    if (f.pay_code) body.pay_code = f.pay_code;
    if (f.direction === 'keluar') body.category_id = Number(f.category_id);
    else body.source = f.source;
    await api('/finance/transactions', { method: 'POST', body });
    onSaved();
  });
  return (
    <Modal title="Catat transaksi" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Batal</button><button className="btn btn-primary" disabled={busy} onClick={save}>Simpan</button></>}>
      <ErrorBox error={error} />
      <div className="chips">
        <button className={`chip ${f.direction === 'keluar' ? 'active' : ''}`} onClick={() => setF({ ...f, direction: 'keluar' })}>Kas keluar (pengeluaran)</button>
        <button className={`chip ${f.direction === 'masuk' ? 'active' : ''}`} onClick={() => setF({ ...f, direction: 'masuk' })}>Kas masuk (penjualan di luar web)</button>
      </div>
      <div className="form-grid">
        {f.direction === 'keluar' ? (
          <Field label="Kategori">
            <select className="input" value={f.category_id} onChange={set('category_id')}>
              <option value="">Pilih kategori</option>
              {(cats.data || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        ) : (
          <Field label="Sumber penjualan">
            <select className="input" value={f.source} onChange={set('source')}>
              <option value="whatsapp">WhatsApp</option><option value="instagram">Instagram</option><option value="langsung">Langsung di workshop</option><option value="lainnya">Lainnya</option><option value="modal">Setoran modal pemilik</option>
            </select>
          </Field>
        )}
        <Field label="Tanggal"><input type="date" className="input" max={todayISO()} value={f.date} onChange={set('date')} /></Field>
        <Field label="Nominal" className="full"><div className="input-prefix">Rp<input className="input" inputMode="numeric" value={f.amount} onChange={set('amount')} placeholder="0" /></div></Field>
        <Field label={f.direction === 'keluar' ? 'Dibayar dari' : 'Diterima di'} className="full">
          <select className="input" value={f.pay_code} onChange={set('pay_code')}>
            <option value="">Akun bawaan (diatur di Setup)</option>
            {(setup.data?.accounts || []).filter((a) => a.category === 'Kas & Bank').map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}
          </select>
        </Field>
        <Field label="Keterangan" className="full"><input className="input" value={f.description} onChange={set('description')} placeholder={f.direction === 'keluar' ? 'Contoh: Upah jahit minggu kedua' : 'Contoh: 20 pcs bergo lewat WhatsApp'} /></Field>
      </div>
      <p className="small muted">Pembayaran pesanan dari pelanggan tercatat otomatis dari menu pesanan, tidak perlu dicatat di sini. Gaji karyawan, aset, dan pembelian stok dicatat di halamannya masing-masing.</p>
    </Modal>
  );
}

export default function Finance() {
  const toast = useToast();
  const [month, setMonth] = useState(thisMonth());
  const [plMonth, setPlMonth] = useState(thisMonth());
  const [tab, setTab] = useState('all');
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const [modal, setModal] = useState(false);
  const book = useLoad(`/finance/cashbook?month=${month}`);
  const pl = useLoad(`/finance/profit-loss?month=${plMonth}`);
  const months = useMemo(() => lastMonths(), []);
  const { run, error: dlError } = useAction();

  const rows = useMemo(() => (book.data?.rows || []).filter((r) => (tab === 'all' || (tab === 'in' ? r.masuk : r.keluar))
    && (!cat || r.category === cat)
    && (!q || `${r.description} ${r.order_number || ''}`.toLowerCase().includes(q.toLowerCase()))), [book.data, tab, cat, q]);
  const cats = [...new Set((book.data?.rows || []).map((r) => r.category))];

  const remove = (r) => run(async () => {
    if (!window.confirm(`Hapus transaksi "${r.description}"?`)) return;
    await api(`/finance/${r.kind === 'expense' ? 'expenses' : 'incomes'}/${r.id}`, { method: 'DELETE' });
    toast('Transaksi dihapus.');
    book.reload(); pl.reload();
  });

  const b = book.data;
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="display">Buku kas</h1>
          <p>{monthLabel(month)}. Setiap pembayaran pelanggan terhubung ke nomor pesanannya.</p>
        </div>
        <div className="row wrap">
          <select className="input" style={{ width: 170 }} value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Bulan buku kas">
            {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
          <button className="btn" onClick={() => run(() => download(`/finance/report?month=${month}&format=pdf`))}><Icon name="download" /> Unduh laporan</button>
          <button className="btn btn-primary" onClick={() => setModal(true)}><Icon name="plus" /> Catat transaksi</button>
        </div>
      </div>
      <ErrorBox error={book.error || dlError} />
      {!b ? <Loading /> : (
        <>
          <div className="card" style={{ marginBottom: 20 }}>
            <div className="stat-grid">
              <div className="stat"><div className="stat-label">Saldo awal, {dateShort(b.start)}</div><div className="stat-value money">{rp(b.opening)}</div></div>
              <div className="stat"><div className="stat-label">Kas masuk</div><div className="stat-value money">{rp(b.masuk)}</div></div>
              <div className="stat"><div className="stat-label">Kas keluar</div><div className="stat-value money">{rp(b.keluar)}</div></div>
              <div className="stat"><div className="stat-label">Saldo {month === thisMonth() ? `sekarang, ${dateShort(todayISO())}` : `akhir, ${dateShort(b.end)}`}</div><div className="stat-value money">{rp(b.closing)}</div></div>
            </div>
          </div>

          <div className="card" style={{ marginBottom: 20 }}>
            <div className="card-head">
              <h3>Buku kas</h3>
              <div className="row wrap">
                <Tabs value={tab} onChange={setTab} items={[{ value: 'all', label: 'Semua' }, { value: 'in', label: 'Kas masuk' }, { value: 'out', label: 'Kas keluar' }]} />
                <select className="input" style={{ width: 170 }} value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Kategori">
                  <option value="">Semua kategori</option>{cats.map((c) => <option key={c}>{c}</option>)}
                </select>
                <input className="input" style={{ width: 230 }} placeholder="Cari keterangan atau nomor pesanan" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Tanggal</th><th>Keterangan</th><th>Kategori</th><th>No. pesanan</th><th className="num">Masuk</th><th className="num">Keluar</th><th className="num">Saldo</th><th /></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.key}>
                      <td>{dateShort(r.date)}</td>
                      <td><strong style={{ fontWeight: 500 }}>{r.description}</strong></td>
                      <td>{r.category}</td>
                      <td>{r.order_number ? <Link to={`/kelola/pesanan/${r.order_id}`}>{r.order_number}</Link> : <span className="muted">Tanpa pesanan</span>}</td>
                      <td className="num ok-text"><strong>{r.masuk ? rp(r.masuk) : ''}</strong></td>
                      <td className="num warn-text"><strong>{r.keluar ? rp(r.keluar) : ''}</strong></td>
                      <td className="num">{rp(r.balance)}</td>
                      <td>{['income', 'expense'].includes(r.kind) && <button className="icon-btn" title="Hapus" aria-label="Hapus transaksi" onClick={() => remove(r)}><Icon name="trash" size={16} /></button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows.length === 0 && <div className="empty">Belum ada transaksi.</div>}
            </div>
            <div className="table-foot">Menampilkan {rows.length} dari {b.rows.length} transaksi, {dateShort(b.start)} sampai {dateShort(b.end)}</div>
          </div>

          <div className="page-grid cols-2">
            <div className="card card-pad">
              <div className="row-between">
                <div className="card-title">Laba rugi {monthLabel(plMonth)}</div>
                <select className="input" style={{ width: 160 }} value={plMonth} onChange={(e) => setPlMonth(e.target.value)} aria-label="Bulan laba rugi">
                  {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
                </select>
              </div>
              <p className="small muted"><Link to="/kelola/laba-rugi">Buka laporan lengkap</Link>. Dihitung dari pesanan yang selesai di bulan itu, bukan dari uang yang masuk.</p>
              {pl.data && (
                <>
                  {pl.data.revenue.map((r) => <div key={r.label} className="list-row"><span>{r.label}</span><strong className="money">{rp(r.amount)}</strong></div>)}
                  {pl.data.costs.map((c) => <div key={c.category} className="list-row"><span>{c.category}</span><span className="money">-{rp(c.amount)}</span></div>)}
                  <div className="row-between" style={{ borderTop: '1.5px solid var(--ink)', paddingTop: 12, marginTop: 4 }}>
                    <strong>Laba bersih</strong>
                    <div className="right"><div className={`big-money money ${pl.data.net < 0 ? 'danger-text' : ''}`}>{rp(pl.data.net)}</div><div className="small muted">{pl.data.margin}% dari pendapatan</div></div>
                  </div>
                  <div className="row" style={{ marginTop: 16 }}>
                    <button className="btn" onClick={() => run(() => download(`/finance/report?month=${plMonth}&format=pdf`))}><Icon name="download" /> Unduh PDF</button>
                    <button className="btn" onClick={() => run(() => download(`/finance/report?month=${plMonth}&format=xlsx`))}><Icon name="download" /> Unduh Excel</button>
                  </div>
                </>
              )}
            </div>
            <div className="card card-pad">
              <div className="card-title">Kas keluar per kategori, {monthLabel(month)}</div>
              <div className="small muted">Total {rp(b.keluar)}</div>
              {b.expense_by_category.map((c) => (
                <div key={c.category} style={{ marginTop: 14 }}>
                  <div className="row-between small"><span>{c.category}</span><strong>{rp(c.amount)}</strong></div>
                  <div className="bar amber" style={{ marginTop: 6 }}><span style={{ width: `${(c.amount / (b.expense_by_category[0]?.amount || 1)) * 100}%` }} /></div>
                </div>
              ))}
              {b.expense_by_category.length === 0 && <div className="empty">Belum ada pengeluaran.</div>}
            </div>
          </div>
        </>
      )}
      {modal && <TransactionModal onClose={() => setModal(false)} onSaved={() => { setModal(false); toast('Transaksi dicatat.'); book.reload(); pl.reload(); }} />}
    </div>
  );
}
