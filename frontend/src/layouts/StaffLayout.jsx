import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Avatar, Icon } from '../ui.jsx';
import { dutyText } from '../format.js';

export function Brand({ light = true }) {
  return (
    <div className={`brand ${light ? 'brand-light' : ''}`}>
      <span className="brand-mark">FMK</span>
      <span className="brand-sub">Fathan Mubina Konveksi</span>
    </div>
  );
}

export default function StaffLayout() {
  const { user, can, logout } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const owner = user.role === 'owner';

  const item = (to, icon, label, end = false) => (
    <NavLink to={to} end={end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`} onClick={() => setOpen(false)}>
      <Icon name={icon} /> <span>{label}</span>
    </NavLink>
  );

  return (
    <div className="staff-shell">
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <Brand />
        <nav className="nav" aria-label="Menu utama">
          {owner && (
            <>
              {item('/kelola', 'grid', 'Ringkasan usaha', true)}
              {item('/kelola/keuangan', 'wallet', 'Keuangan dan laporan')}
              {item('/kelola/pengguna', 'shield', 'Pengguna dan hak akses')}
              {item('/kelola/audit', 'log', 'Audit trail')}
              <div className="nav-group">Operasional</div>
            </>
          )}
          {can('orders:read') && item('/kelola/produksi', 'scissors', owner ? 'Pesanan dan produksi' : 'Papan produksi')}
          {can('orders:write') && !owner && item('/kelola/pesanan/baru', 'plus', 'Catat pesanan')}
          {can('stock:read') && item('/kelola/stok', 'layers', 'Stok bahan')}
          {can('customers:read') && item('/kelola/pelanggan', 'users', 'Pelanggan')}
          {item('/kelola/produk', 'tag', 'Katalog produk')}
        </nav>
        <div className="sidebar-user">
          <Avatar name={user.name} tone="yellow" />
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
          <button className="icon-btn" onClick={() => setOpen(!open)} aria-label="Menu"><Icon name="log" /></button>
          <Brand light={false} />
        </div>
        <Outlet />
      </div>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
    </div>
  );
}
