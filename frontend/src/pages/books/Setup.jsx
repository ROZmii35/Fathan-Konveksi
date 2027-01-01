import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api.js';
import { Badge, ErrorBox, Field, Icon, Loading, Modal, Tabs, useAction, useLoad, useToast } from '../../ui.jsx';
import { AccountSelect, BOOKS, BooksHead, Sheet, isCash, useSetup } from './shared.jsx';

const isCost = (a) => ['Beban Pokok Pendapatan', 'Beban Operasional', 'Beban Lainnya'].includes(a.category);
const DEBIT = ['Kas & Bank', 'Akun Piutang', 'Persediaan', 'Aktiva Lancar Lainnya', 'Aktiva Tetap', 'Aktiva Lainnya', 'Beban Pokok Pendapatan', 'Beban Operasional', 'Beban Lainnya'];

function Company({ setup, onSaved }) {
  const [f, setF] = useState(setup.settings);
  useEffect(() => setF(setup.settings), [setup.settings]);
  const { busy, error, run } = useAction();
  const inp = (k, label, cls) => <Field label={label} className={cls}><input className="input" maxLength={300} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>;
  const cash = (k, label, hint) => <Field label={label} hint={hint}><AccountSelect accounts={setup.accounts} filter={isCash} value={f[k]} onChange={(v) => setF({ ...f, [k]: v })} /></Field>;
  return (
    <div className="card card-pad stack">
      <ErrorBox error={error} />
      <div className="card-title">Identitas usaha di laporan dan invoice</div>
      <div className="form-grid">{inp('company_name', 'Nama usaha')}{inp('company_contact', 'Kontak')}{inp('company_address', 'Alamat', 'full')}{inp('signer_name', 'Nama penanda tangan')}{inp('signer_title', 'Jabatan')}</div>
      <div className="card-title" style={{ marginTop: 24 }}>Rekening untuk invoice</div>
      <div className="form-grid">{inp('bank_name', 'Nama bank')}{inp('bank_branch', 'Cabang')}{inp('bank_beneficiary', 'Atas nama')}{inp('bank_account', 'Nomor rekening')}{inp('bank_swift', 'Swift code (opsional)')}</div>
      <div className="card-title" style={{ marginTop: 24 }}>Akun kas bawaan</div>
      <div className="form-grid">{cash('cash_transfer', 'Pembayaran transfer bank masuk ke')}{cash('cash_qris', 'Pembayaran QRIS masuk ke')}{cash('cash_tunai', 'Pembayaran tunai masuk ke')}{cash('cash_default', 'Buku kas tanpa akun khusus memakai', 'Mengubah akun ini juga mengubah laporan untuk transaksi lama.')}</div>
      <button className="btn btn-primary" disabled={busy} onClick={() => run(async () => { await api(`${BOOKS}/setup`, { method: 'PUT', body: f }); onSaved('Setup disimpan.'); })}>Simpan setup</button>
    </div>
  );
}

