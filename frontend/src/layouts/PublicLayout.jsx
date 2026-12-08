import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth, homeFor } from '../auth.jsx';
import { Icon, useLoad, waLink } from '../ui.jsx';
import { Logo } from '../components.jsx';
import { Reveal, useScrollOnRoute } from '../motion.jsx';

const NAV = [
  ['/', 'Beranda', true],
  ['/tentang', 'Tentang Kami'],
  ['/#produk', 'Produk dan Bahan'],
  ['/galeri', 'Galeri Karya'],
  ['/#cara-pesan', 'Alur Kerja'],
  ['#kontak', 'Kontak'],
];

export function useBusiness() {
  return useLoad('/public/business');
}

function NavItem({ to, label, end, onClick }) {
  const { pathname, hash } = useLocation();
  if (to.includes('#')) {
    const [path, h] = to.split('#');
    const active = (path || pathname) === pathname && hash === `#${h}`;
    return <Link to={to.startsWith('#') ? `${pathname}${to}` : to} className={active ? 'active' : ''} onClick={onClick}>{label}</Link>;
  }
  return <NavLink to={to} end={end} className={({ isActive }) => (isActive && !hash ? 'active' : '')} onClick={onClick}>{label}</NavLink>;
}

export function SiteHeader() {
  const { user } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => { setOpen(false); }, [pathname, hash]);

  const actions = user
    ? <Link className="btn btn-primary hide-md" to={homeFor(user)}>Buka akun saya <Icon name="arrowRight" size={16} className="icon-slide" /></Link>
    : (
      <>
        <Link className="btn hide-md" style={{ border: 0, background: 'transparent' }} to="/masuk">Masuk</Link>
        <Link className="btn btn-primary hide-md" to="/daftar">Konsultasi pesanan</Link>
      </>
    );

  return (
    <header className={`site-header ${scrolled ? 'scrolled' : ''}`}>
      <div className="container site-header-inner">
        <Link to="/" className="top-brand" aria-label="Beranda FMK"><Logo /></Link>
        <nav className="site-nav" aria-label="Navigasi">
          {NAV.map(([to, label, end]) => <NavItem key={to} to={to} label={label} end={end} />)}
        </nav>
        <div className="site-actions">
          {actions}
          <button className="icon-btn menu-toggle" onClick={() => setOpen((o) => !o)} aria-label="Buka menu" aria-expanded={open}>
            <Icon name={open ? 'close' : 'menu'} size={22} />
          </button>
        </div>
        {open && (
          <nav className="mobile-menu" aria-label="Navigasi">
            {NAV.map(([to, label, end]) => <NavItem key={to} to={to} label={label} end={end} onClick={() => setOpen(false)} />)}
            {user && <Link className="btn btn-primary" to={homeFor(user)}>Buka akun saya</Link>}
            {!user && <Link className="btn" to="/masuk">Masuk</Link>}
            {!user && <Link className="btn btn-primary" to="/daftar">Konsultasi pesanan</Link>}
          </nav>
        )}
      </div>
    </header>
  );
}

export function CtaBand({ wa }) {
  const { user } = useAuth();
  return (
    <section className="container">
      <Reveal className="cta-band">
        <span className="eyebrow light">Siap mulai produksi</span>
        <h2>Wujudkan seragam dan hijab yang nyaman, rapi, dan tepat waktu.</h2>
        <p>Kirim model, jumlah, dan pilihan bahan Anda. Admin FMK menghitung harga dan tenggat, lalu setiap tahap jahitan bisa Anda pantau dari akun.</p>
        <div className="row wrap">
          {wa && <a className="btn btn-yellow btn-lg" href={waLink(wa, 'Assalamualaikum, saya mau konsultasi pesanan hijab/seragam.')} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" /> Konsultasi via WhatsApp</a>}
          <Link to={user ? homeFor(user) : '/daftar'} className="btn btn-ghost-light btn-lg">Ajukan pesanan online <Icon name="arrowRight" size={16} className="icon-slide" /></Link>
        </div>
        <small className="cta-note">Senin sampai Sabtu, 08.00 sampai 16.00 WIB</small>
      </Reveal>
    </section>
  );
}

export function SiteFooter({ biz }) {
  const wa = biz?.whatsapp;
  return (
    <footer className="footer" id="kontak">
      <div className="container">
        <Reveal className="footer-grid" stagger>
          <div>
            <Logo light />
            <p>Konveksi hijab dan seragam untuk sekolah, pesantren, komunitas, dan brand muslimah di Kabupaten Bandung.</p>
          </div>
          <div>
            <h5>Lokasi workshop</h5>
            <div className="footer-line"><Icon name="pin" size={17} /><span>{biz?.address || '-'}</span></div>
            <div className="footer-line"><Icon name="clock" size={17} /><span>Senin sampai Sabtu, 08.00 sampai 16.00</span></div>
          </div>
          <div>
            <h5>Navigasi</h5>
            <div className="footer-links">
              <Link to="/tentang">Tentang Kami</Link>
              <Link to="/#produk">Produk dan Bahan</Link>
              <Link to="/galeri">Galeri Karya</Link>
              <Link to="/#cara-pesan">Alur Kerja</Link>
              <Link to="/#faq">Tanya jawab</Link>
            </div>
          </div>
          <div>
            <h5>Kontak</h5>
            {wa && <a className="flink footer-line" href={waLink(wa)} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" size={17} /> +{wa}</a>}
            <div className="footer-line"><Icon name="globe" size={17} /><span>Instagram @fathan_konveksi</span></div>
            <Link className="flink footer-line" to="/masuk"><Icon name="user" size={17} /> Masuk ke akun</Link>
          </div>
        </Reveal>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Fathan Mubina Konveksi</span>
          <span>Website dikembangkan bersama Tim Informatika Itenas</span>
        </div>
      </div>
    </footer>
  );
}

// Kerangka halaman publik: header, isi, pita ajakan, footer.
export default function PublicShell({ children, cta = true }) {
  useScrollOnRoute();
  const biz = useBusiness();
  return (
    <div className="public-shell">
      <SiteHeader />
      <main>{children}</main>
      {cta && <div style={{ marginTop: 96 }}><CtaBand wa={biz.data?.whatsapp} /></div>}
      <SiteFooter biz={biz.data} />
    </div>
  );
}
