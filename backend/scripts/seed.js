// Data demo realistis (relatif terhadap tanggal hari ini). Jalankan: npm run seed -- --reset
import { db, migrate, migrationConfig, localDate } from '../src/db/knex.js';
import { seedBase } from '../src/db/seed-base.js';
import { hashPassword, encrypt, phoneIndex } from '../src/security/crypto.js';
import { audit, flushAudit } from '../src/security/audit.js';

export const DEMO_PASSWORD = 'FmkDemo#2026';

export async function seedDemo() {
  const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return localDate(x); };
  const ts = (n, h = 10) => { const x = new Date(); x.setDate(x.getDate() + n); x.setHours(h, 15, 0, 0); return x.toISOString(); };
  const role = async (n) => (await db('roles').where({ name: n }).first()).id;
  const ins = async (t, row) => { const [r] = await db(t).insert(row).returning('id'); return r.id ?? r; };

  // ---------- Pelanggan ----------
  const C = {};
  const customers = [
    ['sehati', 'Komunitas Muslimah Sehati', 'Nadia Putri', '081277817781', 'Jl. Melati No. 8, RT 02/RW 05, Bandung', 'komunitas', -260],
    ['fikri', 'SDIT Al-Fikri', 'Hana Yuliani', '081344204420', 'Jl. Pendidikan No. 12, Solokanjeruk', 'sekolah', -300],
    ['bina', 'SMP Bina Insani', 'Ratna Sari', '085712041204', 'Jl. Raya Majalaya No. 45', 'sekolah', -200],
    ['butik', "Butik Hana Syar'i", 'Salma Nurul', '082166506650', 'Ruko Ciparay Blok B2', 'butik', -320],
    ['nurulhuda', 'Majelis Taklim Nurul Huda', 'Aisyah Rahmah', '081233983398', 'Kp. Sapan RT 01/RW 03', 'komunitas', -150],
    ['amanah', 'Klinik Pratama Amanah', 'Lina Kusuma', '081388128812', 'Jl. Raya Rancaekek No. 7', 'instansi', -40],
    ['alikhlas', 'Yayasan Rumah Quran Al-Ikhlas', 'Rahmat Hidayat', '085209170917', 'Jl. Cikoneng No. 3', 'pesantren', -30],
    ['pelangi', 'TK Pelangi Ceria', 'Fitri Handayani', '083822752275', 'Perum Bumi Rancaekek Kencana', 'sekolah', -25],
    ['darulilmi', 'SMA Plus Darul Ilmi', 'Dedi Kurnia', '081290019001', 'Jl. Pesantren No. 1, Majalaya', 'sekolah', -60],
    ['attaqwa', 'Remaja Masjid At-Taqwa', 'Fajar Ramdani', '089611221122', 'Masjid At-Taqwa, Bojongemas', 'komunitas', -90],
    ['alhikmah', 'Tim Hadroh Remaja Al-Hikmah', 'Ujang Saepul', '081555334433', 'Kp. Bojong RT 04', 'komunitas', -45],
    ['muhajirin', 'Pengajian Al-Muhajirin', 'Euis Komalasari', '085733445566', 'Jl. Sapan No. 21', 'komunitas', -50],
    ['bungabangsa', 'TK Bunga Bangsa', 'Rini Apriani', '081911112222', 'Jl. Bojongemas No. 9', 'sekolah', -80],
    ['tpa', 'Guru TPA Ar-Rahman', 'Siti Maryam', '082233334444', 'Kp. Ranca Tunjung', 'pesantren', -70],
  ];
  for (const [k, name, contact, phone, addr, type, since] of customers) {
    C[k] = await ins('customers', { name, contact_name: contact, phone_enc: encrypt(phone), phone_hash: phoneIndex(phone), address_enc: encrypt(addr), customer_type: type, created_at: ts(since) });
  }

  // ---------- Pengguna ----------
  const U = {};
  const users = [
    ['owner', 'owner', 'Pemilik FMK', 'owner@fmk.id', '081211001100', [], true, null],
    ['siti', 'admin', 'Siti Rahmawati', 'siti@fmk.id', '081322712271', ['pesanan', 'pembayaran', 'pelanggan'], true, null],
    ['dewi', 'admin', 'Dewi Lestari', 'dewi@fmk.id', '085744104410', ['produksi', 'stok'], true, null],
    ['rina', 'admin', 'Rina Marlina', 'rina@fmk.id', '081290329032', ['produksi'], true, null],
    ['ahmad', 'admin', 'Ahmad Fauzi', 'ahmad@fmk.id', '082155185518', ['pesanan'], false, null],
    ['nadia', 'customer', 'Nadia Putri', 'nadia.sehati@email.com', '081277817781', [], true, 'sehati'],
    ['rahmat', 'customer', 'Rahmat Hidayat', 'rahmat.alikhlas@email.com', '085209170917', [], true, 'alikhlas'],
    ['lina', 'customer', 'Lina Kusuma', 'lina.amanah@email.com', '081388128812', [], true, 'amanah'],
    ['hana', 'customer', 'Hana Yuliani', 'hana.alfikri@email.com', '081344204420', [], true, 'fikri'],
    ['fitri', 'customer', 'Fitri Handayani', 'fitri.pelangi@email.com', '083822752275', [], true, 'pelangi'],
  ];
  for (const [k, r, name, email, phone, duties, active, cust] of users) {
    U[k] = await ins('users', {
      role_id: await role(r), customer_id: cust ? C[cust] : null, name, email, email_verified: k !== 'fitri', password: await hashPassword(DEMO_PASSWORD), // salt unik per akun
      phone_enc: encrypt(phone), phone_hash: phoneIndex(phone), duties: JSON.stringify(duties), is_active: active,
      created_at: ts(-120), last_login_at: ts(k === 'owner' ? 0 : -2, 9),
    });
  }

  // ---------- Produk ----------
  const P = {};
  const hijab = (await db('product_categories').where({ name: 'Hijab' }).first()).id;
  const seragam = (await db('product_categories').where({ name: 'Seragam' }).first()).id;
  const products = [
    ['segi', hijab, 'Hijab segi empat', 'Kain persegi, dipakai dengan dilipat segitiga', 'Voal ultrafine, Ceruty babydoll, Katun paris', 'Seragam sekolah, pengajian, dan acara keluarga', '110 x 110 cm, 115 x 115 cm, 130 x 130 cm', 38000],
    ['pashmina', hijab, 'Pashmina', 'Kain panjang, dililit atau diselempangkan', 'Ceruty babydoll, Jersey, Diamond crepe', 'Seragam kantor, komunitas, dan pengiring pengantin', '75 x 175 cm, 75 x 200 cm', 42000],
    ['bergo', hijab, 'Bergo (hijab instan)', 'Hijab instan berpet, tinggal pakai', 'Jersey premium, Wolfis', 'Seragam sekolah dasar, olahraga, dan pesantren', 'S, M, L, XL', 33000],
    ['khimar', hijab, 'Khimar', 'Panjang menutup dada sampai punggung', 'Wolfis, Ceruty babydoll, Diamond crepe', 'Pesantren dan majelis taklim', 'M, L, XL', 55000],
    ['seragam', seragam, 'Seragam', 'Kemeja, gamis, atau rok seragam', 'Toyobo, Katun, American drill', 'Kemeja, gamis, dan rok seragam sekolah atau kantor', 'S, M, L, XL, XXL', 95000],
  ];
  let so = 1;
  for (const [k, cat, name, desc, mats, use, sizes, price] of products) {
    P[k] = await ins('products', { category_id: cat, name, description: desc, materials: mats, typical_use: use, sizes, selling_price: price, sort_order: so++ });
  }

  // ---------- Bahan baku ----------
  const M = {};
  const mats = [
    ['voal-sage', 'Voal ultrafine', 'Sage', 'kain', 18, 50, 'm', -1], ['voal-navy', 'Voal ultrafine', 'Navy', 'kain', 145, 50, 'm', -3],
    ['voal-hb', 'Voal ultrafine', 'Hijau botol', 'kain', 62, 50, 'm', -6], ['ceruty-salem', 'Ceruty babydoll', 'Salem', 'kain', 88, 40, 'm', -11],
    ['ceruty-ungu', 'Ceruty babydoll', 'Ungu terong', 'kain', 54, 40, 'm', -9], ['jersey-mocca', 'Jersey premium', 'Mocca', 'kain', 34, 15, 'kg', -4],
    ['wolfis-hitam', 'Wolfis', 'Hitam', 'kain', 76, 40, 'm', -7], ['diamond-lilac', 'Diamond crepe', 'Lilac', 'kain', 40, 30, 'm', -12],
    ['benang-hitam', 'Benang jahit', 'Hitam', 'benang', 4, 10, 'cone', -1], ['benang-navy', 'Benang jahit', 'Navy', 'benang', 12, 10, 'cone', -3],
    ['label', 'Label kain FMK', '-', 'aksesori', 1800, 500, 'pcs', -5], ['kancing', 'Kancing kemeja 14 mm', 'Putih', 'aksesori', 2400, 1000, 'pcs', -19],
    ['plastik', 'Plastik kemasan 25 x 35 cm', 'Bening', 'kemasan', 120, 300, 'lembar', -2],
  ];
  for (const [k, name, color, cat, stock, min, unit, upd] of mats) {
    M[k] = await ins('raw_materials', { material_name: name, color, category: cat, stock, min_stock: min, unit, updated_at: ts(upd) });
  }

  // ---------- Pesanan ----------
  const O = {};
  let seq = {};
  const number = (date) => {
    const p = `FMK-${date.slice(2, 4)}${date.slice(5, 7)}-`;
    seq[p] = (seq[p] || 0) + 1;
    return p + String(seq[p]).padStart(3, '0');
  };
  const FLOW = ['menunggu_dp', 'pesanan_masuk', 'diproses', 'finishing', 'selesai', 'diserahkan'];
  async function order(key, { cust, prod, material, size = '', colors, price, start, due, status, pays = [], note = '', update, by = 'siti' }) {
    const date = d(start);
    const total = colors.reduce((s, [, q]) => s + q * price, 0);
    const id = await ins('orders', {
      customer_id: C[cust], user_id: U[by], order_number: number(date), order_date: date, status, total_amount: total,
      due_date: d(due), notes: note, update_note: update?.[0] || null, update_note_at: update ? ts(update[1], 14) : null,
      update_note_by: update ? 'Siti dari FMK' : null, created_at: ts(start), updated_at: ts(start),
    });
    for (const [color, q] of colors) {
      await db('order_details').insert({ order_id: id, product_id: P[prod], material, color, size, quantity: q, unit_price: price, subtotal: q * price });
    }
    const amountOf = (amt) => (amt <= 1 ? Math.round(total * amt) : amt);
    const fixed = pays.filter((p) => p[0] !== 'rest').reduce((s, p) => s + amountOf(p[0]), 0);
    for (const [amt, type, day] of pays) {
      await db('payments').insert({
        order_id: id, amount: amt === 'rest' ? total - fixed : amountOf(amt),
        payment_method: 'Transfer bank', payment_type: type, payment_date: d(day), status: 'terverifikasi', recorded_by: U.siti, verified_by: U.siti, created_at: ts(day, 11),
      });
    }
    const i = FLOW.indexOf(status);
    if (i >= 2) {
      const fin = i >= 4 ? Math.min(due - 2, -1) : null;
      await db('production').insert({ order_id: id, status, start_date: d(start + 3), finish_date: fin !== null ? d(fin) : null, handover_date: i >= 5 ? d(Math.min(due, 0)) : null });
      if (i >= 4) {
        await db('incomes').insert({ source: 'pesanan', order_id: id, amount: total, income_date: d(fin), description: `Pesanan selesai ${(await db('orders').where({ id }).first()).order_number}`, user_id: U.dewi, created_at: ts(fin, 16) });
      }
    }
    O[key] = id;
    return id;
  }

  // Riwayat (sudah diserahkan) beberapa bulan terakhir -> grafik arus kas & laba rugi terisi.
  const history = [
    ['h1', 'sehati', 'segi', 'Voal ultrafine', [['Navy', 100]], 36000, -250, -230],
    ['h2', 'butik', 'pashmina', 'Ceruty babydoll', [['Dusty pink', 150], ['Salem', 100]], 40000, -170, -150],
    ['h3', 'fikri', 'bergo', 'Jersey premium', [['Putih', 220]], 31000, -160, -140],
    ['h4', 'sehati', 'pashmina', 'Ceruty babydoll', [['Dusty pink', 60]], 42000, -138, -118],
    ['h5', 'bina', 'seragam', 'Toyobo', [['Navy', 90]], 92000, -125, -100],
    ['h6', 'butik', 'khimar', 'Wolfis', [['Hitam', 120], ['Army', 80]], 52000, -105, -85],
    ['h7', 'nurulhuda', 'khimar', 'Wolfis', [['Hitam', 80]], 54000, -95, -72],
    ['h8', 'fikri', 'segi', 'Voal ultrafine', [['Hijau botol', 300]], 35000, -80, -60],
    ['h9', 'butik', 'pashmina', 'Diamond crepe', [['Lilac', 200]], 41000, -70, -50],
    ['h10', 'bina', 'bergo', 'Jersey premium', [['Navy', 160]], 33000, -58, -38],
    ['h11', 'bungabangsa', 'bergo', 'Jersey premium', [['Coksu', 75]], 32000, -45, -26],
    ['h12', 'attaqwa', 'khimar', 'Ceruty babydoll', [['Salem', 100]], 48000, -38, -24],
  ];
  for (const [k, cust, prod, mat, colors, price, start, due] of history) {
    await order(k, { cust, prod, material: mat, colors, price, start, due, status: 'diserahkan', pays: [[0.5, 'Uang muka', start + 1], ['rest', 'Pelunasan', due]] });
  }

  // Pesanan berjalan (papan produksi).
  await order('a1', { cust: 'pelangi', prod: 'segi', material: 'Katun paris', size: '115 x 115 cm', colors: [['Dusty pink', 60]], price: 35000, start: -4, due: 21, status: 'menunggu_dp', note: 'Produksi dimulai setelah DP tercatat.' });
  await order('a2', { cust: 'alikhlas', prod: 'khimar', material: 'Wolfis', size: 'L', colors: [['Hitam', 90], ['Navy', 60]], price: 50000, start: -3, due: 28, status: 'pesanan_masuk', pays: [[2500000, 'Uang muka', -1]] });
  await order('a3', { cust: 'bina', prod: 'segi', material: 'Voal ultrafine', size: '115 x 115 cm', colors: [['Hijau botol', 180]], price: 36000, start: -14, due: 6, status: 'diproses', pays: [[0.5, 'Uang muka', -13]] });
  await order('a4', { cust: 'muhajirin', prod: 'khimar', material: 'Wolfis', colors: [['Lilac', 90]], price: 52000, start: -12, due: 10, status: 'diproses', pays: [[0.5, 'Uang muka', -11]] });
  await order('a5', { cust: 'sehati', prod: 'bergo', material: 'Jersey premium', size: 'M', colors: [['Mocca', 70]], price: 33000, start: -10, due: 12, status: 'diproses', pays: [[660000, 'Uang muka', -9]], update: ['Kain sudah dipotong, minggu ini mulai dijahit.', -2] });
  await order('a6', { cust: 'butik', prod: 'pashmina', material: 'Ceruty babydoll', colors: [['Salem', 100], ['Ungu terong', 100], ['Dusty pink', 50], ['Lilac', 50]], price: 40000, start: -9, due: 14, status: 'diproses', pays: [[0.5, 'Uang muka', -8]] });
  await order('a7', { cust: 'darulilmi', prod: 'segi', material: 'Voal ultrafine', size: '115 x 115 cm', colors: [['Navy', 200]], price: 37000, start: -8, due: 15, status: 'diproses', pays: [[4000000, 'Uang muka', -7]] });
  await order('a8', { cust: 'amanah', prod: 'seragam', material: 'Toyobo', size: 'M, L, XL', colors: [['Sage', 45]], price: 95000, start: -7, due: 18, status: 'diproses', pays: [[1800000, 'Uang muka', -6]] });
  await order('a9', { cust: 'nurulhuda', prod: 'khimar', material: 'Ceruty babydoll', colors: [['Ungu terong', 90]], price: 55000, start: -16, due: 3, status: 'finishing', pays: [[0.5, 'Uang muka', -15]] });
  await order('a10', { cust: 'alhikmah', prod: 'pashmina', material: 'Jersey', colors: [['Taupe', 40]], price: 42000, start: -15, due: 2, status: 'finishing', pays: [[0.5, 'Uang muka', -14]] });
  await order('a11', { cust: 'sehati', prod: 'segi', material: 'Voal ultrafine', size: '115 x 115 cm', colors: [['Sage', 120]], price: 38000, start: -20, due: 5, status: 'finishing', pays: [[3000000, 'Uang muka', -19]], note: 'Label nama komunitas dijahit di sudut kanan bawah. Kemas per 10 pcs.', update: ['Jahitan tepi sedang dirapikan. Setiap potong diperiksa lalu dikemas per 10 pcs sesuai catatan Anda.', -1] });
  await order('a12', { cust: 'fikri', prod: 'segi', material: 'Voal ultrafine', colors: [['Army', 250]], price: 35000, start: -25, due: -1, status: 'selesai', pays: [[0.5, 'Uang muka', -24], [1500000, 'Cicilan', -5]] });
  await order('a13', { cust: 'tpa', prod: 'bergo', material: 'Jersey premium', colors: [['Hitam', 50]], price: 34000, start: -22, due: 1, status: 'selesai', pays: [[1, 'Pelunasan', -21]] });
  await order('a14', { cust: 'attaqwa', prod: 'pashmina', material: 'Ceruty babydoll', colors: [['Sage', 100]], price: 41000, start: -30, due: -6, status: 'diserahkan', pays: [[0.5, 'Uang muka', -29], ['rest', 'Pelunasan', -6]] });

  // Pengajuan dari pelanggan (menunggu penawaran).
  const reqId = await ins('orders', {
    customer_id: C.amanah, order_number: number(d(-1)), order_date: d(-1), status: 'pengajuan', total_amount: 0, needed_date: d(40),
    customer_note: 'Untuk seragam perawat, mohon dibuatkan contoh 1 pcs dulu.', created_at: ts(-1), updated_at: ts(-1),
  });
  await db('order_details').insert({ order_id: reqId, product_id: P.segi, material: 'Voal ultrafine', color: 'Sage, Broken white', size: '115 x 115 cm', quantity: 80, unit_price: 0, subtotal: 0 });

  // ---------- Pemakaian bahan & mutasi stok ----------
  const mv = async (mat, type, qty, day, by, ord = null, note = '') => {
    await db('inventory_movements').insert({ material_id: M[mat], movement_type: type, quantity: qty, order_id: ord ? O[ord] : null, user_id: U[by], note, created_at: ts(day, 9) });
    if (type === 'keluar' && ord) {
      const p = await db('production').where({ order_id: O[ord] }).first();
      if (p) await db('material_usages').insert({ production_id: p.id, material_id: M[mat], quantity: qty, created_at: ts(day, 9) });
    }
  };
  await mv('voal-navy', 'masuk', 200, -6, 'siti', null, 'Dari pemasok');
  await mv('voal-hb', 'masuk', 100, -6, 'siti', null, 'Dari pemasok');
  await mv('plastik', 'masuk', 300, -5, 'siti', null, 'Dari pemasok');
  await mv('jersey-mocca', 'keluar', 9, -4, 'rina', 'a5');
  await mv('voal-navy', 'keluar', 230, -3, 'dewi', 'a7');
  await mv('voal-hb', 'keluar', 190, -12, 'dewi', 'a3');
  await mv('voal-sage', 'keluar', 140, -18, 'dewi', 'a11');
  await mv('benang-hitam', 'keluar', 6, -1, 'dewi', 'a9');

  // ---------- Pengeluaran (6 bulan) ----------
  const cat = async (n) => (await db('expense_categories').where({ name: n }).first()).id;
  const ex = { bb: await cat('Bahan baku'), up: await cat('Upah jahit'), op: await cat('Operasional'), pk: await cat('Perlengkapan jahit'), kr: await cat('Pengiriman') };
  for (let m = 5; m >= 0; m--) {
    const base = -m * 30;
    const rows = [
      [ex.bb, 4500000 + (m % 3) * 1200000, base - 25, 'Kain voal & ceruty dari pemasok'],
      [ex.up, 2800000, base - 22, 'Upah jahit minggu pertama'],
      [ex.up, 2650000, base - 15, 'Upah jahit minggu kedua'],
      [ex.up, 2900000, base - 8, 'Upah jahit minggu ketiga'],
      [ex.op, 650000, base - 20, 'Listrik dan internet workshop'],
      [ex.pk, 620000, base - 18, 'Benang, label, dan plastik kemasan'],
      [ex.kr, 350000 + (m % 2) * 150000, base - 10, 'Ongkos kirim pesanan'],
    ];
    for (const [category_id, amount, day, description] of rows) {
      if (day > 0) continue;
      await db('expenses').insert({ category_id, amount, expense_date: d(day), description, user_id: U.owner, created_at: ts(day, 15) });
    }
  }
  await db('incomes').insert({ source: 'modal', amount: 35000000, income_date: d(-185), description: 'Saldo kas awal (modal usaha)', user_id: U.owner, created_at: ts(-185, 8) });
  await db('incomes').insert({ source: 'whatsapp', amount: 1250000, income_date: d(-9), description: 'Penjualan stok bergo lewat WhatsApp', user_id: U.owner, created_at: ts(-9, 17) });
  await db('incomes').insert({ source: 'langsung', amount: 780000, income_date: d(-3), description: 'Penjualan langsung di workshop', user_id: U.owner, created_at: ts(-3, 17) });

  // ---------- Pembukuan (karyawan, gaji, persediaan berharga, aset, piutang & hutang) ----------
  const cities = { sehati: ['Bandung', '40257'], fikri: ['Kab. Bandung', '40376'], bina: ['Kab. Bandung', '40382'], butik: ['Kab. Bandung', '40381'], nurulhuda: ['Kab. Bandung', '40376'], amanah: ['Sumedang', '45363'],
    alikhlas: ['Kab. Bandung', '40394'], pelangi: ['Kab. Bandung', '40394'], darulilmi: ['Garut', '44151'], attaqwa: ['Kab. Bandung', '40376'] };
  for (const [k, [city, postal_code]] of Object.entries(cities)) await db('customers').where({ id: C[k] }).update({ city, postal_code, payment_pref: 'Transfer', bank_name: 'BCA' });

  const E = {};
  for (const [k, name, nik, position] of [['jahit', 'Karyawan 1', '12001', 'Penjahit'], ['potong', 'Karyawan 2', '12002', 'Tukang potong'], ['kemas', 'Karyawan 3', '12003', 'Finishing']]) {
    E[k] = await ins('employees', { name, nik, position, created_at: ts(-120) });
  }
  for (const day of [-62, -32, -2]) {
    for (const [k, base, overtime, bonus] of [['jahit', 1400000, 150000, 0], ['potong', 1200000, 100000, 0], ['kemas', 1000000, 0, 50000]]) {
      await db('payrolls').insert({ employee_id: E[k], pay_date: d(day), base, overtime, bonus, bpjs: 40000, pay_code: '1-10004', user_id: U.owner, created_at: ts(day, 16) });
    }
  }

  // Pembelian menambah stok; sebagian dipakai/dijual sehingga nilai persediaan dan harga pokok ikut terisi.
  const buy = async (mat, vendor, quantity, unit_price, day, extra = {}) => {
    const { debt, damaged = 0, ...cols } = extra;
    const net = quantity * unit_price + (cols.shipping || 0) - (cols.discount || 0);
    const debt_id = debt ? await ins('debts', { kind: 'hutang', number: debt, debt_date: d(day), account_code: '2-20100', party: vendor, description: 'Pembelian bahan', due_date: d(day + 30), principal: net, created_at: ts(day) }) : null;
    const id = await ins('stock_purchases', { purchase_date: d(day), vendor, material_id: M[mat], quantity, unit_price, pay_code: debt ? null : '1-10004', debt_id, user_id: U.owner, created_at: ts(day), ...cols });
    const base = { material_id: M[mat], purchase_id: id, move_date: d(day), user_id: U.owner, created_at: ts(day) };
    await db('inventory_movements').insert({ ...base, movement_type: 'masuk', quantity, note: `Pembelian dari ${vendor}` });
    if (damaged) await db('inventory_movements').insert({ ...base, movement_type: 'keluar', quantity: damaged, is_damage: true, note: 'Rusak/cacat saat diterima' });
    await db('raw_materials').where({ id: M[mat] }).increment('stock', quantity - damaged);
  };
  const yr = (day) => d(day).slice(0, 4);
  await buy('jersey-mocca', 'Pemasok Kain A', 30, 85000, -40, { shipping: 50000 });
  await buy('kancing', 'Pemasok Aksesori B', 1000, 350, -19, { damaged: 40 });
  await buy('wolfis-hitam', 'Pemasok Kain A', 60, 24000, -7, { debt: `HU/001/${yr(-7)}`, discount: 40000 });
  const sell = async (mat, order_no, customer_name, quantity, unit_cost, margin_pct, day) => {
    const unit_price = Math.ceil(unit_cost / (1 - margin_pct / 100) / 1000) * 1000;
    const id = await ins('goods_sales', { sale_date: d(day), activity: 'Penjualan', order_no, material_id: M[mat], customer_name, quantity, unit_cost, margin_pct, unit_price, pay_code: '1-10001', user_id: U.owner, created_at: ts(day) });
    await db('inventory_movements').insert({ material_id: M[mat], movement_type: 'keluar', quantity, sale_id: id, move_date: d(day), user_id: U.owner, note: `Penjualan ${order_no}`, created_at: ts(day) });
    await db('raw_materials').where({ id: M[mat] }).decrement('stock', quantity);
  };
  await sell('jersey-mocca', `BRG/${yr(-5)}/001`, "Butik Hana Syar'i", 45, 87000, 30, -5);

  await db('fixed_assets').insert([
    { code: 'AS001', name: 'Mesin jahit high speed', account_code: '1-10704', purchase_date: d(-150), amount: 6000000, life_years: 5, residual: 600000, contra_code: '3-30999', user_id: U.owner, created_at: ts(-150) },
    { code: 'AS002', name: 'Mesin obras', account_code: '1-10704', purchase_date: d(-70), amount: 3600000, life_years: 5, residual: 0, contra_code: '1-10004', user_id: U.owner, created_at: ts(-70) },
    { code: 'AS003', name: 'Meja potong', account_code: '1-10705', purchase_date: d(-150), amount: 1800000, life_years: 5, residual: 0, contra_code: '3-30999', user_id: U.owner, created_at: ts(-150) },
  ]);
  const loan = await ins('debts', { kind: 'hutang', number: `HU/00${yr(-100) === yr(-7) ? 2 : 1}/${yr(-100)}`, debt_date: d(-100), account_code: '2-20400', party: 'Bank (contoh)', description: 'Modal usaha', due_date: d(265), principal: 10000000, interest_pct: 6, contra_code: '1-10004', created_at: ts(-100) });
  await ins('debts', { kind: 'piutang', number: `PU/001/${yr(-20)}`, debt_date: d(-20), account_code: '1-10301', party: 'Karyawan 1', description: 'Kasbon', due_date: d(10), principal: 500000, contra_code: '1-10001', created_at: ts(-20) });
  for (const day of [-70, -40, -10]) {
    const j = await ins('journal_entries', { entry_date: d(day), description: 'Angsuran pinjaman bank', user_id: U.owner, created_at: ts(day) });
    await db('journal_lines').insert([{ entry_id: j, account_code: '2-20400', debit: 900000, credit: 0, debt_id: loan }, { entry_id: j, account_code: '1-10004', debit: 0, credit: 900000 }]);
  }
  const tarik = await ins('journal_entries', { entry_date: d(-60), description: 'Tarik tunai untuk kas harian', user_id: U.owner, created_at: ts(-60) });
  await db('journal_lines').insert([{ entry_id: tarik, account_code: '1-10001', debit: 2000000, credit: 0 }, { entry_id: tarik, account_code: '1-10004', debit: 0, credit: 2000000 }]);

  // ---------- Interaksi pelanggan ----------
  for (const [c, u, t, day] of [
    ['sehati', 'siti', 'Konfirmasi warna Sage lewat WhatsApp, pelanggan minta contoh kain.', -21],
    ['sehati', 'siti', 'Mengirim foto progres finishing.', -1],
    ['amanah', 'siti', 'Pelanggan bertanya seragam perawat, diarahkan mengajukan lewat akun.', -2],
    ['butik', 'siti', 'Negosiasi harga grosir untuk 300 pcs ke atas.', -9],
  ]) await db('customer_interactions').insert({ customer_id: C[c], user_id: U[u], description: t, interaction_date: ts(day, 13) });

  audit(null, 'SEED', { description: 'Data demo dibuat', user: { id: U.owner, name: 'sistem', role: 'system' } });
  await flushAudit();
  return { U, C, O, M, P };
}

if (process.argv[1]?.endsWith('seed.js')) {
  if (process.argv.includes('--reset')) {
    await db.migrate.rollback(migrationConfig, true);
  }
  await migrate();
  await seedBase(db);
  if (await db('users').first()) {
    console.log('Database sudah berisi data. Jalankan "npm run seed -- --reset" untuk mengulang dari awal (SEMUA DATA DIHAPUS).');
  } else {
    await seedDemo();
    console.log(`Data demo dibuat. Kata sandi semua akun demo: ${DEMO_PASSWORD}`);
  }
  await db.destroy();
}

