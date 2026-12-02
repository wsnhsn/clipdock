import { randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
Object.assign(process.env, {
  NODE_ENV: 'test',
  APP_ORIGIN: 'http://localhost:3000',
  CLIP_STORAGE: 'pglite',
  CLIP_LOCAL_DATA_DIR: mkdtempSync(join(tmpdir(), 'clipdock-test-')),
  CLIP_ENCRYPTION_KEYS: JSON.stringify({ v1: randomBytes(32).toString('base64') }),
  CLIP_ACTIVE_KEY_ID: 'v1',
  CODE_HASH_KEY: randomBytes(32).toString('base64'),
  RATE_LIMIT_HASH_KEY: randomBytes(32).toString('base64'),
});
delete process.env.TRUSTED_IP_HEADER;
