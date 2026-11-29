// Data referensi wajib (peran, kategori). Idempoten: aman dijalankan berulang.
export async function seedBase(db) {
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
  for (const name of ['Hijab', 'Seragam']) {
    if (!(await db('product_categories').where({ name }).first())) await db('product_categories').insert({ name });
  }
}
