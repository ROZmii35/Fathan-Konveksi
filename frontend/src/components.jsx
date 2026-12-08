import { STAGES, dateShort } from './format.js';
import { unsplash } from './content.js';

// Logo FMK: monogram emas di kotak hijau tua + nama usaha.
export function Logo({ light = false, compact = false, sub = true }) {
  return (
    <span className={`logo ${light ? 'logo-light' : ''} ${compact ? 'logo-compact' : ''}`}>
      <span className="logo-mark" aria-hidden="true">FM</span>
      {!compact && (
        <span className="logo-text">
          <strong>FMK</strong>
          {sub && <small>Fathan Mubina Konveksi</small>}
        </span>
      )}
    </span>
  );
}

// Pengganti foto sementara: lembar kain dengan tekstur tenun dan lipatan.
// Ganti dengan <img> asli ketika foto karya sudah tersedia.
export function FabricArt({ color = '#a7b8a0', label, kind = 'fold', className = '' }) {
  return (
    <div className={`fabric fabric--${kind} ${className}`} style={{ '--fab': color }} role="img" aria-label={label ? `Ilustrasi ${label}` : 'Ilustrasi kain'}>
      <span className="fabric-weave" />
      <span className="fabric-shade" />
      {kind === 'fold' && <span className="fabric-fold" />}
      {kind === 'stack' && (<><span className="fabric-layer l1" /><span className="fabric-layer l2" /><span className="fabric-layer l3" /></>)}
      {kind === 'hanger' && <span className="fabric-garment" />}
      <span className="fabric-stitch" />
    </div>
  );
}

// Foto bila ada, ilustrasi kain bila belum. `w` = lebar gambar yang diminta ke CDN.
export function Shot({ img, w = 900, label, color, kind, className = '' }) {
  if (!img) return <FabricArt color={color} kind={kind} label={label} className={className} />;
  return <img className={`shot ${className}`} src={unsplash(img, w)} alt={label ? `Foto ilustrasi: ${label}` : 'Foto ilustrasi'} loading="lazy" decoding="async" />;
}

// Ilustrasi pola jahitan tepi untuk kartu teknik finishing.
export function StitchArt({ type = 'single', color = '#183d2c' }) {
  const line = (y, dash = '7 5', w = 2.2) => <path d={`M0 ${y} H320`} stroke={color} strokeWidth={w} strokeDasharray={dash} strokeLinecap="round" fill="none" />;
  return (
    <svg className="stitch-art" viewBox="0 0 320 120" preserveAspectRatio="none" aria-hidden="true">
      <rect x="0" y="0" width="320" height="78" fill="currentColor" opacity=".9" />
      {type === 'neci' && <path d={`M0 80 ${Array.from({ length: 54 }, (_, i) => `L${i * 6 + 3} ${i % 2 ? 72 : 88}`).join(' ')}`} stroke={color} strokeWidth="1.6" fill="none" />}
      {type === 'single' && line(64)}
      {type === 'double' && (<>{line(56)}{line(68)}</>)}
      {type === 'overdeck' && (<>{line(60, '5 4', 1.8)}{line(68, '5 4', 1.8)}<path d={`M0 64 ${Array.from({ length: 40 }, (_, i) => `L${i * 8 + 4} ${i % 2 ? 58 : 70}`).join(' ')}`} stroke={color} strokeWidth="1.2" fill="none" opacity=".7" /></>)}
    </svg>
  );
}

const ORDER = ['pesanan_masuk', 'diproses', 'finishing', 'selesai', 'diserahkan'];

// Pita meteran kuning: posisi tahap jahitan pesanan.
export function OrderTracker({ order }) {
  const idx = ORDER.indexOf(order.status === 'menunggu_dp' ? 'pesanan_masuk' : order.status);
  const pct = idx < 0 ? 0 : ((idx + 0.5) / ORDER.length) * 100;
  const p = order.production || {};
  const sub = {
    pesanan_masuk: dateShort(order.order_date),
    diproses: p.start_date ? dateShort(p.start_date) : '',
    finishing: order.status === 'finishing' ? 'Sedang dikerjakan' : '',
    selesai: p.finish_date ? dateShort(p.finish_date) : order.due_date ? `Perkiraan ${dateShort(order.due_date)}` : '',
    diserahkan: p.handover_date ? dateShort(p.handover_date) : order.due_date ? `Paling lambat ${dateShort(order.due_date)}` : '',
  };
  return (
    <div className="tracker" aria-label={`Tahap pesanan: ${order.status_label}`}>
      <div className="tracker-bar"><div className="tracker-fill" style={{ width: `${pct}%` }} /></div>
      <div className="tracker-labels">
        {STAGES.map((s, i) => (
          <div key={s.key} className={i === idx ? 'cur' : i < idx ? 'on' : ''}>
            {s.label}
            <small>{sub[s.key]}</small>
          </div>
        ))}
      </div>
    </div>
  );
}
