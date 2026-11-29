// AUDIT TRAIL (tamper-evident)
// Setiap entri menyimpan hash = HMAC-SHA256(kunci_audit, prev_hash + isi entri).
// Mengubah/menghapus satu baris akan memutus rantai -> terdeteksi oleh verifyAuditChain().
// Kunci audit terpisah dari kunci lain, sehingga penyerang yang punya akses DB saja tidak bisa memalsukan hash.
import { createHmac } from 'node:crypto';
import { db, now } from '../db/knex.js';
import { config } from '../config.js';

const GENESIS = '0'.repeat(64);
const FIELDS = ['user_id', 'actor', 'action', 'description', 'entity', 'entity_id', 'outcome', 'ip', 'user_agent', 'created_at'];

function computeHash(prev, row) {
  const payload = JSON.stringify(FIELDS.map((f) => (row[f] === undefined || row[f] === null ? null : String(row[f]))));
  return createHmac('sha256', config.crypto.auditKey).update(prev).update('|').update(payload).digest('hex');
}

// Antrian tunggal agar rantai hash tidak bercabang saat ada permintaan bersamaan.
let queue = Promise.resolve();

export function audit(req, action, { description = '', entity = null, entityId = null, outcome = 'success', user = null } = {}) {
  const u = user || req?.user || null;
  const row = {
    user_id: u?.id ?? null,
    actor: u ? `${u.name} (${u.role})` : 'anonim',
    action,
    description: String(description).slice(0, 2000),
    entity,
    entity_id: entityId === null || entityId === undefined ? null : String(entityId),
    outcome,
    ip: req?.ip || null,
    user_agent: req?.get?.('user-agent')?.slice(0, 255) || null,
    created_at: now(),
  };
  const job = queue.then(async () => {
    const last = await db('audit_logs').orderBy('id', 'desc').first('hash');
    const prev = last?.hash || GENESIS;
    await db('audit_logs').insert({ ...row, prev_hash: prev, hash: computeHash(prev, row) });
  });
  queue = job.catch((e) => console.error('[audit] gagal menulis log', e.message));
  return queue;
}

export async function verifyAuditChain() {
  const rows = await db('audit_logs').orderBy('id', 'asc');
  let prev = GENESIS;
  for (const r of rows) {
    if (r.prev_hash !== prev || computeHash(prev, r) !== r.hash) {
      return { valid: false, total: rows.length, brokenAt: r.id };
    }
    prev = r.hash;
  }
  return { valid: true, total: rows.length, brokenAt: null };
}

export const flushAudit = () => queue;
