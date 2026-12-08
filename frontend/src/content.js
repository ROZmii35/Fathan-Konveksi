// Konten halaman publik FMK (Beranda, Tentang Kami, Galeri).
// Teks dan angka dikumpulkan di satu berkas supaya mudah diperbarui tanpa menyentuh tata letak.
//
// PERLU DIKONFIRMASI KE PEMILIK USAHA SEBELUM DIPUBLIKASIKAN:
// angka pada STATS dan FACILITIES diambil dari desain revisi tim (Designrevisi_FMK.pdf),
// belum diverifikasi dengan data usaha yang sebenarnya.

export const STATS = [
  { value: 150000, suffix: '+', label: 'Helai hijab dan seragam selesai dijahit' },
  { value: 350, suffix: '+', label: 'Sekolah, pesantren, dan komunitas' },
  { value: 99.2, suffix: '%', decimals: 1, label: 'Pesanan diserahkan sesuai tenggat' },
  { value: 45, suffix: ' orang', label: 'Penjahit dan staf produksi' },
];

export const STEPS = [
  ['Konsultasi dan penawaran', 'Kirim model, bahan, warna, ukuran, dan jumlah. Admin menghitung harga dan tenggat selesai.'],
  ['Bayar uang muka', 'Setelah DP diterima, pesanan mendapat nomor sendiri dan masuk antrean produksi.'],
  ['Potong dan jahit', 'Kain dipotong sesuai ukuran lalu dijahit. Di akun Anda, tahap ini tampil sebagai Diproses.'],
  ['Finishing dan pemeriksaan', 'Jahitan dirapikan, setiap potong diperiksa, lalu dikemas per pesanan.'],
  ['Serah terima dan pelunasan', 'Pesanan diserahkan atau dikirim, lalu sisa tagihan dilunasi dan tercatat di akun.'],
];

// Pilihan finishing per produk (dicocokkan dengan nama produk di katalog).
export const FINISHING_BY_PRODUCT = {
  'hijab segi empat': ['Neci rapat', 'Single stitch'],
  pashmina: ['Neci rapat', 'Single stitch'],
  'bergo (hijab instan)': ['Overdeck', 'Single stitch'],
  khimar: ['Neci rapat', 'Single stitch'],
  seragam: ['Double stitch', 'Overdeck'],
};

export const FINISHING = [
  { type: 'neci', name: 'Neci rapat', tag: 'Hijab voal', body: 'Tepi kain dikunci benang rapat sehingga ringan dan tidak bertiras. Cocok untuk voal dan ceruty.', fabric: '#c9b8a6' },
  { type: 'single', name: 'Single stitch', tag: 'Rapi dan tipis', body: 'Satu jalur jahitan lurus di tepi lipatan. Tampilannya bersih untuk hijab harian dan pashmina.', fabric: '#a7b8a0' },
  { type: 'double', name: 'Double stitch', tag: 'Seragam', body: 'Dua jalur jahitan sejajar untuk sambungan yang sering tertarik, seperti bahu dan sisi kemeja.', fabric: '#3c5a80' },
  { type: 'overdeck', name: 'Overdeck', tag: 'Bahan kaos', body: 'Jahitan rantai melar untuk jersey dan bahan kaos, jadi tepi tetap lentur saat dipakai.', fabric: '#7b5e57' },
];

export const CLIENT_TYPES = [
  { initials: 'SK', name: 'Sekolah dan madrasah', items: 'Hijab seragam, kemeja, rok' },
  { initials: 'PS', name: 'Pesantren dan boarding school', items: 'Khimar, bergo, seragam harian' },
  { initials: 'MT', name: 'Majelis taklim dan komunitas', items: 'Pashmina, gamis, hijab acara' },
  { initials: 'BM', name: 'Butik dan brand muslimah', items: 'Produksi koleksi hijab' },
  { initials: 'IN', name: 'Instansi dan klinik', items: 'Seragam kerja dan hijab staf' },
  { initials: 'TH', name: 'Tim hadroh dan kegiatan', items: 'Seragam tampil dan bergo' },
];

