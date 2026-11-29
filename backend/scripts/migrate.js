import { migrate, db } from '../src/db/knex.js';
import { seedBase } from '../src/db/seed-base.js';

await migrate();
await seedBase(db);
console.log('Migrasi selesai.');
await db.destroy();
