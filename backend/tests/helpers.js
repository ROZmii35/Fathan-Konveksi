// Lingkungan uji terisolasi: DB SQLite di memori, folder upload sementara, kunci acak per proses.
import { randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const key = () => randomBytes(32).toString('base64');
Object.assign(process.env, {
  NODE_ENV: 'test',
  SQLITE_FILE: ':memory:',
  DATABASE_URL: '',
  STORAGE_DIR: mkdtempSync(join(tmpdir(), 'fmk-test-')),
  JWT_SECRET: key(),
  FMK_DATA_KEY_V1: key(),
  FMK_DATA_KEY_ACTIVE: 'v1',
  FMK_INDEX_KEY: key(),
  FMK_AUDIT_KEY: key(),
  FMK_COOKIE_KEY: key(),
  OIDC_PROVIDERS: '',
});

const { default: request } = await import('supertest');
const { createApp } = await import('../src/app.js');
const { db, migrate } = await import('../src/db/knex.js');
const { seedBase } = await import('../src/db/seed-base.js');
const { seedDemo, DEMO_PASSWORD } = await import('../scripts/seed.js');
const { flushAudit } = await import('../src/security/audit.js');

let ready;
export async function setup() {
  ready ??= (async () => {
    await migrate();
    await seedBase(db);
    const ids = await seedDemo();
    return { app: createApp(), ids };
  })();
  return ready;
}

export async function login(app, identifier, password = DEMO_PASSWORD) {
  const agent = request.agent(app);
  const r = await agent.post('/api/auth/login').send({ identifier, password });
  if (r.status !== 200) throw new Error(`login ${identifier} gagal: ${r.status} ${JSON.stringify(r.body)}`);
  const token = r.body.access_token;
  const as = (method, path) => agent[method](path).set('Authorization', `Bearer ${token}`).set('X-Requested-With', 'fmk-web');
  return { agent, token, user: r.body.user, get: (p) => as('get', p), post: (p) => as('post', p), put: (p) => as('put', p), patch: (p) => as('patch', p), del: (p) => as('delete', p) };
}

export { request, db, flushAudit, DEMO_PASSWORD };

// File PNG 1x1 yang valid (untuk uji unggah bukti transfer).
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
