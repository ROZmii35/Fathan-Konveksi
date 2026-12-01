// Koneksi database lewat Knex (query builder dengan parameter binding -> aman dari SQL injection).
// SQLite untuk pengembangan lokal, PostgreSQL (Supabase) untuk produksi.
import knexFactory from 'knex';
import pg from 'pg';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { config } from '../config.js';

// DECIMAL dari PostgreSQL dikembalikan sebagai angka, bukan string.
pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)));

function build() {
  if (config.databaseUrl) {
    return knexFactory({
      client: 'pg',
      connection: {
        connectionString: config.databaseUrl,
        ssl: config.databaseUrl.includes('localhost') ? false : { rejectUnauthorized: false },
      },
      pool: { min: 0, max: 10 },
    });
  }
  if (config.sqliteFile !== ':memory:') mkdirSync(dirname(config.sqliteFile), { recursive: true });
  return knexFactory({
    client: 'better-sqlite3',
    connection: { filename: config.sqliteFile },
    useNullAsDefault: true,
    pool: {
      afterCreate: (conn, done) => {
        conn.pragma('foreign_keys = ON');
        conn.pragma('journal_mode = WAL');
        done();
      },
    },
  });
}

export const db = build();

export const migrationConfig = {
  directory: new URL('./migrations', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'),
  loadExtensions: ['.js'],
};

export async function migrate() {
  await db.migrate.latest(migrationConfig);
}

export const now = () => new Date().toISOString();
export const today = () => localDate(new Date());
export function localDate(d) {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
}
export const bool = (v) => v === true || v === 1 || v === '1';
