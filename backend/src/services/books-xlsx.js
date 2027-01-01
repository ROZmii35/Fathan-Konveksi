// Unduhan Excel satu tahun: satu sheet per halaman pembukuan.
import ExcelJS from 'exceljs';
import { loadLedger } from './ledger.js';
import * as books from './books.js';

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const MONEY = '#,##0;(#,##0);"-"';
const GREEN = 'FF183D2C';
// Cegah teks dari pengguna dibaca sebagai rumus saat file dibuka/di-ekspor ulang ke CSV.
const safe = (v) => (typeof v === 'string' && /^[=+\-@]/.test(v) ? `'${v}` : v);

export async function booksXlsx(year) {
  const L = await loadLedger();
  const wb = new ExcelJS.Workbook();
  wb.creator = L.settings.company_name;

  const title = (ws, text) => {
    ws.addRow([L.settings.company_name]).font = { bold: true, size: 13 };
    ws.addRow([text]).font = { bold: true };
    ws.addRow([]);
  };
  const header = (ws, cells) => {
    const r = ws.addRow(cells);
    r.eachCell((c) => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GREEN } }; c.alignment = { wrapText: true, vertical: 'middle' }; });
    ws.views = [{ state: 'frozen', ySplit: r.number }];
  };
  const report = (name, text, rep) => {
    const ws = wb.addWorksheet(name);
    title(ws, `${text} tahun ${year} (dalam IDR)`);
    header(ws, ['No. akun', 'Pos', 'YTD', ...MONTHS]);
    for (const r of rep.rows) {
      const x = ws.addRow(r.type === 'head' ? ['', r.label] : [r.code || '', r.label, r.ytd, ...r.months]);
      if (r.type !== 'acct') x.font = { bold: true };
    }
    ws.columns.forEach((c, i) => { c.width = i === 0 ? 11 : i === 1 ? 46 : 16; if (i > 1) c.numFmt = MONEY; });
  };
  const list = (name, text, cols, rows) => {
    const ws = wb.addWorksheet(name);
    title(ws, text);
    header(ws, cols.map((c) => c[0]));
    for (const r of rows) ws.addRow(cols.map(([, get]) => { const v = typeof get === 'function' ? get(r) : r[get]; return v === null || v === undefined ? '' : safe(v); }));
    ws.columns.forEach((c, i) => { c.width = cols[i]?.[2] || 16; if (cols[i]?.[3]) c.numFmt = cols[i][3]; });
  };
  const m = (label, key) => [label, key, 16, MONEY];

  report('Laba Rugi', 'Laporan laba rugi', books.profitLossReport(L, year));
  report('Neraca', 'Laporan neraca', books.balanceSheet(L, year));
  report('Arus Kas', 'Laporan arus kas', books.cashFlow(L, year));
  list('Jurnal Umum', `Jurnal umum ${year}`, [['Tanggal', 'date', 12], ['No. pesanan', 'order_number'], ['No. piutang/hutang', 'debt_number'], ['Aktivitas', 'activity', 12], ['Kategori', 'category', 22],
    ['No. akun', 'code', 11], ['Nama akun', 'name', 32], ['Catatan aset', 'asset_note', 22], ['Deskripsi', 'description', 46], m('Debet', 'debit'), m('Kredit', 'credit')], books.journal(L, year).rows);
  const debtCols = [['Tanggal', 'date', 12], ['Nomor', 'number', 16], ['Akun', 'account_name', 22], ['Pihak', 'party', 28], ['Keterangan', 'description', 36], ['Jatuh tempo', 'due_date', 12],
    m('Nominal awal', 'principal'), ['Bunga (%)', 'interest_pct', 10], m('Nominal akhir', 'total'), m('Terbayar', 'paid'), m('Sisa', 'remaining')];
  list('Piutang', 'Piutang usaha', debtCols, await books.receivables(L));
  list('Hutang', 'Hutang usaha', debtCols, books.debtList(L, 'hutang'));
  const inv = books.inventory(L);
  const inYear = (r) => r.date.startsWith(String(year));
  list('Pembelian Persediaan', `Pembelian & persediaan ${year}`, [['Tanggal', 'date', 12], ['Vendor', 'vendor', 26], ['Kode', 'code', 8], ['Nama barang', 'name', 30], ['Kuantitas', 'quantity', 11], ['Satuan', 'unit', 9],
    m('Harga satuan', 'unit_price'), m('Biaya kirim', 'shipping'), m('Return', 'return_amount'), m('Potongan', 'discount'), m('Nominal awal', 'gross'), ['Keluar', 'qty_out', 10], ['Rusak', 'damaged', 10], ['Sisa', 'qty_left', 10], m('Nominal akhir', 'value_left')], inv.purchases.filter(inYear));
  list('Barang Keluar', `Penjualan & pemakaian barang ${year}`, [['Tanggal', 'date', 12], ['Aktivitas', 'activity', 13], ['No. order', 'order_no', 18], ['Kode', 'code', 8], ['Nama barang', 'name', 30], ['Pelanggan', 'customer', 26],
    ['Kuantitas', 'quantity', 11], ['Satuan', 'unit', 9], m('Harga modal', 'unit_cost'), ['Margin (%)', 'margin_pct', 11], m('Harga jual', 'unit_price'), m('Nominal', 'amount')], inv.out.filter(inYear));
  list('Gaji', `Gaji karyawan ${year}`, [['Tanggal', 'date', 12], ['Nama', 'name', 26], ['Jabatan', 'position', 16], m('Gaji pokok', 'base'), m('Lembur', 'overtime'), m('Allowance', 'allowance'), m('Tunjangan/bonus', 'bonus'),
    m('Gaji kotor', 'gross'), m('Pajak', 'tax'), m('Potongan absensi', 'absence'), m('BPJS', 'bpjs'), m('Gaji bersih', 'net')], (await books.payrollList(year)).rows);
  list('Aset', 'Aset & depresiasi', [['Kode', 'code', 10], ['Nama', 'name', 28], ['Jenis', 'type', 24], ['Tanggal beli', 'date', 12], m('Nominal', 'amount'), ['Umur (thn)', 'life_years', 10], m('Nilai residu', 'residual'),
    m('Depresiasi/bulan', 'per_month'), m('Akumulasi', 'accumulated'), m('Nilai buku', 'book_value')], books.assetList(L).rows);
  list('Pendapatan', `Pendapatan usaha ${year}`, [['Tanggal', 'date', 12], ['Jatuh tempo', 'due_date', 12], ['No. pesanan', 'number', 16], ['Pelanggan', 'contact', 24], ['Instansi', 'company', 28], ['Kota', 'city', 16], ['Pesanan', 'project', 30],
    m('DPP', 'dpp'), m('PPN', 'ppn'), m('PPh final', 'pph'), m('Nominal', 'total'), m('Pendapatan bersih', 'net'), m('DP', 'dp'), m('Terbayar setelah DP', 'paid'), m('Sisa', 'remaining'), ['Status', 'status', 13]], (await books.projects(L, year)).rows);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
