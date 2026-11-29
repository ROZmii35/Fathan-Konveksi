// Ekspor laporan ke PDF (pdfkit) dan Excel (exceljs), serta nota pesanan pelanggan.
import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import { config } from '../config.js';
import { cashbook, profitLoss, dailyRecap } from './finance.js';

export const rp = (n) => `Rp ${Math.round(Number(n) || 0).toLocaleString('id-ID')}`;
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const monthName = (ym) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const GREEN = '#1d4d36';

function pdfToBuffer(build) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: 'FMK', Author: config.business.name } });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    build(doc);
    doc.end();
  });
}

function header(doc, title, subtitle) {
  doc.fillColor(GREEN).font('Times-Bold').fontSize(26).text('FMK', { continued: true })
    .font('Times-Italic').fontSize(11).text(`  ${config.business.name}`);
  doc.fillColor('#555').font('Helvetica').fontSize(8).text(config.business.address);
  doc.moveDown(1).fillColor('#111').font('Helvetica-Bold').fontSize(15).text(title);
  if (subtitle) doc.font('Helvetica').fontSize(9).fillColor('#555').text(subtitle);
  doc.moveDown(0.6).strokeColor('#cfd8d3').moveTo(48, doc.y).lineTo(547, doc.y).stroke().moveDown(0.6);
}

function row(doc, cols, widths, { bold = false, color = '#111' } = {}) {
  const y = doc.y;
  let x = 48;
  doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).fillColor(color);
  cols.forEach((c, i) => {
    const right = typeof c === 'number' || /^(Rp|-Rp)/.test(String(c));
    doc.text(typeof c === 'number' ? rp(c) : String(c ?? ''), x, y, { width: widths[i] - 6, align: right ? 'right' : 'left' });
    x += widths[i];
  });
  doc.y = Math.max(doc.y, y + 14);
  doc.x = 48;
  if (doc.y > 770) doc.addPage();
}

export function invoicePdf(o) {
  return pdfToBuffer((doc) => {
    header(doc, `Nota pesanan ${o.order_number}`, `Tanggal pesan ${o.order_date}${o.due_date ? ` - tenggat ${o.due_date}` : ''}`);
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#111').text(o.customer);
    if (o.contact_name) doc.font('Helvetica').fontSize(9).text(`a.n. ${o.contact_name}`);
    doc.moveDown();
    const w = [150, 110, 60, 60, 60, 59];
    row(doc, ['Produk', 'Bahan / ukuran', 'Warna', 'Jumlah', 'Harga', 'Subtotal'], w, { bold: true });
    for (const it of o.items) row(doc, [it.product, [it.material, it.size].filter(Boolean).join(', '), it.color, `${it.quantity} pcs`, it.unit_price, it.subtotal], w);
    doc.moveDown(0.5);
    const w2 = [380, 119];
    row(doc, ['Total', o.total], w2, { bold: true });
    for (const p of o.payments.filter((x) => x.status === 'terverifikasi')) row(doc, [`${p.type} (${p.date}, ${p.method})`, `-${rp(p.amount)}`], w2);
    row(doc, ['Sisa tagihan', o.remaining], w2, { bold: true, color: o.remaining ? '#a35b00' : GREEN });
    doc.moveDown(1.5).font('Helvetica').fontSize(9).fillColor('#333').text(`Transfer ke: ${config.business.bank}`);
    doc.text(`Status: ${o.status_label}. Dokumen ini dibuat otomatis oleh sistem FMK.`);
  });
}

