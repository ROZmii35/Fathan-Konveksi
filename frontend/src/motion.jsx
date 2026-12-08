import { Fragment, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

// Sistem gerak FMK. Semua animasi dimatikan otomatis bila pengguna memilih
// "kurangi gerakan" di sistem operasinya (lihat media query di styles.css).
export const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Muncul saat masuk layar. Anak langsung bisa diberi jeda bertahap dengan `stagger`.
export function Reveal({ as: Tag = 'div', className = '', stagger = false, delay = 0, style, children, ...rest }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (reducedMotion() || !('IntersectionObserver' in window)) { setShown(true); setDone(true); return undefined; }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setShown(true); io.disconnect(); }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  // Setelah animasi masuk selesai, lepas kelas reveal agar transisi hover milik elemen kembali normal.
  useEffect(() => {
    if (!shown || done) return undefined;
    const t = setTimeout(() => setDone(true), 1400 + delay);
    return () => clearTimeout(t);
  }, [shown, done, delay]);
  const cls = done ? 'is-in' : `reveal ${stagger ? 'reveal-stagger' : ''} ${shown ? 'is-in' : ''}`;
  return (
    <Tag ref={ref} className={`${cls} ${className}`}
      style={delay ? { '--reveal-delay': `${delay}ms`, ...style } : style} {...rest}>
      {children}
    </Tag>
  );
}

// Angka yang menghitung naik ketika terlihat. `format` mengubah angka jadi teks (mis. rp).
export function CountUp({ value, format = (n) => n.toLocaleString('id-ID'), duration = 1100, decimals = 0 }) {
  const ref = useRef(null);
  const target = Number(value) || 0;
  const [n, setN] = useState(reducedMotion() ? target : 0);
  useEffect(() => {
    if (reducedMotion()) { setN(target); return undefined; }
    let raf = 0;
    let start = 0;
    const from = 0;
    const run = () => {
      const tick = (t) => {
        if (!start) start = t;
        const p = Math.min(1, (t - start) / duration);
        const eased = 1 - Math.pow(1 - p, 4);
        setN(from + (target - from) * eased);
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) { run(); return () => cancelAnimationFrame(raf); }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { run(); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [target, duration]);
  const shown = decimals ? Number(n.toFixed(decimals)) : Math.round(n);
  return <span ref={ref} className="countup">{format(shown)}</span>;
}

// Bungkus konten rute supaya setiap pindah halaman diputar ulang animasi masuknya.
export function RouteFade({ children, className = '' }) {
  const { pathname } = useLocation();
  return <div key={pathname} className={`route-fade ${className}`}>{children}</div>;
}

// Kembali ke atas saat pindah halaman, atau gulir ke #bagian bila ada hash.
export function useScrollOnRoute() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' }), 60);
      return () => clearTimeout(t);
    }
    window.scrollTo({ top: 0 });
    return undefined;
  }, [pathname, hash]);
}

// Judul yang muncul kata demi kata. `accent` berisi indeks kata yang diberi warna emas.
export function SplitWords({ text, accent = [] }) {
  return text.split(' ').map((w, i) => (
    <Fragment key={i}>
      <span className="word" style={{ '--i': i }}>{accent.includes(i) ? <em>{w}</em> : w}</span>{' '}
    </Fragment>
  ));
}
