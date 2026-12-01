import { createApp } from './app.js';
import { config } from './config.js';
import { migrate, db } from './db/knex.js';
import { seedBase } from './db/seed-base.js';

await migrate();
await seedBase(db);
const app = createApp();
app.listen(config.port, () => {
  console.log(`FMK API berjalan di http://localhost:${config.port} (${config.databaseUrl ? 'PostgreSQL' : 'SQLite'})`);
});
