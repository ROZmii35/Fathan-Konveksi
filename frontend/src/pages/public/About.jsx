import { Link } from 'react-router-dom';
import { useAuth, homeFor } from '../../auth.jsx';
import { Icon, waLink } from '../../ui.jsx';
import { Logo, Shot } from '../../components.jsx';
import { Reveal, SplitWords } from '../../motion.jsx';
import PublicShell, { useBusiness } from '../../layouts/PublicLayout.jsx';
import { StatValue } from './Landing.jsx';
import { ADVANTAGES, COMMITMENTS, FACILITIES, FACILITY_PHOTOS, MISSIONS, PAPERWORK, STATS } from '../../content.js';


export default function About() {
  const { user } = useAuth();
  const biz = useBusiness();
  const wa = biz.data?.whatsapp;

  return (
    <PublicShell>
      <div className="hero-wrap">
        <section className="about-hero">
          <div className="about-hero-grid">
            <div>
              <span className="hero-kicker"><i /> Tentang Fathan Mubina Konveksi</span>
              <h1><SplitWords text="Jahitan berkualitas untuk identitas lembaga dan komunitas Anda." accent={[2, 3]} /></h1>
              <p>Fathan Mubina Konveksi (FMK) menjahit seragam sekolah, pesantren, dan komunitas, juga hijab untuk brand muslimah. Setiap pesanan dicatat dari penawaran sampai serah terima, jadi pelanggan tahu posisi jahitannya.</p>
              <div className="row wrap hero-cta">
                {wa && <a className="btn btn-yellow btn-lg" href={waLink(wa, 'Assalamualaikum, saya mau konsultasi pesanan.')} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" /> Mulai konsultasi</a>}
                <Link className="btn btn-ghost-light btn-lg" to="/galeri">Lihat karya kami <Icon name="arrowRight" size={16} className="icon-slide" /></Link>
              </div>
            </div>
            <div className="id-card">
              <Logo />
              <dl>
                <dt>Spesialisasi</dt><dd>Hijab, seragam, dan busana komunitas</dd>
                <dt>Workshop</dt><dd>{biz.data?.address ? biz.data.address.split(',').slice(-2).join(',').trim() : 'Kabupaten Bandung'}</dd>
                <dt>Jam kerja</dt><dd>Senin sampai Sabtu, 08.00 sampai 16.00</dd>
                <dt>Pemesanan</dt><dd>Online dan WhatsApp</dd>
              </dl>
              <div className="verified"><Icon name="shield" size={16} /> Pesanan, pembayaran, dan tahap jahit tercatat di sistem</div>
            </div>
          </div>
          <Reveal className="hero-stats" stagger delay={200}>
            {STATS.map((s) => <div key={s.label} className="hero-stat"><strong><StatValue s={s} /></strong><span>{s.label}</span></div>)}
          </Reveal>
        </section>
      </div>

      <section className="section">
        <div className="container story-grid">
          <Reveal className="card story-card">
            <span className="eyebrow">Latar belakang</span>
            <h2>Lahir dari kebutuhan seragam yang rapi, nyaman, dan tidak terlambat.</h2>
            <p>FMK berawal dari workshop jahit di Kabupaten Bandung yang melayani pesanan hijab dan seragam dari sekolah dan pengajian di sekitarnya. Keluhan yang paling sering kami dengar sederhana: ukuran tidak seragam, warna kain berbeda dari contoh, dan pesanan datang terlambat.</p>
            <p>Karena itu setiap pesanan di FMK punya nomor, tenggat tertulis, dan catatan bahan sejak awal. Pelanggan bisa melihat tahap jahitannya sendiri tanpa harus bertanya berulang kali.</p>
            <div className="pill-grid">
              <div className="pill-box"><Icon name="eye" size={18} /><div><strong>Transparan</strong>Tahap jahit tampil di akun</div></div>
              <div className="pill-box"><Icon name="calendar" size={18} /><div><strong>Tenggat tertulis</strong>Disepakati sejak DP</div></div>
            </div>
          </Reveal>
          <Reveal className="card story-card" delay={120}>
            <span className="eyebrow">Standar operasional</span>
            <h2>Pakta komitmen mutu FMK</h2>
            <div className="commit-list">
              {COMMITMENTS.map(([t, d, tag], i) => (
                <div key={t} className="commit">
                  <span className="commit-num">{i + 1}</span>
                  <div><strong>{t}</strong><p>{d}</p></div>
                  <em>{tag}</em>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      <section className="section section-alt">
        <div className="container">
          <Reveal className="center-head">
            <span className="eyebrow">Arah dan komitmen</span>
            <h2 className="section-title">Visi dan misi Fathan Mubina Konveksi</h2>
          </Reveal>
          <Reveal className="vision">
            <span className="eyebrow light">Visi kami</span>
            <h3>Menjadi konveksi dan garmen modern berbasis amanah yang dipercaya lembaga di seluruh Indonesia.</h3>
            <p>Menggabungkan keahlian penjahit dengan pencatatan digital, sehingga setiap lembaga, komunitas, dan brand mendapat pesanan yang rapi, tepat ukuran, dan tepat waktu.</p>
            <span className="vision-eye"><Icon name="eye" size={120} /></span>
          </Reveal>
          <Reveal className="mission-grid" stagger>
            {MISSIONS.map(([ic, t, d], i) => (
              <div key={t} className="card lift mission">
                <span className="mission-ic"><Icon name={ic} size={20} /></span>
                <h4>{i + 1}. {t}</h4>
                <p>{d}</p>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <Reveal className="section-head">
            <div><span className="eyebrow">Kenapa memilih FMK</span><h2>Keunggulan kualitas dan sistem kami</h2></div>
            <p>Empat hal yang membuat pesanan lembaga dan komunitas lebih tenang dari awal sampai serah terima.</p>
          </Reveal>
          <Reveal className="adv-grid" stagger>
            {ADVANTAGES.map(([ic, tag, t, d]) => (
              <div key={t} className="card lift adv">
                <span className="mission-ic"><Icon name={ic} size={20} /></span>
                <span className="eyebrow">{tag}</span>
                <h4>{t}</h4>
                <p>{d}</p>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      <section className="section section-alt">
        <div className="container facility">
          <Reveal className="card facility-main">
            <span className="eyebrow">Fasilitas dan mesin kerja</span>
            <h2>Didukung meja pola dan mesin garmen untuk produksi skala lembaga.</h2>
            <p>Workshop FMK berada di {biz.data?.address ? 'Kabupaten Bandung' : 'Bandung'}. Ruang potong, jahit, dan finishing dipisah supaya alur kerja rapi dan setiap potong bisa diperiksa sebelum dikemas.</p>
            <div className="fac-grid">
              {FACILITIES.map(([v, t, d]) => <div key={t} className="fac"><strong>{v}</strong><b>{t}</b><span>{d}</span></div>)}
            </div>
          </Reveal>
          <Reveal className="fac-photos" stagger>
            {FACILITY_PHOTOS.map((f) => (
              <div key={f.title} className="card fac-photo lift">
                <div className="fac-media"><Shot img={f.img} w={700} color={f.color} kind={f.kind} label={f.title} /><span className="g-pending">Foto ilustrasi</span></div>
                <div className="cap"><small>{f.small}</small><strong>{f.title}</strong><p>{f.body}</p></div>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <Reveal className="card paper">
            <div className="paper-main">
              <span className="eyebrow">Administrasi untuk lembaga</span>
              <h3>Tertib administrasi untuk sekolah, pesantren, dan instansi</h3>
              <p>Bendahara dan pengurus lembaga mendapat catatan yang jelas untuk setiap pesanan dan pembayaran.</p>
              <div className="paper-grid">
                {PAPERWORK.map(([ic, t, d]) => <div key={t} className="paper-item"><Icon name={ic} size={22} /><strong>{t}</strong>{d}</div>)}
              </div>
            </div>
            <div className="paper-side">
              <span className="seal"><Icon name="shield" size={28} /></span>
              <h4>Amanah dan terlindungi</h4>
              <p>Akses data pesanan dibatasi sesuai peran, dan setiap perubahan tercatat di audit trail.</p>
              <Link className="btn btn-primary" to={user ? homeFor(user) : '/daftar'}>Ajukan pesanan <Icon name="arrowRight" size={16} className="icon-slide" /></Link>
            </div>
          </Reveal>
        </div>
      </section>
    </PublicShell>
  );
}
