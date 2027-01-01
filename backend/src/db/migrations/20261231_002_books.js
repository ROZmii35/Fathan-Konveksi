// Modul pembukuan lengkap mengikuti file Excel mitra "Digital Dashboard Keuangan Usaha Barang & Jasa":
// daftar akun, jurnal umum, piutang/hutang, persediaan, gaji, aset & depresiasi, dan pengaturan.
// Migrasi ini hanya MENAMBAH tabel/kolom; data lama tidak diubah (kecuali penanda sumber modal awal data demo).

export async function up(knex) {
  const ts = (t) => t.string('created_at', 30).notNullable();
  const user = (t) => t.bigInteger('user_id').unsigned().references('users.id').onDelete('SET NULL');
  const rupiah = (t, name) => t.decimal(name, 15, 2).notNullable().defaultTo(0);

  await knex.schema.createTable('accounts', (t) => {
    t.bigIncrements('id');
    t.string('code', 20).notNullable().unique();
    t.string('name', 150).notNullable();
    t.string('category', 60).notNullable();
    t.string('cash_activity', 20).notNullable(); // Operasi | Investasi | Pendanaan
    t.boolean('is_custom').notNullable().defaultTo(false);
  });

  await knex.schema.createTable('settings', (t) => {
    t.string('key', 60).primary();
    t.text('value');
  });

  // Piutang & hutang di luar pesanan. contra_code NULL = pokoknya berasal dari pembelian/penjualan barang secara kredit.
  await knex.schema.createTable('debts', (t) => {
    t.bigIncrements('id');
    t.string('kind', 10).notNullable(); // piutang | hutang
    t.string('number', 40).notNullable().unique();
    t.string('debt_date', 10).notNullable();
    t.string('account_code', 20).notNullable();
    t.string('party', 150).notNullable();
    t.string('description', 255);
    t.string('due_date', 10);
    rupiah(t, 'principal');
    t.decimal('interest_pct', 7, 3).notNullable().defaultTo(0);
    t.string('contra_code', 20);
    user(t);
    ts(t);
  });

  await knex.schema.createTable('journal_entries', (t) => {
    t.bigIncrements('id');
    t.string('entry_date', 10).notNullable().index();
    t.string('description', 255).notNullable();
    user(t);
    ts(t);
  });

  await knex.schema.createTable('journal_lines', (t) => {
    t.bigIncrements('id');
    t.bigInteger('entry_id').unsigned().notNullable().references('journal_entries.id').onDelete('CASCADE').index();
    t.string('account_code', 20).notNullable();
    rupiah(t, 'debit');
    rupiah(t, 'credit');
    t.bigInteger('order_id').unsigned().references('orders.id').onDelete('SET NULL');
    t.bigInteger('debt_id').unsigned().references('debts.id');
    t.string('asset_note', 40); // Pembelian Aset Tetap | Penjualan Aset Tetap
  });

  await knex.schema.createTable('stock_purchases', (t) => {
    t.bigIncrements('id');
    t.string('purchase_date', 10).notNullable();
    t.string('vendor', 150).notNullable();
    t.bigInteger('material_id').unsigned().notNullable().references('raw_materials.id');
    t.decimal('quantity', 15, 3).notNullable();
    rupiah(t, 'unit_price');
    rupiah(t, 'shipping');
    rupiah(t, 'return_amount');
    rupiah(t, 'discount');
    t.string('pay_code', 20); // akun kas/bank; NULL = kredit (lihat debt_id)
    t.bigInteger('debt_id').unsigned().references('debts.id');
    user(t);
    ts(t);
  });

  await knex.schema.createTable('goods_sales', (t) => {
    t.bigIncrements('id');
    t.string('sale_date', 10).notNullable();
    t.string('activity', 20).notNullable(); // Penjualan | Pemindahan | Penggunaan
    t.string('order_no', 60).notNullable().index();
    t.bigInteger('material_id').unsigned().notNullable().references('raw_materials.id');
    t.string('customer_name', 150);
    t.decimal('quantity', 15, 3).notNullable();
    rupiah(t, 'unit_cost');
    t.decimal('margin_pct', 6, 2).notNullable().defaultTo(0);
    rupiah(t, 'unit_price');
    t.string('note', 255);
    t.string('pay_code', 20);
    t.bigInteger('debt_id').unsigned().references('debts.id');
    user(t);
    ts(t);
  });

  await knex.schema.createTable('employees', (t) => {
    t.bigIncrements('id');
    t.string('name', 150).notNullable();
    t.string('nik', 40);
    t.string('position', 100).notNullable().defaultTo('Staff');
    t.boolean('is_active').notNullable().defaultTo(true);
    ts(t);
  });

  await knex.schema.createTable('payrolls', (t) => {
    t.bigIncrements('id');
    t.bigInteger('employee_id').unsigned().notNullable().references('employees.id');
    t.string('pay_date', 10).notNullable();
    for (const c of ['base', 'overtime', 'allowance', 'bonus', 'tax', 'absence', 'bpjs']) rupiah(t, c);
    t.string('pay_code', 20).notNullable();
    user(t);
    ts(t);
    t.unique(['employee_id', 'pay_date']);
  });

  await knex.schema.createTable('fixed_assets', (t) => {
    t.bigIncrements('id');
    t.string('code', 20).notNullable().unique();
    t.string('name', 150).notNullable();
    t.string('account_code', 20).notNullable(); // jenis aset
    t.string('purchase_date', 10).notNullable();
    rupiah(t, 'amount');
    t.decimal('life_years', 5, 2).notNullable();
    rupiah(t, 'residual');
    t.string('contra_code', 20).notNullable();
    user(t);
    ts(t);
  });

  // Data tambahan sheet PENDAPATAN per pesanan. PPN dianggap sudah termasuk dalam total pesanan.
  await knex.schema.createTable('order_finance', (t) => {
    t.bigInteger('order_id').unsigned().primary().references('orders.id').onDelete('CASCADE');
    t.decimal('ppn_pct', 5, 2).notNullable().defaultTo(0);
    t.decimal('pph_pct', 5, 2).notNullable().defaultTo(0);
    t.string('description', 500);
  });

  await knex.schema.alterTable('inventory_movements', (t) => {
    t.string('move_date', 10);
    t.boolean('is_damage').notNullable().defaultTo(false);
    t.bigInteger('purchase_id').unsigned();
    t.bigInteger('sale_id').unsigned();
  });
  await knex.schema.alterTable('customers', (t) => {
    t.string('city', 100);
    t.string('postal_code', 10);
    t.string('payment_pref', 50);
    t.string('bank_name', 60);
  });
  await knex.schema.alterTable('expense_categories', (t) => { t.string('account_code', 20); });
  await knex.schema.alterTable('expenses', (t) => { t.string('pay_code', 20); });
  await knex.schema.alterTable('incomes', (t) => { t.string('pay_code', 20); });

  // Data demo lama mencatat modal awal sebagai "pemasukan lain"; seharusnya modal, bukan pendapatan.
  await knex('incomes').where({ source: 'lainnya', description: 'Saldo kas awal (modal usaha)' }).update({ source: 'modal' });
}

export async function down(knex) {
  await knex('incomes').where({ source: 'modal' }).update({ source: 'lainnya' });
  // SQL langsung: dropColumn bawaan Knex membangun ulang tabel di SQLite dan gagal karena foreign key.
  const cols = {
    incomes: ['pay_code'], expenses: ['pay_code'], expense_categories: ['account_code'],
    customers: ['city', 'postal_code', 'payment_pref', 'bank_name'], inventory_movements: ['move_date', 'is_damage', 'purchase_id', 'sale_id'],
  };
  for (const [table, names] of Object.entries(cols)) for (const c of names) await knex.raw('ALTER TABLE ?? DROP COLUMN ??', [table, c]);
  for (const t of ['order_finance', 'fixed_assets', 'payrolls', 'employees', 'goods_sales', 'stock_purchases', 'journal_lines', 'journal_entries', 'debts', 'settings', 'accounts']) {
    await knex.schema.dropTableIfExists(t);
  }
}