export const FAQ = [
  ['Apakah FMK menyediakan bahan, atau pemesan membawa kain sendiri?', 'Bahan disediakan FMK sesuai pilihan di katalog. Kalau Anda ingin memakai kain sendiri, tanyakan dulu ke admin lewat WhatsApp supaya jenis kain dan ongkos jahitnya bisa diperiksa.'],
  ['Berapa jumlah minimum pemesanan?', 'Jumlah minimum bergantung pada model dan bahan. Admin akan menyebutkannya di penawaran setelah Anda mengirim kebutuhan pesanan.'],
  ['Apakah bisa melihat contoh kain sebelum produksi?', 'Bisa. Warna di layar bisa sedikit berbeda dari kain asli, jadi sebaiknya minta contoh kain sebelum produksi dimulai.'],
  ['Berapa lama pesanan selesai?', 'Tenggat dihitung admin dari jumlah pesanan dan antrean produksi, lalu ditulis di pesanan Anda. Setiap tahap jahitan bisa dipantau dari akun pelanggan.'],
  ['Bagaimana cara pembayarannya?', 'Pesanan masuk antrean setelah uang muka dibayar. Sisanya bisa dicicil dan dilunasi saat serah terima. Setiap pembayaran tercatat di menu Tagihan.'],
  ['Apakah ada nota untuk lembaga atau sekolah?', 'Ada. Setiap pesanan punya nomor dan nota, dan setiap pembayaran dicatat lengkap dengan sisa tagihannya.'],
];

// ----- Tentang Kami -----
export const COMMITMENTS = [
  ['Standar kerapian jahitan', 'Jahitan diperiksa per potong sebelum dikemas.', 'Tiap pesanan'],
  ['Bahan sesuai pesanan', 'Jenis dan warna kain dicatat di pesanan sejak awal.', 'Sejak DP'],
  ['Pemeriksaan sebelum serah terima', 'Potongan cacat dipisahkan dan diperbaiki dulu.', 'Finishing'],
  ['Tenggat tertulis', 'Tanggal selesai disepakati dan bisa dipantau di akun.', 'Tiap pesanan'],
];

export const MISSIONS = [
  ['ruler', 'Standar mutu konsisten', 'Ukuran, pola, dan jahitan dijaga sama dari potong pertama sampai terakhir.'],
  ['eye', 'Transparansi tahap kerja', 'Pelanggan bisa melihat posisi pesanannya kapan saja dari akun.'],
  ['heart', 'Kesejahteraan penjahit', 'Upah dan beban kerja penjahit dicatat dan dibayar tepat waktu.'],
  ['layers', 'Kain tepat guna', 'Bahan dipilih sesuai pemakaian: sekolah, ibadah, olahraga, atau acara.'],
];

export const ADVANTAGES = [
  ['eye', 'Pantau sendiri', 'Pantau tahap jahit mandiri', 'Nomor pesanan, tahap jahitan, dan sisa tagihan tampil di akun pelanggan.'],
  ['needle', 'Mutu jahitan', 'Standar jahitan rapi', 'Pilihan neci, single, double stitch, dan overdeck sesuai jenis kain.'],
  ['sparkle', 'Warna nyata', 'Contoh kain dan warna', 'Kartu warna di web dan contoh kain fisik sebelum produksi dimulai.'],
  ['clock', 'Tepat waktu', 'Tenggat tertulis', 'Tanggal selesai dicatat sejak awal dan pesanan yang mendekati tenggat ditandai.'],
];

export const FACILITIES = [
  ['30+ unit', 'Mesin jahit dan neci', 'Mesin jahit, neci, dan overdeck'],
  ['12 meter', 'Meja pola', 'Untuk memotong banyak lapis sekaligus'],
  ['4 unit', 'Mesin potong', 'Potongan seragam dan presisi'],
  ['30.000 pcs', 'Kapasitas per bulan', 'Tergantung model dan bahan'],
];

