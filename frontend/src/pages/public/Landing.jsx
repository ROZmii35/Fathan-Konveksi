import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth, homeFor } from '../../auth.jsx';
import { Icon, useColors, useLoad, waLink } from '../../ui.jsx';
import { OrderTracker, StitchArt } from '../../components.jsx';
import { CountUp, Reveal, SplitWords } from '../../motion.jsx';
import { rp } from '../../format.js';
import PublicShell, { useBusiness } from '../../layouts/PublicLayout.jsx';
import { CLIENT_TYPES, FAQ, FINISHING, FINISHING_BY_PRODUCT, STATS, STEPS } from '../../content.js';

const SAMPLE = {
  order_number: 'FMK-2610-024', status: 'finishing', status_label: 'Finishing', order_date: '2026-10-23', due_date: '2026-11-21',
  production: { start_date: '2026-10-26' },
};


export function StatValue({ s }) {
  return <CountUp value={s.value} decimals={s.decimals || 0} format={(n) => `${n.toLocaleString('id-ID', { minimumFractionDigits: s.decimals || 0 })}${s.suffix}`} />;
}

export function FaqList({ items = FAQ }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="faq">
      {items.map(([q, a], i) => (
        <div key={q} className={`faq-item ${open === i ? 'open' : ''}`}>
          <button className="faq-q" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
            {q}<span className="faq-plus"><Icon name="plus" size={16} /></span>
          </button>
          <div className="faq-a"><div><p>{a}</p></div></div>
        </div>
      ))}
    </div>
  );
}

