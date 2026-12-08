import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth, homeFor } from '../../auth.jsx';
import { ErrorBox, Field, Icon, useAction, useColors, useLoad } from '../../ui.jsx';
import { Logo } from '../../components.jsx';

export function AuthShell({ children }) {
  const colors = useColors();
  return (
    <div className="auth-page">
      <aside className="auth-side">
        <Link to="/" aria-label="Beranda FMK" style={{ textDecoration: 'none' }}><Logo light /></Link>
        <div>
          <h2>Pesanan hijab dan seragam, <em>tercatat rapi</em> dari DP sampai serah terima.</h2>
          <p>Masuk untuk memantau tahap jahitan, tagihan, dan riwayat pesanan Anda, atau mengelola produksi bila Anda staf FMK.</p>
          <div className="auth-swatches" aria-hidden="true">
            {colors.slice(0, 9).map((c, i) => <span key={c.name} style={{ background: c.hex, '--i': i }} />)}
          </div>
        </div>
        <small style={{ color: 'rgba(234,243,237,.5)' }}>© {new Date().getFullYear()} Fathan Mubina Konveksi</small>
      </aside>
      <main className="auth-main">
        <Link to="/" className="auth-back"><Icon name="back" size={16} /> Kembali ke beranda</Link>
        <div className="auth-card">
          <div className="auth-mobile-logo"><Logo /></div>
          <div className="card">{children}</div>
        </div>
      </main>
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