export const PAPERWORK = [
  ['file', 'Nota bernomor', 'Untuk setiap pesanan'],
  ['receipt', 'Kwitansi pembayaran', 'DP, cicilan, pelunasan'],
  ['wallet', 'Rincian tagihan', 'Sisa tagihan selalu terbaru'],
  ['calendar', 'Tenggat tertulis', 'Disepakati di awal'],
];

// ----- Foto -----
// Foto sementara dari Unsplash (lisensi Unsplash, bebas dipakai) sebagai ILUSTRASI,
// bukan hasil karya FMK. Ganti `img` dengan foto karya asli ketika sudah tersedia.
export const unsplash = (id, w = 900) => `https://images.unsplash.com/photo-${id}?w=${w}&q=75&auto=format&fit=crop`;

export const FACILITY_PHOTOS = [
  { img: '1718117059204-8380b0706219', small: 'Pemotongan presisi', title: 'Meja potong pola', body: 'Kain dipotong berlapis mengikuti pola ukuran.', color: '#c9b8a6', kind: 'stack' },
  { img: '1606501126768-b78d4569d3f9', small: 'Jahit dan finishing', title: 'Penjahit berpengalaman', body: 'Setiap potong diperiksa sebelum masuk kemasan.', color: '#1f4d37', kind: 'hanger' },
];

// ----- Galeri -----
export const GALLERY_CATS = [
  ['semua', 'Semua karya'],
  ['hijab', 'Hijab segi empat'],
  ['seragam', 'Seragam lembaga dan sekolah'],
  ['pashmina', 'Pashmina dan bergo'],
  ['detail', 'Detail jahitan dan finishing'],
];

export const GALLERY = [
  { cat: 'hijab', title: 'Hijab voal ultrafine, warna sage', note: 'Seragam guru, 120 pcs', color: '#a7b8a0', kind: 'stack', size: 'wide', img: '1705250466297-90035b3a2b26' },
  { cat: 'seragam', title: 'Blazer dan rok seragam sekolah', note: 'Hijau botol, bordir logo', color: '#1f4d37', kind: 'hanger', size: 'tall', img: '1591219233007-4ac041f8c2be' },
  { cat: 'pashmina', title: 'Pashmina ceruty babydoll', note: 'Komunitas, dusty pink', color: '#d7a5a5', kind: 'fold', img: '1571498521264-5fcaa7f8edf4' },
  { cat: 'detail', title: 'Tepi neci rapat', note: 'Voal, benang senada', color: '#c9b8a6', kind: 'fold', img: '1641320197434-6ae0ca235048' },
  { cat: 'hijab', title: 'Hijab segi empat katun paris', note: 'Pengajian, navy', color: '#243659', kind: 'fold', img: '1542380841-5eef57349ca1' },
  { cat: 'seragam', title: 'Kemeja seragam pesantren', note: 'Putih tulang, double stitch', color: '#efe8da', kind: 'hanger', img: '1555529771-835f59fc5efe' },
  { cat: 'pashmina', title: 'Bergo jersey premium', note: 'Olahraga SD, maroon', color: '#7a2433', kind: 'stack', size: 'wide', img: '1545153252-0e2e698f0330' },
  { cat: 'detail', title: 'Overdeck pada bergo', note: 'Jersey, tepi lentur', color: '#7b5e57', kind: 'fold', img: '1625479144604-ae69462778b7' },
  { cat: 'hijab', title: 'Khimar wolfis dua lapis', note: 'Majelis taklim, mocca', color: '#a08268', kind: 'stack', size: 'tall', img: '1585728748176-455ac5eed962' },
  { cat: 'seragam', title: 'Seragam tim hadroh', note: 'Hitam dan emas', color: '#22252a', kind: 'hanger', size: 'wide', img: '1585412459272-762fb93357c3' },
];