export default function Landing() {
  const { user } = useAuth();
  const colors = useColors();
  const [sel, setSel] = useState('Sage');
  const catalog = useLoad('/public/catalog');
  const biz = useBusiness();
  const wa = biz.data?.whatsapp;
  const current = colors.find((c) => c.name === sel) || { name: sel, hex: '#a7b8a0' };

  return (
    <PublicShell>
      <div className="hero-wrap">
        <section className="hero">
          <div className="hero-ruler" aria-hidden="true">{Array.from({ length: 11 }, (_, i) => <span key={i} style={{ animationDelay: `${i * 40}ms` }}>{i + 1}</span>)}</div>
          <div className="hero-grid">
            <div>
              <span className="hero-kicker"><i /> Konveksi hijab dan seragam di Kabupaten Bandung</span>
              <h1><SplitWords text="Hijab dan seragam untuk sekolah, pesantren, dan komunitas." accent={[0, 2]} /></h1>
              <p>Pilih model, bahan, dan warnanya. Kami hitungkan harga dan tenggat, lalu Anda bisa memantau setiap tahap jahitan dari akun pelanggan.</p>
              <div className="row wrap hero-cta">
                <Link to={user ? homeFor(user) : '/daftar'} className="btn btn-yellow btn-lg">Mulai pesan <Icon name="arrowRight" size={17} className="icon-slide" /></Link>
                {wa && <a className="btn btn-ghost-light btn-lg" href={waLink(wa, 'Assalamualaikum, saya mau tanya pesanan hijab/seragam.')} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" /> Tanya lewat WhatsApp</a>}
              </div>
            </div>
            <div className="color-card">
              <div className="row-between"><strong className="display" style={{ fontSize: 20 }}>Kartu warna</strong><span className="small muted">Pilih warna untuk melihat contohnya</span></div>
              <div className="color-card-top">
                <div key={current.hex} className="triangle" style={{ borderTopColor: current.hex }} />
                <div>
                  <div key={current.name} className="color-name">{current.name}</div>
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
          <Reveal className="hero-stats" stagger delay={200}>
            {STATS.map((s) => (
              <div key={s.label} className="hero-stat"><strong><StatValue s={s} /></strong><span>{s.label}</span></div>
            ))}
          </Reveal>
        </section>
      </div>

      <section className="section" id="produk">
        <div className="container">
          <Reveal className="section-head">
            <div><span className="eyebrow">Produk dan bahan</span><h2>Yang kami jahit</h2></div>
            <p>Harga dihitung dari model, bahan, dan jumlah. Kirim kebutuhan Anda, admin akan membalas dengan penawaran lengkap.</p>
          </Reveal>
          <Reveal className="table-wrap card" style={{ padding: '6px 24px' }}>
            <table className="product-table">
              <thead><tr><th>Produk</th><th>Bahan yang bisa dipilih</th><th>Finishing jahitan</th><th>Biasa dipesan untuk</th><th className="right">Mulai dari</th></tr></thead>
              <tbody>
                {(catalog.data || []).map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td data-label="Bahan">{p.materials.join(', ')}</td>
                    <td data-label="Finishing"><div className="fin-chips">{(FINISHING_BY_PRODUCT[p.name.toLowerCase()] || ['Sesuai model']).map((f) => <span key={f} className="fin-chip">{f}</span>)}</div></td>
                    <td data-label="Biasa dipesan untuk">{p.typical_use}</td>
                    <td className="right money" data-label="Mulai dari"><strong>{p.selling_price ? `${rp(p.selling_price)}` : '-'}</strong>{p.selling_price ? <span className="muted small">/pcs</span> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Reveal>

          <Reveal className="section-head" style={{ marginTop: 88 }}>
            <div><span className="eyebrow">Standar pengerjaan tepi</span><h2>Pilihan teknik finishing dan jahitan tepi</h2></div>
            <p>Setiap jenis kain dirapikan dengan teknik yang sesuai supaya tepinya awet, tidak bertiras, dan nyaman dipakai.</p>
          </Reveal>
          <Reveal className="finish-grid" stagger>
            {FINISHING.map((f) => (
              <article key={f.name} className="card lift finish-card">
                <div className="finish-visual" style={{ '--fab': f.fabric, color: f.fabric }}>
                  <span className="finish-tag">{f.tag}</span>
                  <StitchArt type={f.type} color="#fff8e6" />
                </div>
                <div className="finish-body"><h3>{f.name}</h3><p>{f.body}</p></div>
              </article>
            ))}
          </Reveal>
        </div>
      </section>

      <section className="section section-alt" id="cara-pesan">
        <div className="container">
          <Reveal>
            <span className="eyebrow">Alur kerja</span>
            <h2 className="section-title">Dari pesanan sampai serah terima</h2>
            <p className="muted" style={{ maxWidth: 520, fontSize: 15 }}>Lima langkah memesan di FMK. Setelah uang muka dibayar, setiap tahap jahitan bisa Anda pantau dari akun.</p>
            <div className="tape" aria-hidden="true">{STEPS.map((_, i) => <div key={i}>{i + 1}</div>)}</div>
          </Reveal>
          <Reveal className="steps" stagger>
            {STEPS.map(([t, d]) => <div key={t}><h4>{t}</h4><p>{d}</p></div>)}
          </Reveal>
        </div>
      </section>

      <section className="section section-white" id="pantau">
        <div className="container track-demo">
          <Reveal>
            <span className="eyebrow">Transparan</span>
            <h2 className="section-title">Pantau pesanan tanpa perlu bertanya</h2>
            <p className="muted" style={{ fontSize: 15 }}>Setiap pesanan punya nomor sendiri. Masuk ke akun untuk melihat:</p>
            <ul className="checks">
              <li><Icon name="check" size={18} /> Tahap jahitan yang sedang dikerjakan</li>
              <li><Icon name="check" size={18} /> Uang muka, cicilan, dan sisa tagihan</li>
              <li><Icon name="check" size={18} /> Tanggal selesai yang sudah disepakati</li>
            </ul>
            <Link to="/daftar" className="btn btn-primary btn-lg">Buat akun pelanggan <Icon name="arrowRight" size={16} className="icon-slide" /></Link>
          </Reveal>
          <Reveal className="card card-pad lift" delay={120}>
            <div className="row-between small"><strong>FMK-2610-024</strong><span className="muted">Tenggat 21 November 2026</span></div>
            <h3 className="display" style={{ fontSize: 24, marginTop: 6 }}>Hijab segi empat voal ultrafine</h3>
            <div className="small muted">120 pcs, warna Sage, ukuran 115 x 115 cm</div>
            <OrderTracker order={SAMPLE} />
            <div className="row" style={{ gap: 28, marginTop: 14 }}>
              <div><div className="small muted">Sudah dibayar</div><strong className="money">Rp 3.000.000</strong></div>
              <div><div className="small muted">Sisa tagihan</div><strong className="money">Rp 1.560.000</strong></div>
            </div>
            <div className="small muted" style={{ marginTop: 10 }}>Contoh tampilan pesanan di akun pelanggan</div>
          </Reveal>
        </div>
      </section>

      <section className="section section-alt">
        <div className="container">
          <Reveal className="trust-head">
            <div>
              <span className="eyebrow">Mitra dan pelanggan</span>
              <h2 className="section-title">Dipercaya sekolah, pesantren, komunitas, dan brand.</h2>
              <p className="muted" style={{ fontSize: 15, maxWidth: 560 }}>Dari seragam harian sekolah sampai koleksi butik muslimah, kami menyesuaikan bahan, finishing, dan jadwal dengan kebutuhan tiap lembaga.</p>
            </div>
            <div className="mini-stats">
              {STATS.slice(1, 3).map((s) => <div key={s.label} className="mini-stat"><strong><StatValue s={s} /></strong><span>{s.label}</span></div>)}
            </div>
          </Reveal>
          <Reveal className="client-grid" stagger>
            {CLIENT_TYPES.map((c) => (
              <div key={c.name} className="card lift client-card">
                <span className="client-ini">{c.initials}</span>
                <div><h4>{c.name}</h4><p>{c.items}</p></div>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      <section className="section" id="faq">
        <div className="container faq-wrap">
          <Reveal>
            <span className="eyebrow">Tanya jawab</span>
            <h2 className="section-title">Pertanyaan yang sering diajukan</h2>
            <p className="muted" style={{ fontSize: 15 }}>Hal penting seputar bahan, jumlah pesanan, contoh kain, waktu pengerjaan, dan pembayaran.</p>
            {wa && <a className="btn" style={{ marginTop: 18 }} href={waLink(wa, 'Assalamualaikum, saya punya pertanyaan tentang pesanan.')} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" /> Pertanyaan lain? Chat admin</a>}
          </Reveal>
          <Reveal delay={100}><FaqList /></Reveal>
        </div>
      </section>
    </PublicShell>
  );
}
