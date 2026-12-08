import { useMemo, useState } from 'react';
import { Icon, Modal } from '../../ui.jsx';
import { Shot } from '../../components.jsx';
import { Reveal } from '../../motion.jsx';
import PublicShell from '../../layouts/PublicLayout.jsx';
import { GALLERY, GALLERY_CATS } from '../../content.js';

export default function Gallery() {
  const [cat, setCat] = useState('semua');
  const [zoom, setZoom] = useState(null);
  const items = useMemo(() => (cat === 'semua' ? GALLERY : GALLERY.filter((g) => g.cat === cat)), [cat]);
  const count = (c) => (c === 'semua' ? GALLERY.length : GALLERY.filter((g) => g.cat === c).length);
  const catLabel = (c) => GALLERY_CATS.find(([k]) => k === c)?.[1];

  return (
    <PublicShell>
      <section className="page-hero">
        <div className="container">
          <Reveal className="page-hero-grid">
            <div>
              <span className="crumb"><i /> Karya dan portofolio</span>
              <h1>Galeri portofolio dan karya jahitan</h1>
            </div>
            <p>Contoh hasil pengerjaan hijab voal, pashmina, bergo, dan seragam lembaga dari workshop FMK di Kabupaten Bandung. Foto saat ini adalah ilustrasi dari Unsplash, dan akan diganti foto karya asli secara bertahap.</p>
          </Reveal>
        </div>
      </section>

      <section className="container">
        <div className="gallery-filter" role="tablist" aria-label="Kategori karya">
          {GALLERY_CATS.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={cat === k} className={`chip ${cat === k ? 'active' : ''}`} onClick={() => setCat(k)}>
              {label}<span className="count">{count(k)}</span>
            </button>
          ))}
        </div>
        <div className="gallery" key={cat}>
          {items.map((g, i) => (
            <button key={g.title} className={`g-item ${cat === 'semua' && g.size ? g.size : ''}`} style={{ '--i': i }} onClick={() => setZoom(g)} aria-label={`Perbesar ${g.title}`}>
              <Shot img={g.img} w={g.size ? 1100 : 700} color={g.color} kind={g.kind} label={g.title} />
              <span className="g-pending">{g.img ? 'Foto ilustrasi' : 'Foto menyusul'}</span>
              <span className="g-zoom"><Icon name="arrowUpRight" size={16} /></span>
              <span className="g-cap"><small>{catLabel(g.cat)}</small><strong>{g.title}</strong><span>{g.note}</span></span>
            </button>
          ))}
        </div>
      </section>

      {zoom && (
        <Modal wide title={zoom.title} onClose={() => setZoom(null)}>
          <div className="lightbox-art"><Shot img={zoom.img} w={1400} color={zoom.color} kind={zoom.kind} label={zoom.title} /></div>
          <div className="row-between wrap">
            <div><div className="eyebrow">{catLabel(zoom.cat)}</div><div className="muted" style={{ marginTop: 4 }}>{zoom.note}</div></div>
            <span className="badge badge-warn">{zoom.img ? 'Foto ilustrasi Unsplash, foto karya asli menyusul' : 'Ilustrasi, foto asli menyusul'}</span>
          </div>
        </Modal>
      )}
    </PublicShell>
  );
}
