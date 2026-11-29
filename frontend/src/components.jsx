import { STAGES, dateShort } from './format.js';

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
