import { useState } from 'react';
import { api } from '../../api.js';
import { Avatar, Badge, ErrorBox, Field, Icon, Loading, Modal, Tabs, useAction, useLoad, useToast } from '../../ui.jsx';
import { dateTime, dutyText, DUTY_LABEL } from '../../format.js';

const ROLE = { owner: 'Pemilik', admin: 'Admin', customer: 'Pelanggan' };

function DutyPicker({ value, onChange }) {
  return (
    <div className="stack">
      {Object.entries(DUTY_LABEL).map(([k, l]) => (
        <label key={k} className="check">
          <input type="checkbox" checked={value.includes(k)} onChange={(e) => onChange(e.target.checked ? [...value, k] : value.filter((x) => x !== k))} />
          <span><strong>{l}</strong><br /><span className="small muted">{{
            pesanan: 'Mencatat pesanan, membuat penawaran, mengelola katalog.',
            pembayaran: 'Mencatat DP/cicilan/pelunasan dan memverifikasi bukti transfer.',
            produksi: 'Memindahkan tahap jahitan dan mencatat pemakaian bahan.',
            stok: 'Mencatat bahan masuk/keluar dan batas minimum.',
            pelanggan: 'Melihat kontak lengkap dan mencatat interaksi pelanggan.',
          }[k]}</span></span>
        </label>
      ))}
    </div>
  );
}

function StaffModal({ onClose, onSaved }) {
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', duties: ['pesanan'] });
  const { busy, error, run } = useAction();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal title="Tambah akun staf" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Batal</button><button className="btn btn-primary" disabled={busy} onClick={() => run(async () => { await api('/users', { method: 'POST', body: f }); onSaved(); })}>Buat akun</button></>}>
      <ErrorBox error={error} />
      <div className="form-grid">
        <Field label="Nama"><input className="input" value={f.name} onChange={set('name')} /></Field>
        <Field label="Nomor WhatsApp"><input className="input" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Email" className="full"><input className="input" type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Kata sandi awal" hint="Minimal 8 karakter berisi huruf dan angka. Minta staf menggantinya setelah masuk." className="full"><input className="input" type="text" autoComplete="off" value={f.password} onChange={set('password')} /></Field>
      </div>
      <div className="field-label">Tugas (menentukan bagian yang bisa dibuka)</div>
      <DutyPicker value={f.duties} onChange={(duties) => setF({ ...f, duties })} />
    </Modal>
  );
}

function EditModal({ user: u, onClose, onSaved }) {
  const [duties, setDuties] = useState(u.duties);
  const { busy, error, run } = useAction();
  const patch = (body) => run(async () => { await api(`/users/${u.id}`, { method: 'PATCH', body }); onSaved(); });
  return (
    <Modal title={`Ubah akun ${u.name}`} onClose={onClose}>
      <ErrorBox error={error} />
      <dl className="kv">
        <dt>Peran</dt><dd>{ROLE[u.role]}</dd>
        <dt>Email</dt><dd>{u.email}</dd>
        <dt>WhatsApp</dt><dd>{u.phone || '-'}</dd>
        <dt>Login SSO</dt><dd>{u.sso ? 'Tertaut' : 'Tidak'}</dd>
      </dl>
      {u.role === 'admin' && (
        <>
          <div className="field-label">Tugas admin (atribut ABAC)</div>
          <DutyPicker value={duties} onChange={setDuties} />
          <button className="btn btn-primary" disabled={busy || !duties.length} onClick={() => patch({ duties })}>Simpan tugas</button>
          <p className="small muted">Mengubah tugas akan mengeluarkan staf dari semua perangkat agar hak akses baru langsung berlaku.</p>
        </>
      )}
      <div className="row wrap">
        {u.is_active
          ? <button className="btn btn-danger" disabled={busy} onClick={() => patch({ is_active: false })}>Nonaktifkan akun</button>
          : <button className="btn" disabled={busy} onClick={() => patch({ is_active: true })}>Aktifkan kembali</button>}
        {u.role === 'customer' && !u.email_verified && <button className="btn" disabled={busy} onClick={() => patch({ email_verified: true })}>Tandai terverifikasi</button>}
        {u.locked && <button className="btn" disabled={busy} onClick={() => patch({ unlock: true })}>Buka kunci login</button>}
      </div>
    </Modal>
  );
}

