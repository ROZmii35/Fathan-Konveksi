import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Avatar, Icon } from '../ui.jsx';
import { Logo } from '../components.jsx';
import { RouteFade } from '../motion.jsx';
import { dutyText } from '../format.js';

// Dipakai halaman lain (mis. bar atas di layar kecil).
export function Brand({ light = true }) {
  return <Logo light={light} />;
}

const COLLAPSE_KEY = 'fmk.sidebar.collapsed';

export default function StaffLayout() {
  const { user, can, logout } = useAuth();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const navRef = useRef(null);
  const [ind, setInd] = useState({ y: 0, h: 0, on: false });
  const owner = user.role === 'owner';

  // Sorotan menu aktif yang bergeser halus mengikuti rute.
  const measure = useCallback(() => {
    const el = navRef.current?.querySelector('.nav-item.active');
    if (!el) { setInd((s) => ({ ...s, on: false })); return; }
    setInd({ y: el.offsetTop, h: el.offsetHeight, on: true });
  }, []);
  useLayoutEffect(() => { measure(); }, [pathname, collapsed, measure]);
  useEffect(() => {
    window.addEventListener('resize', measure);
    const t = setTimeout(measure, 400); // setelah transisi lebar sidebar
    return () => { window.removeEventListener('resize', measure); clearTimeout(t); };
  }, [measure, collapsed]);

  useEffect(() => { localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0'); }, [collapsed]);
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const item = (to, icon, label, end = false) => (
    <NavLink to={to} end={end} data-label={label} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
      <Icon name={icon} size={19} /> <span className="nav-label">{label}</span>
    </NavLink>
  );

  const ops = [
    can('orders:read') && item('/kelola/produksi', 'scissors', owner ? 'Pesanan dan produksi' : 'Papan produksi'),
    can('orders:write') && !owner && item('/kelola/pesanan/baru', 'plus', 'Catat pesanan'),
    can('stock:read') && item('/kelola/stok', 'layers', 'Stok bahan'),
    can('customers:read') && item('/kelola/pelanggan', 'users', 'Pelanggan'),
    item('/kelola/produk', 'tag', 'Katalog produk'),
  ].filter(Boolean);

  return (
    <div className="staff-shell">
      <aside className={`sidebar ${open ? 'open' : ''} ${collapsed ? 'collapsed' : ''}`} aria-label="Navigasi staf">
        <div className="sb-top">
          <Logo light compact={false} />
          <button className="sb-collapse" onClick={() => setCollapsed((c) => !c)} aria-label={collapsed ? 'Lebarkan menu' : 'Ciutkan menu'} title={collapsed ? 'Lebarkan menu' : 'Ciutkan menu'}>
            <Icon name="chevronLeft" size={14} />
          </button>
        </div>
        <nav className="nav" aria-label="Menu utama" ref={navRef}>
          <span className={`nav-indicator ${ind.on ? 'on' : ''}`} style={{ transform: `translateY(${ind.y}px)`, height: ind.h }} aria-hidden="true" />
          {owner && (
            <>
              <div className="nav-group">Usaha</div>
              {item('/kelola', 'grid', 'Ringkasan usaha', true)}
              {item('/kelola/keuangan', 'wallet', 'Keuangan dan laporan')}
            </>
          )}
          <div className="nav-group">Operasional</div>
          {ops}
          {owner && (
            <>
              <div className="nav-group">Keamanan</div>
              {item('/kelola/pengguna', 'shield', 'Pengguna dan hak akses')}
              {item('/kelola/audit', 'log', 'Audit trail')}
            </>
          )}
        </nav>
        <div className="sidebar-user">
          <Avatar name={user.name} tone="yellow" size={36} />
          <div className="sidebar-user-text">
            <strong>{user.name}</strong>
            <span>{owner ? 'Super admin' : `Admin · ${dutyText(user.duties)}`}</span>
          </div>
          <button className="icon-btn light" title="Keluar" aria-label="Keluar" onClick={async () => { await logout(); nav('/masuk'); }}>
            <Icon name="logout" />
          </button>
        </div>
      </aside>
      <div className="staff-main">
        <div className="mobile-bar">
          <button className="icon-btn" onClick={() => setOpen(!open)} aria-label="Buka menu" aria-expanded={open}><Icon name="menu" size={22} /></button>
          <Logo />
        </div>
        <RouteFade><Outlet /></RouteFade>
      </div>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
    </div>
  );
}
