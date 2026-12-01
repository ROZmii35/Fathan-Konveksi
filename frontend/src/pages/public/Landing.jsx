import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth, homeFor } from '../../auth.jsx';
import { Icon, useColors, useLoad, waLink } from '../../ui.jsx';
import { OrderTracker } from '../../components.jsx';
import { rp } from '../../format.js';
import { TopBrand } from '../../layouts/CustomerLayout.jsx';

const STEPS = [
  ['Konsultasi dan penawaran', 'Kirim model, bahan, warna, ukuran, dan jumlah. Admin menghitung harga dan tenggat selesai.'],
  ['Bayar uang muka', 'Setelah DP diterima, pesanan mendapat nomor sendiri dan masuk antrean produksi.'],
  ['Potong dan jahit', 'Kain dipotong sesuai ukuran lalu dijahit. Di akun Anda, tahap ini tampil sebagai Diproses.'],
  ['Finishing dan pemeriksaan', 'Jahitan dirapikan, setiap potong diperiksa, lalu dikemas per pesanan.'],
  ['Serah terima dan pelunasan', 'Pesanan diserahkan atau dikirim, lalu sisa tagihan dilunasi dan tercatat di akun.'],
];

const SAMPLE = {
  order_number: 'FMK-2610-024', status: 'finishing', status_label: 'Finishing', order_date: '2026-10-23', due_date: '2026-11-21',
  production: { start_date: '2026-10-26' },
};