export default function Users() {
  const toast = useToast();
  const list = useLoad('/users');
  const matrix = useLoad('/access/matrix');
  const [tab, setTab] = useState('all');
  const [edit, setEdit] = useState(null);
  const [add, setAdd] = useState(false);
  const users = list.data || [];
  const count = (r) => users.filter((u) => u.role === r).length;
  const shown = users.filter((u) => tab === 'all' || u.role === tab);
  const cell = (v) => v === 'full' ? <span className="row" style={{ gap: 6 }}><span className="swatch" style={{ width: 9, height: 9, borderRadius: 9, background: 'var(--green-700)' }} />Penuh</span>
    : v === 'none' ? <span className="muted row" style={{ gap: 6 }}><span className="swatch" style={{ width: 9, height: 9, borderRadius: 9, background: '#fff' }} />Tidak ada</span>
      : <span className="row" style={{ gap: 6 }}><span className="swatch" style={{ width: 9, height: 9, borderRadius: 9, background: 'linear-gradient(90deg,var(--green-700) 50%,#fff 50%)' }} />{v}</span>;

  return (
    <div className="page">
      <div className="page-head">
        <div><h1 className="display">Pengguna dan hak akses</h1><p>Atur siapa yang bisa masuk dan bagian mana yang bisa mereka buka.</p></div>
        <button className="btn btn-primary" onClick={() => setAdd(true)}><Icon name="plus" /> Tambah akun staf</button>
      </div>
      <ErrorBox error={list.error} />
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-head">
          <h3>Akun terdaftar</h3>
          <Tabs value={tab} onChange={setTab} items={[
            { value: 'all', label: `Semua (${users.length})` }, { value: 'owner', label: `Pemilik (${count('owner')})` },
            { value: 'admin', label: `Admin (${count('admin')})` }, { value: 'customer', label: `Pelanggan (${count('customer')})` },
          ]} />
        </div>
        {list.loading && !list.data ? <Loading /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Nama</th><th>Peran</th><th>Status</th><th>Terakhir masuk</th><th className="right">Tindakan</th></tr></thead>
              <tbody>
                {shown.map((u) => (
                  <tr key={u.id}>
                    <td><div className="row"><Avatar name={u.name} tone={u.role === 'owner' ? 'yellow' : u.role === 'admin' ? 'green' : 'muted'} size={30} />
                      <div><strong>{u.name}</strong><div className="small muted">{u.role === 'customer' ? u.org || u.email : `WhatsApp ${u.phone}`}</div></div></div></td>
                    <td><strong>{ROLE[u.role]}</strong><div className="small muted">{u.role === 'owner' ? 'Super admin' : u.role === 'admin' ? dutyText(u.duties) : u.active_orders ? `${u.active_orders} pesanan berjalan` : 'Belum ada pesanan berjalan'}</div></td>
                    <td>{!u.is_active ? <Badge tone="muted">Nonaktif</Badge> : u.locked ? <Badge tone="danger">Terkunci</Badge> : u.role === 'customer' && !u.email_verified ? <Badge tone="warn">Belum verifikasi</Badge> : <Badge tone="ok">Aktif</Badge>}</td>
                    <td>{dateTime(u.last_login_at)}</td>
                    <td className="right">{u.role !== 'owner' && <button className="btn btn-sm" onClick={() => setEdit(u)}>Ubah</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {matrix.data && (
        <div className="card">
          <div className="card-head"><div><h3>Hak akses per peran</h3><div className="small muted">Admin tidak bisa melihat saldo kas, laba, dan laporan keuangan. Akses admin diperinci lagi oleh tugasnya.</div></div></div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Bagian</th><th>Pemilik</th><th>Admin</th><th>Pelanggan</th></tr></thead>
              <tbody>{matrix.data.matrix.map((m) => <tr key={m.section}><td><strong>{m.section}</strong></td><td>{cell(m.owner)}</td><td>{cell(m.admin)}</td><td>{cell(m.customer)}</td></tr>)}</tbody>
            </table>
          </div>
          <div className="table-foot">Aturan ABAC tambahan: pelanggan hanya bisa membuka pesanannya sendiri; pesanan yang sudah masuk produksi tidak bisa diubah; produksi baru boleh dimulai setelah DP tercatat; transaksi keuangan lebih dari 31 hari tidak bisa dihapus.</div>
        </div>
      )}
      {add && <StaffModal onClose={() => setAdd(false)} onSaved={() => { setAdd(false); toast('Akun staf dibuat.'); list.reload(); }} />}
      {edit && <EditModal user={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); toast('Akun diperbarui.'); list.reload(); }} />}
    </div>
  );
}
