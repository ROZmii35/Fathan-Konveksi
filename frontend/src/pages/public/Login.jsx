import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth, homeFor } from '../../auth.jsx';
import { ErrorBox, Field, Icon, useAction, useLoad } from '../../ui.jsx';

export function AuthShell({ children }) {
  return (
    <div className="auth-page">
      <Link to="/" className="auth-back"><Icon name="back" size={16} /> Kembali ke beranda</Link>
      <div className="auth-card">
        <div className="card">
          <div className="brand" style={{ padding: 0 }}>
            <span className="brand-mark">FMK</span>
            <span className="brand-sub">Fathan Mubina Konveksi</span>
          </div>
          {children}
        </div>
        <p className="small muted" style={{ textAlign: 'center', marginTop: 20 }}>© {new Date().getFullYear()} Fathan Mubina Konveksi</p>
      </div>
    </div>
  );
}

// Hanya izinkan redirect internal (cegah open redirect lewat ?next=).
const safeNext = (n) => (n && /^\/(?!\/|\\)[\w\-/]*$/.test(n) ? n : null);

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [f, setF] = useState({ identifier: '', password: '', remember: false });
  const [forgot, setForgot] = useState(false);
  const { busy, error, run } = useAction();
  const providers = useLoad('/auth/oidc/providers');
  const ssoError = params.get('error');

  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      const u = await login(f.identifier.trim(), f.password, f.remember);
      nav(safeNext(params.get('next')) || homeFor(u), { replace: true });
    });
  };

  return (
    <AuthShell>
      <h1>Masuk ke akun</h1>
      <p className="muted" style={{ marginTop: 0 }}>Untuk pemilik, staf, dan pelanggan FMK.</p>
      <form onSubmit={submit} className="stack" noValidate>
        {ssoError && <div className="alert alert-danger" role="alert"><Icon name="alert" /> {ssoError}</div>}
        <ErrorBox error={error} />
        <Field label="Email atau nomor WhatsApp">
          <input className="input" autoComplete="username" required value={f.identifier} onChange={(e) => setF({ ...f, identifier: e.target.value })} />
        </Field>
        <Field label="Kata sandi">
          <input className="input" type="password" autoComplete="current-password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        </Field>
        <div className="row-between">
          <label className="check"><input type="checkbox" checked={f.remember} onChange={(e) => setF({ ...f, remember: e.target.checked })} /> Ingat saya di perangkat ini</label>
          <button type="button" className="link-btn small" onClick={() => setForgot(true)}>Lupa kata sandi?</button>
        </div>
        {forgot && <div className="alert alert-info"><Icon name="key" /> Pelanggan: hubungi admin FMK lewat WhatsApp untuk atur ulang kata sandi. Staf: minta pemilik usaha. Atau masuk dengan SSO di bawah.</div>}
        <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? 'Memeriksa...' : 'Masuk'}</button>
      </form>
      {providers.data?.length > 0 && (
        <>
          <div className="divider">atau</div>
          <div className="stack">
            {providers.data.map((p) => (
              <a key={p.id} className="btn btn-block" href={`/api/auth/oidc/${encodeURIComponent(p.id)}/start${f.remember ? '?remember=1' : ''}`}>
                <Icon name="key" /> Masuk dengan {p.label}
              </a>
            ))}
          </div>
        </>
      )}
      <p style={{ textAlign: 'center', marginTop: 20 }}>Belum punya akun? <Link to="/daftar">Daftar sebagai pelanggan</Link></p>
      <p className="small muted" style={{ textAlign: 'center' }}>Akun staf dibuat oleh pemilik usaha. Hubungi pemilik jika Anda staf dan belum menerima akun.</p>
    </AuthShell>
  );
}
