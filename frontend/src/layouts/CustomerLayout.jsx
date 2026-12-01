import { NavLink, Outlet, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Avatar } from '../ui.jsx';

export function TopBrand() {
  return (
    <Link to="/" className="top-brand">
      <span className="brand-mark dark">FMK</span>
      <span className="brand-sub dark">Fathan Mubina Konveksi</span>
    </Link>
  );
}

export default function CustomerLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const link = (to, label, end) => <NavLink to={to} end={end} className={({ isActive }) => `top-link ${isActive ? 'active' : ''}`}>{label}</NavLink>;
  return (
    <div className="customer-shell">
      <header className="topbar">
        <div className="container topbar-inner">
          <TopBrand />
          <nav className="top-nav" aria-label="Menu pelanggan">
            {link('/akun', 'Pesanan saya', true)}
            {link('/akun/ajukan', 'Ajukan pesanan')}
            {link('/akun/tagihan', 'Tagihan')}
            {link('/akun/profil', 'Profil')}
          </nav>
          <div className="top-user">
            <Avatar name={user.name} tone="yellow" size={32} />
            <span className="hide-sm">{user.name}</span>
            <button className="link-btn" onClick={async () => { await logout(); nav('/'); }}>Keluar</button>
          </div>
        </div>
      </header>
      <main className="container customer-main"><Outlet /></main>
    </div>
  );
}
