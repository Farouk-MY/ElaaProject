import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

// Ensure English/C locale so PostgreSQL initdb & pg_ctl emit English status lines on non-English Windows hosts
process.env.LC_ALL = 'C';
process.env.LANG = 'C';
process.env.LC_MESSAGES = 'C';

const port = Number(process.env.LOCAL_PG_PORT ?? 5432);
const dbName = process.env.POSTGRES_DB ?? 'lastcall_db';
const user = process.env.POSTGRES_USER ?? 'lastcall';
const password = process.env.POSTGRES_PASSWORD ?? 'lastcall_local_dev';
const dataDir = join(import.meta.dirname, '..', '.local-pgdata');

if (!existsSync(dataDir)) {
  mkdirSync(dataDir, { recursive: true });
}

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user,
  password,
  port,
  persistent: true,
  initdbFlags: ['--locale=C', '--lc-messages=C', '--encoding=UTF8'],
  onLog: (message) => {
    if (process.env.DEBUG_PG === 'true') {
      console.log(`[local-pg] ${message}`);
    }
  },
  onError: (message) => {
    console.error(`[local-pg] ${message}`);
  },
});

if (!existsSync(join(dataDir, 'PG_VERSION'))) {
  console.log(`[local-pg] Initializing PostgreSQL 17 cluster at ${dataDir}...`);
  await pg.initialise();
}

console.log(`[local-pg] Starting PostgreSQL 17 on 127.0.0.1:${port}...`);
await pg.start();

try {
  await pg.createDatabase(dbName);
  console.log(`[local-pg] Created database "${dbName}".`);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  if (!message.includes('already exists')) {
    throw error;
  }
}

console.log(
  `[local-pg] Ready! DATABASE_URL=postgresql://${user}:${password}@127.0.0.1:${port}/${dbName}?schema=public`,
);

let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  console.log('[local-pg] Stopping PostgreSQL 17...');
  await pg.stop();
  process.exit(0);
}

process.on('SIGINT', () => {
  void shutdown();
});
process.on('SIGTERM', () => {
  void shutdown();
});

// Keep alive until signalled
await new Promise(() => {});
