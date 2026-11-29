// Skema mengikuti ERD tim (roles, users, customers, customer_interactions, product_categories, products,
// orders, order_details, production, raw_materials, material_usages, inventory_movements, payments,
// expense_categories, expenses, audit_logs) + tabel pendukung security (refresh_tokens) dan
// pemasukan (incomes) untuk modul pembukuan.
// Kolom bertanda *_enc berisi data terenkripsi AES-256-GCM, *_hash berisi blind index HMAC.

export async function up(knex) {
  const ts = (t, name = 'created_at') => t.string(name, 30).notNullable();

  await knex.schema.createTable('roles', (t) => {
    t.bigIncrements('id');
    t.string('name', 100).notNullable().unique();
    t.string('description', 255);
  });

  await knex.schema.createTable('customers', (t) => {
    t.bigIncrements('id');
    t.string('name', 150).notNullable(); // nama sekolah/instansi/komunitas atau nama orang
    t.string('contact_name', 150);
    t.text('phone_enc');
    t.string('phone_hash', 64).index();
    t.text('address_enc');
    t.string('customer_type', 100).defaultTo('perorangan');
    ts(t);
  });

  await knex.schema.createTable('users', (t) => {
    t.bigIncrements('id');
    t.bigInteger('role_id').unsigned().notNullable().references('roles.id');
    t.bigInteger('customer_id').unsigned().references('customers.id').onDelete('SET NULL');
    t.string('name', 150).notNullable();
    t.string('email', 150).notNullable().unique();
    t.boolean('email_verified').notNullable().defaultTo(false);
    t.string('password', 255); // hash scrypt; NULL untuk akun yang hanya login lewat OIDC
    t.text('phone_enc');
    t.string('phone_hash', 64).unique();
    t.text('duties').notNullable().defaultTo('[]'); // atribut ABAC untuk admin
    t.boolean('is_active').notNullable().defaultTo(true);
    t.integer('failed_logins').notNullable().defaultTo(0);
    t.string('locked_until', 30);
    t.string('last_login_at', 30);
    t.string('oidc_issuer', 255);
    t.string('oidc_sub', 255);
    t.integer('token_version').notNullable().defaultTo(0); // naik saat password diubah/akun dinonaktifkan
    ts(t);
    t.string('updated_at', 30);
    t.unique(['oidc_issuer', 'oidc_sub']);
  });

  await knex.schema.createTable('refresh_tokens', (t) => {
    t.bigIncrements('id');
    t.bigInteger('user_id').unsigned().notNullable().references('users.id').onDelete('CASCADE');
    t.string('token_hash', 64).notNullable().unique();
    t.string('family_id', 64).notNullable().index();
    t.boolean('remember').notNullable().defaultTo(false);
    t.string('expires_at', 30).notNullable();
    t.string('revoked_at', 30);
    t.string('replaced_by', 64);
    t.string('ip', 64);
    t.string('user_agent', 255);
    ts(t);
  });

  await knex.schema.createTable('customer_interactions', (t) => {
    t.bigIncrements('id');
    t.bigInteger('customer_id').unsigned().notNullable().references('customers.id').onDelete('CASCADE');
    t.bigInteger('user_id').unsigned().references('users.id').onDelete('SET NULL');
    t.text('description').notNullable();
    t.string('interaction_date', 30).notNullable();
  });

  await knex.schema.createTable('product_categories', (t) => {
    t.bigIncrements('id');
    t.string('name', 100).notNullable().unique();
  });

  await knex.schema.createTable('products', (t) => {
    t.bigIncrements('id');
    t.bigInteger('category_id').unsigned().references('product_categories.id').onDelete('SET NULL');
    t.string('name', 150).notNullable();
    t.string('description', 255);
    t.string('materials', 255); // bahan yang bisa dipilih, dipisah koma
    t.string('typical_use', 255);
    t.string('sizes', 255);
    t.decimal('selling_price', 15, 2).notNullable().defaultTo(0);
    t.boolean('is_active').notNullable().defaultTo(true);
    t.integer('sort_order').notNullable().defaultTo(0);
  });

  await knex.schema.createTable('orders', (t) => {
    t.bigIncrements('id');
    t.bigInteger('customer_id').unsigned().notNullable().references('customers.id');
    t.bigInteger('user_id').unsigned().references('users.id').onDelete('SET NULL'); // pencatat
    t.string('order_number', 100).notNullable().unique();
    t.string('order_date', 10).notNullable();
    t.string('status', 50).notNullable();
    t.decimal('total_amount', 15, 2).notNullable().defaultTo(0);
    t.string('due_date', 10);
    t.string('needed_date', 10);
    t.text('notes');
    t.text('customer_note');
    t.text('update_note');
    t.string('update_note_at', 30);
    t.string('update_note_by', 150);
    t.string('attachment_file', 100);
    t.string('attachment_type', 50);
    ts(t);
    t.string('updated_at', 30);
  });

  await knex.schema.createTable('order_details', (t) => {
    t.bigIncrements('id');
    t.bigInteger('order_id').unsigned().notNullable().references('orders.id').onDelete('CASCADE');
    t.bigInteger('product_id').unsigned().references('products.id').onDelete('SET NULL');
    t.string('material', 100);
    t.string('color', 50);
    t.string('size', 100);
    t.integer('quantity').notNullable();
    t.decimal('unit_price', 15, 2).notNullable().defaultTo(0);
    t.decimal('subtotal', 15, 2).notNullable().defaultTo(0);
  });

  await knex.schema.createTable('production', (t) => {
    t.bigIncrements('id');
    t.bigInteger('order_id').unsigned().notNullable().unique().references('orders.id').onDelete('CASCADE');
    t.string('status', 50).notNullable();
    t.string('start_date', 10);
    t.string('finish_date', 10);
    t.string('handover_date', 10);
  });

  await knex.schema.createTable('raw_materials', (t) => {
    t.bigIncrements('id');
    t.string('material_name', 150).notNullable();
    t.string('color', 50).notNullable().defaultTo('-');
    t.string('category', 50).notNullable().defaultTo('kain');
    t.decimal('stock', 15, 3).notNullable().defaultTo(0);
    t.decimal('min_stock', 15, 3).notNullable().defaultTo(0);
    t.string('unit', 50).notNullable();
    t.string('updated_at', 30);
    t.unique(['material_name', 'color']);
  });

  await knex.schema.createTable('material_usages', (t) => {
    t.bigIncrements('id');
    t.bigInteger('production_id').unsigned().notNullable().references('production.id').onDelete('CASCADE');
    t.bigInteger('material_id').unsigned().notNullable().references('raw_materials.id');
    t.decimal('quantity', 15, 3).notNullable();
    ts(t);
  });

  await knex.schema.createTable('inventory_movements', (t) => {
    t.bigIncrements('id');
    t.bigInteger('material_id').unsigned().notNullable().references('raw_materials.id');
    t.string('movement_type', 50).notNullable(); // masuk | keluar
    t.decimal('quantity', 15, 3).notNullable();
    t.bigInteger('order_id').unsigned().references('orders.id').onDelete('SET NULL');
    t.bigInteger('user_id').unsigned().references('users.id').onDelete('SET NULL');
    t.string('note', 255);
    ts(t);
  });

  await knex.schema.createTable('payments', (t) => {
    t.bigIncrements('id');
    t.bigInteger('order_id').unsigned().notNullable().references('orders.id').onDelete('CASCADE');
    t.decimal('amount', 15, 2).notNullable();
    t.string('payment_method', 50).notNullable(); // Transfer bank | Tunai | QRIS
    t.string('payment_type', 50).notNullable(); // Uang muka | Cicilan | Pelunasan
    t.string('payment_date', 10).notNullable();
    t.string('status', 30).notNullable().defaultTo('terverifikasi'); // menunggu | terverifikasi | ditolak
    t.string('proof_file', 100);
    t.string('proof_type', 50);
    t.bigInteger('recorded_by').unsigned().references('users.id').onDelete('SET NULL');
    t.bigInteger('verified_by').unsigned().references('users.id').onDelete('SET NULL');
    ts(t);
  });

  await knex.schema.createTable('expense_categories', (t) => {
    t.bigIncrements('id');
    t.string('name', 100).notNullable().unique();
  });

  await knex.schema.createTable('expenses', (t) => {
    t.bigIncrements('id');
    t.bigInteger('category_id').unsigned().notNullable().references('expense_categories.id');
    t.decimal('amount', 15, 2).notNullable();
    t.string('expense_date', 10).notNullable();
    t.text('description');
    t.bigInteger('order_id').unsigned().references('orders.id').onDelete('SET NULL');
    t.bigInteger('user_id').unsigned().references('users.id').onDelete('SET NULL');
    ts(t);
  });

  await knex.schema.createTable('incomes', (t) => {
    t.bigIncrements('id');
    t.string('source', 50).notNullable(); // pesanan | whatsapp | instagram | langsung | lainnya
    t.bigInteger('order_id').unsigned().unique().references('orders.id').onDelete('SET NULL');
    t.decimal('amount', 15, 2).notNullable();
    t.string('income_date', 10).notNullable();
    t.text('description');
    t.bigInteger('user_id').unsigned().references('users.id').onDelete('SET NULL');
    ts(t);
  });

  await knex.schema.createTable('audit_logs', (t) => {
    t.bigIncrements('id');
    t.bigInteger('user_id').unsigned(); // tanpa FK: log tetap utuh walau user dihapus
    t.string('actor', 150);
    t.string('action', 100).notNullable();
    t.text('description');
    t.string('entity', 50);
    t.string('entity_id', 50);
    t.string('outcome', 20).notNullable().defaultTo('success'); // success | denied | failure
    t.string('ip', 64);
    t.string('user_agent', 255);
    ts(t);
    t.string('prev_hash', 64).notNullable();
    t.string('hash', 64).notNullable();
  });
}

export async function down(knex) {
  for (const t of [
    'audit_logs', 'incomes', 'expenses', 'expense_categories', 'payments', 'inventory_movements',
    'material_usages', 'raw_materials', 'production', 'order_details', 'orders', 'products',
    'product_categories', 'customer_interactions', 'refresh_tokens', 'users', 'customers', 'roles',
  ]) await knex.schema.dropTableIfExists(t);
}