function Accounts({ setup, onSaved }) {
  const [q, setQ] = useState('');
  const [f, setF] = useState(null);
  const { busy, error, run } = useAction();
  const rows = useMemo(() => setup.accounts.filter((a) => `${a.code} ${a.name} ${a.category}`.toLowerCase().includes(q.toLowerCase())), [setup.accounts, q]);
  const cats = [...new Set(setup.accounts.map((a) => a.category))];
  return (
    <div className="card">
      <div className="card-head"><input className="input" style={{ width: 280 }} placeholder="Cari nomor, nama, atau kategori akun" value={q} onChange={(e) => setQ(e.target.value)} /><button className="btn btn-primary" onClick={() => setF({ code: '', name: '', category: 'Beban Operasional' })}><Icon name="plus" /> Tambah akun</button></div>
      <Sheet rows={rows} foot={`${rows.length} akun`} cols={[{ label: 'Nama akun', render: (a) => <>{a.name} {a.is_custom && <Badge>Tambahan</Badge>}</> }, { label: 'Nomor akun', key: 'code' }, { label: 'Aktivitas arus kas', key: 'cash_activity' }, { label: 'Kategori', key: 'category' }, { label: 'Jika nilai bertambah', render: (a) => (DEBIT.includes(a.category) ? 'Debet' : 'Kredit') }]} />
      {f && (
        <Modal title="Tambah akun" onClose={() => setF(null)} footer={<><button className="btn" onClick={() => setF(null)}>Batal</button><button className="btn btn-primary" disabled={busy} onClick={() => run(async () => { await api(`${BOOKS}/akun`, { method: 'POST', body: f }); setF(null); onSaved('Akun ditambahkan.'); })}>Simpan</button></>}>
          <ErrorBox error={error} />
          <Field label="Kategori"><select className="input" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{cats.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Nomor akun" hint={`Contoh format: ${setup.accounts.find((a) => a.category === f.category)?.code}`}><input className="input" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
          <Field label="Nama akun"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        </Modal>
      )}
    </div>
  );
}

function Employees() {
  const toast = useToast();
  const { data: d, error, reload } = useLoad(`${BOOKS}/gaji`);
  const [f, setF] = useState(null);
  const act = useAction();
  const save = () => act.run(async () => { const { id, ...body } = f; await api(`${BOOKS}/karyawan${id ? `/${id}` : ''}`, { method: id ? 'PUT' : 'POST', body }); setF(null); toast('Data karyawan disimpan.'); reload(); });
  if (!d) return error ? <ErrorBox error={error} /> : <Loading />;
  return (
    <div className="card">
      <div className="card-head"><h3>Karyawan</h3><button className="btn btn-primary" onClick={() => setF({ name: '', nik: '', position: 'Staff', is_active: true })}><Icon name="plus" /> Tambah karyawan</button></div>
      <Sheet rows={d.employees} empty="Belum ada karyawan." cols={[{ label: 'Nama karyawan', key: 'name' }, { label: 'NIK', key: 'nik' }, { label: 'Status / jabatan', key: 'position' }, { label: 'Keaktifan', render: (e) => <Badge tone={e.is_active ? 'ok' : 'muted'}>{e.is_active ? 'Aktif' : 'Nonaktif'}</Badge> }, { label: 'Tindakan', render: (e) => <button className="btn btn-sm" onClick={() => setF(e)}>Ubah</button> }]} />
      {f && (
        <Modal title={f.id ? 'Ubah karyawan' : 'Tambah karyawan'} onClose={() => setF(null)} footer={<><button className="btn" onClick={() => setF(null)}>Batal</button><button className="btn btn-primary" disabled={act.busy} onClick={save}>Simpan</button></>}>
          <ErrorBox error={act.error} />
          <Field label="Nama"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="NIK karyawan (nomor internal)"><input className="input" value={f.nik} onChange={(e) => setF({ ...f, nik: e.target.value })} /></Field>
          <Field label="Status / jabatan"><input className="input" value={f.position} onChange={(e) => setF({ ...f, position: e.target.value })} /></Field>
          <label className="check"><input type="checkbox" checked={f.is_active} onChange={(e) => setF({ ...f, is_active: e.target.checked })} /> Masih bekerja</label>
        </Modal>
      )}
    </div>
  );
}

function Categories({ setup, onSaved }) {
  const { error, run } = useAction();
  return (
    <div className="card"><ErrorBox error={error} />
      <Sheet rows={setup.categories} foot="Menentukan di baris mana pengeluaran Buku kas muncul pada Laba Rugi. Perubahan berlaku juga untuk transaksi lama."
        cols={[{ label: 'Kategori pengeluaran Buku kas', key: 'name' }, { label: 'Akun beban di laporan', width: 340, render: (c) => <AccountSelect accounts={setup.accounts} filter={isCost} value={c.account_code} onChange={(v) => v && run(async () => { await api(`${BOOKS}/kategori/${c.id}`, { method: 'PUT', body: { account_code: v } }); onSaved('Akun kategori diubah.'); })} /> }]} />
    </div>
  );
}

export default function Setup() {
  const toast = useToast();
  const [tab, setTab] = useState('usaha');
  const { data, error, reload } = useSetup();
  const saved = (m) => { toast(m); reload(); };
  return (
    <div className="page">
      <BooksHead title="Setup" />
      <div style={{ marginBottom: 16 }}><Tabs value={tab} onChange={setTab} items={[{ value: 'usaha', label: 'Usaha & rekening' }, { value: 'akun', label: 'Daftar akun' }, { value: 'karyawan', label: 'Karyawan' }, { value: 'kategori', label: 'Kategori pengeluaran' }]} /></div>
      <ErrorBox error={error} />
      {!data ? <Loading /> : tab === 'usaha' ? <Company setup={data} onSaved={saved} /> : tab === 'akun' ? <Accounts setup={data} onSaved={saved} /> : tab === 'karyawan' ? <Employees /> : <Categories setup={data} onSaved={saved} />}
    </div>
  );
}
