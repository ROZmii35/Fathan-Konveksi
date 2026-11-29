import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth.jsx';
import { ErrorBox, Field, useAction } from '../../ui.jsx';
import { AuthShell } from './Login.jsx';

export default function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ name: '', org: '', phone: '', email: '', password: '', password2: '', consent: false });
  const [show, setShow] = useState(false);
  const { busy, error, run, setError } = useAction();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const fieldErr = (k) => error?.details?.find((d) => d.field === k)?.message;

  const submit = (e) => {
    e.preventDefault();
    if (f.password !== f.password2) return setError(new Error('Ulangi kata sandi belum sama.'));
    run(async () => {
      const { password2, ...body } = f;
      void password2;
      await register(body);
      nav('/akun', { replace: true });
    });
  };

  return (
    <AuthShell>
      <h1>Buat akun pelanggan</h1>
      <p className="muted" style={{ marginTop: 0 }}>Dengan akun, Anda bisa mengajukan pesanan, memantau tahap jahitan, dan melihat tagihan.</p>
      <form onSubmit={submit} className="stack" noValidate>
        <ErrorBox error={error && !error.details ? error : null} />
        <Field label="Nama lengkap" error={fieldErr('name')}><input className="input" autoComplete="name" value={f.name} onChange={set('name')} /></Field>
        <Field label="Nama sekolah, instansi, atau komunitas (opsional)" hint="Tampil sebagai nama pemesan di nota dan tagihan.">
          <input className="input" autoComplete="organization" value={f.org} onChange={set('org')} />
        </Field>
        <Field label="Nomor WhatsApp" hint="Untuk penawaran dan kabar pesanan." error={fieldErr('phone')}>
          <input className="input" inputMode="tel" autoComplete="tel" placeholder="0812xxxxxxxx" value={f.phone} onChange={set('phone')} />
        </Field>
        <Field label="Email" error={fieldErr('email')}><input className="input" type="email" autoComplete="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Kata sandi" hint="Minimal 8 karakter, berisi huruf dan angka." error={fieldErr('password')}>
          <input className="input" type={show ? 'text' : 'password'} autoComplete="new-password" value={f.password} onChange={set('password')} />
        </Field>
        <Field label="Ulangi kata sandi"><input className="input" type={show ? 'text' : 'password'} autoComplete="new-password" value={f.password2} onChange={set('password2')} /></Field>
        <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Tampilkan kata sandi</label>
        <label className="check"><input type="checkbox" checked={f.consent} onChange={set('consent')} /> Saya setuju data ini dipakai FMK untuk mengurus pesanan dan tagihan saya.</label>
        {fieldErr('consent') && <span className="field-error">{fieldErr('consent')}</span>}
        <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? 'Membuat akun...' : 'Buat akun'}</button>
      </form>
      <p style={{ textAlign: 'center', marginTop: 20 }}>Sudah punya akun? <Link to="/masuk">Masuk</Link></p>
      <p className="small muted" style={{ textAlign: 'center' }}>Staf FMK tidak perlu mendaftar di sini. Akun staf dibuat oleh pemilik usaha.</p>
    </AuthShell>
  );
}