export default function Landing() {
  const { user } = useAuth();
  const colors = useColors();
  const [sel, setSel] = useState('Sage');
  const catalog = useLoad('/public/catalog');
  const biz = useLoad('/public/business');
  const wa = biz.data?.whatsapp;
  const current = colors.find((c) => c.name === sel) || { name: sel, hex: '#a7b8a0' };

  return (
    <div>
      <header className="site-header">
        <div className="container site-header-inner">
          <TopBrand />
          <nav className="site-nav" aria-label="Navigasi">
            <a href="#produk">Produk</a>
            <a href="#cara-pesan">Cara pesan</a>
            <a href="#pantau">Pantau pesanan</a>
            <a href="#kontak">Kontak</a>
          </nav>
          <div className="row">
            {user ? (
              <Link className="btn btn-primary" to={homeFor(user)}>Buka akun saya</Link>
            ) : (
              <>
                <Link className="btn" style={{ border: 0 }} to="/masuk">Masuk</Link>
                <Link className="btn btn-primary" to="/daftar">Daftar</Link>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="hero-wrap">
        <section className="hero">
          <div className="hero-ruler" aria-hidden="true">{Array.from({ length: 11 }, (_, i) => <span key={i}>{i + 1}</span>)}</div>
          <div className="hero-grid">
            <div>
              <h1>Hijab dan seragam untuk sekolah, pesantren, dan komunitas.</h1>
              <p>Pilih model, bahan, dan warnanya. Kami hitungkan harga dan tenggat, lalu Anda bisa memantau setiap tahap jahitan dari akun pelanggan.</p>
              <div className="row wrap">
                <Link to={user ? homeFor(user) : '/daftar'} className="btn btn-yellow btn-lg">Mulai pesan</Link>
                {wa && <a className="btn btn-ghost-light btn-lg" href={waLink(wa, 'Assalamualaikum, saya mau tanya pesanan hijab/seragam.')} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" /> Tanya lewat WhatsApp</a>}
              </div>
            </div>
            <div className="color-card">
              <div className="row-between"><strong className="display" style={{ fontSize: 20 }}>Kartu warna</strong><span className="small muted">Pilih warna untuk melihat contohnya</span></div>
              <div className="color-card-top">
                <div className="triangle" style={{ borderTopColor: current.hex }} />
                <div>
                  <div className="color-name">{current.name}</div>
                  <p className="small muted" style={{ margin: 4 }}>Warna di layar bisa sedikit berbeda dari kain asli. Minta contoh kain sebelum produksi dimulai.</p>
                </div>
              </div>
              <div className="palette">
                {colors.map((c) => (
                  <button key={c.name} className={c.name === sel ? 'active' : ''} onClick={() => setSel(c.name)} aria-pressed={c.name === sel}>
                    <span style={{ background: c.hex }} />{c.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      <section className="section" id="produk" style={{ background: '#fff' }}>
        <div className="container">
          <div className="section-head">
            <h2 className="display" style={{ fontSize: 42 }}>Yang kami jahit</h2>
            <p>Harga dihitung dari model, bahan, dan jumlah. Kirim kebutuhan Anda, admin akan membalas dengan penawaran lengkap.</p>
          </div>
          <div className="table-wrap">
            <table className="product-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr><th>Produk</th><th>Bahan yang bisa dipilih</th><th>Biasa dipesan untuk</th><th className="right">Mulai dari</th></tr></thead>
              <tbody>
                {(catalog.data || []).map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td>{p.materials.join(', ')}</td>
                    <td>{p.typical_use}</td>
                    <td className="right money">{p.selling_price ? `${rp(p.selling_price)}/pcs` : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="section section-alt" id="cara-pesan">
        <div className="container">
          <h2 className="display" style={{ fontSize: 42 }}>Dari pesanan sampai serah terima</h2>
          <p className="muted" style={{ maxWidth: 480 }}>Lima langkah memesan di FMK. Setelah uang muka dibayar, setiap tahap jahitan bisa Anda pantau dari akun.</p>
          <div className="tape" aria-hidden="true">{STEPS.map((_, i) => <div key={i}>{i + 1}</div>)}</div>
          <div className="steps">
            {STEPS.map(([t, d]) => <div key={t}><h4>{t}</h4><p>{d}</p></div>)}
          </div>
        </div>
      </section>

      <section className="section" id="pantau" style={{ background: '#fff' }}>
        <div className="container track-demo">
          <div>
            <h2 className="display" style={{ fontSize: 42 }}>Pantau pesanan tanpa perlu bertanya</h2>
            <p className="muted">Setiap pesanan punya nomor sendiri. Masuk ke akun untuk melihat:</p>
            <ul className="checks">
              <li><Icon name="check" /> Tahap jahitan yang sedang dikerjakan</li>
              <li><Icon name="check" /> Uang muka, cicilan, dan sisa tagihan</li>
              <li><Icon name="check" /> Tanggal selesai yang sudah disepakati</li>
            </ul>
            <Link to="/daftar" className="btn btn-primary">Buat akun pelanggan</Link>
          </div>
          <div className="card card-pad">
            <div className="row-between small"><strong>FMK-2610-024</strong><span className="muted">Tenggat 21 November 2026</span></div>
            <h3 className="display" style={{ fontSize: 24, marginTop: 6 }}>Hijab segi empat voal ultrafine</h3>
            <div className="small muted">120 pcs, warna Sage, ukuran 115 x 115 cm</div>
            <OrderTracker order={SAMPLE} />
            <div className="row" style={{ gap: 28, marginTop: 14 }}>
              <div><div className="small muted">Sudah dibayar</div><strong className="money">Rp 3.000.000</strong></div>
              <div><div className="small muted">Sisa tagihan</div><strong className="money">Rp 1.560.000</strong></div>
            </div>
            <div className="small muted" style={{ marginTop: 10 }}>Contoh tampilan pesanan di akun pelanggan</div>
          </div>
        </div>
      </section>

      <footer className="footer" id="kontak">
        <div className="container">
          <div className="row-between wrap">
            <div>
              <div className="footer-brand">FMK</div>
              <div className="display" style={{ fontStyle: 'italic', color: '#cfe1d6' }}>Fathan Mubina Konveksi</div>
            </div>
            {wa && <a className="btn btn-yellow" href={waLink(wa)} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" /> Chat admin di WhatsApp</a>}
          </div>
          <div className="footer-grid">
            <div><span>Alamat workshop</span>{biz.data?.address || '-'}</div>
            <div><span>WhatsApp admin</span>{wa ? `+${wa}` : '-'}</div>
            <div><span>Jam kerja</span>Senin - Sabtu, 08.00 - 16.00</div>
            <div><span>Instagram</span>@fathan_konveksi</div>
          </div>
          <small>© {new Date().getFullYear()} Fathan Mubina Konveksi. Website dikembangkan bersama Tim Informatika Itenas.</small>
        </div>
      </footer>
    </div>
  );
}
