import { ACCOUNTS } from './accounts.js';

// Data referensi wajib (peran, kategori). Idempoten: aman dijalankan berulang.
// Kategori pengeluaran bawaan -> akun beban di laporan laba rugi (bisa diubah di halaman Setup).
const CATEGORY_ACCOUNT = {
  'Bahan baku': '5-50500', 'Upah jahit': '5-50203', Operasional: '6-60211', 'Perlengkapan jahit': '5-50500', Pengiriman: '5-50300',
};

export async function seedBase(db) {
  const have = new Set((await db('accounts').select('code')).map((a) => a.code));
  const missing = ACCOUNTS.filter(([code]) => !have.has(code));
  if (missing.length) {
    await db.batchInsert('accounts', missing.map(([code, name, category, cash_activity]) => ({ code, name, category, cash_activity })), 50);
  }
  const roles = [
    ['owner', 'Pemilik usaha (super admin)'],
    ['admin', 'Staf/admin operasional, akses dibatasi oleh tugas (ABAC)'],
    ['customer', 'Pelanggan'],
  ];
  for (const [name, description] of roles) {
    if (!(await db('roles').where({ name }).first())) await db('roles').insert({ name, description });
  }
  for (const name of ['Bahan baku', 'Upah jahit', 'Operasional', 'Perlengkapan jahit', 'Pengiriman']) {
    if (!(await db('expense_categories').where({ name }).first())) await db('expense_categories').insert({ name });
  }
  for (const [name, account_code] of Object.entries(CATEGORY_ACCOUNT)) {
    await db('expense_categories').where({ name }).whereNull('account_code').update({ account_code });
  }
  for (const name of ['Hijab', 'Seragam']) {
    if (!(await db('product_categories').where({ name }).first())) await db('product_categories').insert({ name });
  }
}
