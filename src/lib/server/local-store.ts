import 'server-only';
import { PGlite } from '@electric-sql/pglite';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { ApiError } from './errors';

const globalDb = globalThis as typeof globalThis & { clipdockDb?: Promise<PGlite> };
let migrationReady: Promise<void> | undefined;
async function migrate(db: PGlite) {
  await db.exec(`create table if not exists public.clipdock_local_migrations (name text primary key);
    revoke all on public.clipdock_local_migrations from public,anon,authenticated;`);
  const directory = resolve('supabase/migrations');
  for (const name of (await readdir(directory)).filter((name) => name.endsWith('.sql')).sort()) {
    const applied = await db.query(
      'select name from public.clipdock_local_migrations where name=$1',
      [name],
    );
    if (applied.rows.length) continue;
    const existing = await db.query<{ exists: boolean }>(
      "select to_regclass('public.clips') is not null as exists",
    );
    // Adopt the original pre-ledger database without resetting existing clips.
    if (name !== '202611210001_clipdock.sql' || !existing.rows[0].exists)
      await db.exec(await readFile(resolve(directory, name), 'utf8'));
    await db.query(
      'insert into public.clipdock_local_migrations(name) values($1) on conflict do nothing',
      [name],
    );
  }
}
export async function localDb() {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_LOCAL_STORAGE !== 'true')
    throw new Error('Local PostgreSQL in production requires ALLOW_LOCAL_STORAGE=true');
  const db = await (globalDb.clipdockDb ??= (async () => {
    const dataDir = resolve(
      /* turbopackIgnore: true */ process.env.CLIP_LOCAL_DATA_DIR || '.data/postgres',
    );
    await mkdir(dirname(dataDir), { recursive: true });
    const db = new PGlite(dataDir);
    await db.exec(
      `DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF; IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF; IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role BYPASSRLS; END IF; END $$;`,
    );
    // Development cleanup uses the exact same bounded database function as Cron.
    const timer = setInterval(() => {
      void db.query('select public.cleanup_expired_clips()').catch(() => {});
    }, 300_000);
    timer.unref();
    return db;
  })().catch((error) => {
    globalDb.clipdockDb = undefined;
    throw error;
  }));
  await (migrationReady ??= migrate(db).catch((error) => {
    migrationReady = undefined;
    throw error;
  }));
  return db;
}
export async function localRpc<T>(name: string, p: Record<string, unknown>): Promise<T> {
  const db = await localDb();
  const operations: Record<string, { sql: string; args: unknown[] }> = {
    consume_rate_limit: {
      sql: 'select public.consume_rate_limit($1,$2) as value',
      args: [p.p_action, p.p_subject_hash],
    },
    create_clip: {
      sql: 'select public.create_clip($1::jsonb,$2::integer) as value',
      args: [JSON.stringify(p.p_row), p.p_ttl],
    },
    retrieve_clip: { sql: 'select public.retrieve_clip($1) as value', args: [p.p_code_hash] },
    delete_clip: { sql: 'select public.delete_clip($1) as value', args: [p.p_delete_token_hash] },
  };
  const op = operations[name];
  if (!op) throw new Error('Unknown operation');
  try {
    const result = await db.query<{ value: T }>(op.sql, op.args);
    return result.rows[0].value;
  } catch (e) {
    if ((e as { code?: string }).code === '23505')
      throw new ApiError(
        409,
        'CODE_UNAVAILABLE',
        'This custom code is already in use. Choose another.',
        'customCode',
      );
    throw e;
  }
}
