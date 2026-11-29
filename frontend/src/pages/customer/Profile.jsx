import { useEffect, useState } from 'react';
import { api, session } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { ErrorBox, Field, Icon, Loading, useAction, useLoad, useToast } from '../../ui.jsx';

export default function Profile() {
  const { accept, reload } = useAuth();
  const toast = useToast();
  const prof = useLoad('/profile');
  const [f, setF] = useState(null);
  const [pw, setPw] = useState({ current: '', password: '', password2: '' });
  const save = useAction();
  const change = useAction();
  useEffect(() => { if (prof.data) setF({ name: prof.data.name, org: prof.data.org, phone: prof.data.phone, address: prof.data.address }); }, [prof.data]);
  if (!f) return prof.error ? <ErrorBox error={prof.error} /> : <Loading />;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <div>
      <div className="page-head"><div><h1 className="display">Profil</h1><p>Data ini dipakai di nota, tagihan, dan pengiriman pesanan.</p></div></div>
      <div className="page-grid cols-2">
        <div className="card card-pad stack">
          <div className="card-title">Data diri</div>
          <ErrorBox error={save.error} />
          <Field label="Nama lengkap"><input className="input" value={f.name} onChange={set('name')} /></Field>
          <Field label="Nama sekolah, instansi, atau komunitas"><input className="input" value={f.org} onChange={set('org')} /></Field>
          <Field label="Nomor WhatsApp"><input className="input" value={f.phone} onChange={set('phone')} /></Field>
          <Field label="Alamat kirim" hint="Disimpan terenkripsi (AES-256-GCM)."><textarea className="input" value={f.address} onChange={set('address')} /></Field>
          <Field label="Email"><input className="input" value={prof.data.email} disabled /></Field>
          <button className="btn btn-primary" disabled={save.busy} onClick={() => save.run(async () => { await api('/profile', { method: 'PUT', body: f }); await reload(); toast('Profil disimpan.'); })}>Simpan profil</button>
        </div>
        <div className="stack">
          <div className="card card-pad stack">
            <div className="card-title">{prof.data.has_password ? 'Ganti kata sandi' : 'Buat kata sandi'}</div>
            <ErrorBox error={change.error} />
            {prof.data.has_password && <Field label="Kata sandi lama"><input type="password" className="input" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>}
            <Field label="Kata sandi baru" hint="Minimal 8 karakter, huruf dan angka."><input type="password" className="input" autoComplete="new-password" value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} /></Field>
            <Field label="Ulangi kata sandi baru"><input type="password" className="input" autoComplete="new-password" value={pw.password2} onChange={(e) => setPw({ ...pw, password2: e.target.value })} /></Field>
            <button className="btn" disabled={change.busy} onClick={() => change.run(async () => {
              if (pw.password !== pw.password2) throw new Error('Ulangi kata sandi belum sama.');
              const r = await api('/auth/change-password', { method: 'POST', body: { current: pw.current, password: pw.password } });
              session.set(r.access_token); accept(r);
              setPw({ current: '', password: '', password2: '' });
              toast('Kata sandi diganti. Sesi di perangkat lain sudah dikeluarkan.');
              prof.reload();
            })}>Simpan kata sandi</button>
          </div>
          <div className="card card-pad">
            <div className="card-title"><Icon name="shield" size={16} /> Keamanan akun</div>
            <ul className="small" style={{ paddingLeft: 18, color: 'var(--ink-2)' }}>
              <li>Login SSO (OpenID Connect): {prof.data.sso ? 'tertaut' : 'belum tertaut'}</li>
              <li>Email {prof.data.email_verified ? 'terverifikasi' : 'belum terverifikasi'}</li>
              <li>Nomor WhatsApp dan alamat Anda disimpan terenkripsi di server.</li>
              <li>Akun terkunci 15 menit setelah 5 kali salah kata sandi.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
