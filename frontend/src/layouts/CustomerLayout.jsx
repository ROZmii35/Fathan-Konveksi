import { NavLink, Outlet, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Avatar, Icon } from '../ui.jsx';
import { Logo } from '../components.jsx';
import { RouteFade } from '../motion.jsx';

export function TopBrand() {
  return <Link to="/" className="top-brand" aria-label="Beranda FMK"><Logo /></Link>;
}

export default function CustomerLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const link = (to, icon, label, end) => (
    <NavLink to={to} end={end} className={({ isActive }) => `top-link ${isActive ? 'active' : ''}`}>
      <Icon name={icon} size={17} /> <span>{label}</span>
    </NavLink>
  );
  return (
    <div className="customer-shell">
      <header className="topbar">
        <div className="container topbar-inner">
          <TopBrand />
          <nav className="top-nav" aria-label="Menu pelanggan">
            {link('/akun', 'bag', 'Pesanan saya', true)}
            {link('/akun/ajukan', 'plus', 'Ajukan pesanan')}
            {link('/akun/tagihan', 'receipt', 'Tagihan')}
            {link('/akun/profil', 'user', 'Profil')}
          </nav>
          <div className="top-user">
            <Avatar name={user.name} tone="yellow" size={34} />
            <span className="hide-sm">{user.name}</span>
            <button className="icon-btn" title="Keluar" aria-label="Keluar" onClick={async () => { await logout(); nav('/'); }}>
              <Icon name="logout" />
            </button>
          </div>
        </div>
      </header>
      <main className="container customer-main"><RouteFade className="page-anim-wrap"><div className="page-anim"><Outlet /></div></RouteFade></main>
    </div>
  );
}