export async function financePdf(ym) {
  const [book, pl, daily] = await Promise.all([cashbook(ym), profitLoss(ym), dailyRecap(ym)]);
  return pdfToBuffer((doc) => {
    header(doc, `Laporan keuangan ${monthName(ym)}`, `Dicetak ${new Date().toLocaleString('id-ID')}`);
    doc.font('Helvetica-Bold').fontSize(11).fillColor(GREEN).text('Laba rugi').moveDown(0.3);
    const w = [380, 119];
    for (const r of pl.revenue) row(doc, [r.label, r.amount], w);
    for (const c of pl.costs) row(doc, [c.category, `-${rp(c.amount)}`], w);
    row(doc, ['Laba bersih', pl.net], w, { bold: true });
    row(doc, ['Margin', `${pl.margin}% dari pendapatan`], w);
    doc.moveDown().font('Helvetica-Bold').fontSize(11).fillColor(GREEN).text('Ringkasan kas').moveDown(0.3);
    row(doc, ['Saldo awal', book.opening], w);
    row(doc, ['Kas masuk', book.masuk], w);
    row(doc, ['Kas keluar', `-${rp(book.keluar)}`], w);
    row(doc, ['Saldo akhir', book.closing], w, { bold: true });
    doc.moveDown().font('Helvetica-Bold').fontSize(11).fillColor(GREEN).text('Rekap harian').moveDown(0.3);
    const wd = [120, 130, 130, 119];
    row(doc, ['Tanggal', 'Masuk', 'Keluar', 'Transaksi'], wd, { bold: true });
    for (const d of daily) row(doc, [d.date, d.masuk, d.keluar, String(d.transaksi)], wd);
    doc.addPage();
    doc.font('Helvetica-Bold').fontSize(11).fillColor(GREEN).text('Buku kas').moveDown(0.3);
    const wb = [60, 170, 90, 60, 60, 59];
    row(doc, ['Tanggal', 'Keterangan', 'Kategori', 'Masuk', 'Keluar', 'Saldo'], wb, { bold: true });
    for (const r of [...book.rows].reverse()) row(doc, [r.date, r.description, r.category, r.masuk ? r.masuk : '', r.keluar ? r.keluar : '', r.balance], wb);
  });
}

export async function financeXlsx(ym) {
  const [book, pl, daily] = await Promise.all([cashbook(ym), profitLoss(ym), dailyRecap(ym)]);
  const wb = new ExcelJS.Workbook();
  wb.creator = config.business.name;
  const money = '"Rp"#,##0';
  const head = (ws) => { ws.getRow(1).font = { bold: true }; ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE3EEE8' } }; };

  const s1 = wb.addWorksheet('Laba rugi');
  s1.columns = [{ header: 'Pos', key: 'k', width: 42 }, { header: 'Nominal', key: 'v', width: 20, style: { numFmt: money } }];
  for (const r of pl.revenue) s1.addRow({ k: r.label, v: r.amount });
  for (const c of pl.costs) s1.addRow({ k: c.category, v: -c.amount });
  s1.addRow({ k: 'Laba bersih', v: pl.net }).font = { bold: true };
  head(s1);

  const s2 = wb.addWorksheet('Buku kas');
  s2.columns = [
    { header: 'Tanggal', key: 'date', width: 12 }, { header: 'Keterangan', key: 'description', width: 40 },
    { header: 'Kategori', key: 'category', width: 20 }, { header: 'No. pesanan', key: 'order_number', width: 16 },
    { header: 'Masuk', key: 'masuk', width: 16, style: { numFmt: money } }, { header: 'Keluar', key: 'keluar', width: 16, style: { numFmt: money } },
    { header: 'Saldo', key: 'balance', width: 18, style: { numFmt: money } },
  ];
  s2.addRow({ description: 'Saldo awal', balance: book.opening });
  for (const r of [...book.rows].reverse()) s2.addRow(r);
  head(s2);

  const s3 = wb.addWorksheet('Rekap harian');
  s3.columns = [{ header: 'Tanggal', key: 'date', width: 12 }, { header: 'Masuk', key: 'masuk', width: 18, style: { numFmt: money } },
    { header: 'Keluar', key: 'keluar', width: 18, style: { numFmt: money } }, { header: 'Transaksi', key: 'transaksi', width: 12 }];
  daily.forEach((d) => s3.addRow(d));
  head(s3);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
