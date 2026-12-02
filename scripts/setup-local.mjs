import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
if (existsSync('.env.local')) {
  console.log('.env.local already exists; left unchanged.');
  process.exit(0);
}
const key = () => randomBytes(32).toString('base64');
writeFileSync(
  '.env.local',
  [
    '# Local PostgreSQL only. Never use this environment in production.',
    'CLIP_STORAGE=pglite',
    'APP_ORIGIN=http://localhost:3000',
    `CLIP_ENCRYPTION_KEYS=${JSON.stringify({ v1: key() })}`,
    'CLIP_ACTIVE_KEY_ID=v1',
    `CODE_HASH_KEY=${key()}`,
    `RATE_LIMIT_HASH_KEY=${key()}`,
    '',
  ].join('\n'),
  { mode: 0o600 },
);
console.log('Created ignored .env.local with independent random keys. No secrets printed.');
