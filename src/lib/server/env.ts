import 'server-only';
import { z } from 'zod';

const schema = z.object({
  APP_ORIGIN: z.url(),
  CLIP_STORAGE: z.enum(['supabase', 'pglite']).default('supabase'),
  // Production may keep clips on the server's own disk only when this is set deliberately.
  ALLOW_LOCAL_STORAGE: z.enum(['true', 'false']).optional(),
  SUPABASE_URL: z.url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20).optional(),
  CLIP_ENCRYPTION_KEYS: z.string().min(1),
  CLIP_ACTIVE_KEY_ID: z.string().min(1),
  CODE_HASH_KEY: z.string().min(1),
  RATE_LIMIT_HASH_KEY: z.string().min(1),
  TRUSTED_IP_HEADER: z.string().optional(),
});

/** A configuration problem whose message names the variable but never contains its value. */
class ConfigError extends Error {}

let cached: ReturnType<typeof load> | undefined;

/**
 * Hosting panels sometimes keep surrounding quotes or add stray spaces when they pass values to
 * Docker. Remove one pair of matching outer quotes and outer whitespace before validation.
 */
function clean(value: string | undefined) {
  if (value === undefined) return undefined;
  let v = value.trim();
  if (v.length >= 2 && (v[0] === '"' || v[0] === "'") && v.at(-1) === v[0])
    v = v.slice(1, -1).trim();
  return v === '' ? undefined : v;
}

function decodeKey(name: string, value: string, exact = false) {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value))
    throw new ConfigError(`${name} must be a base64 key (letters, digits, + / and =)`);
  const bytes = Buffer.from(value, 'base64');
  if (exact ? bytes.length !== 32 : bytes.length < 32)
    throw new ConfigError(`${name} must decode to ${exact ? 'exactly' : 'at least'} 32 bytes`);
  return bytes;
}

/**
 * CLIP_ENCRYPTION_KEYS is a JSON keyring such as {"v1":"<base64>"}. A single base64 key is also
 * accepted and used under CLIP_ACTIVE_KEY_ID, which avoids quoting problems in hosting panels.
 */
function readKeyring(value: string, activeId: string): Record<string, unknown> {
  if (!value.startsWith('{')) return { [activeId]: value };
  let raw: unknown;
  try {
    raw = JSON.parse(value.replace(/\\"/g, '"'));
  } catch {
    throw new ConfigError(
      'CLIP_ENCRYPTION_KEYS is not valid JSON (expected {"v1":"<base64 key>"})',
    );
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new ConfigError(
      'CLIP_ENCRYPTION_KEYS must be a JSON object such as {"v1":"<base64 key>"}',
    );
  return raw as Record<string, unknown>;
}

function load() {
  const input = Object.fromEntries(
    Object.keys(schema.shape).map((name) => [name, clean(process.env[name])]),
  );
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))];
    throw new ConfigError(`missing or invalid: ${names.join(', ')}`);
  }
  const e = parsed.data;
  // Accept a single trailing slash on the origin, which is easy to paste by accident.
  const appOrigin = e.APP_ORIGIN.replace(/\/$/, '');
  const origin = new URL(appOrigin);
  if (origin.origin !== appOrigin)
    throw new ConfigError('APP_ORIGIN must be only the scheme and domain, without a path');
  if (
    e.CLIP_STORAGE === 'pglite' &&
    process.env.NODE_ENV === 'production' &&
    e.ALLOW_LOCAL_STORAGE !== 'true'
  )
    throw new ConfigError('CLIP_STORAGE=pglite in production requires ALLOW_LOCAL_STORAGE=true');
  if (e.CLIP_STORAGE === 'supabase' && (!e.SUPABASE_URL || !e.SUPABASE_SERVICE_ROLE_KEY))
    throw new ConfigError(
      'CLIP_STORAGE=supabase requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY',
    );
  if (process.env.NODE_ENV === 'production' && origin.protocol !== 'https:')
    throw new ConfigError('APP_ORIGIN must start with https:// in production');
  if (process.env.NODE_ENV === 'production' && !e.TRUSTED_IP_HEADER)
    throw new ConfigError('TRUSTED_IP_HEADER is required in production');
  const raw = readKeyring(e.CLIP_ENCRYPTION_KEYS, e.CLIP_ACTIVE_KEY_ID);
  const keys = Object.fromEntries(
    Object.entries(raw).map(([id, val]) => [
      id,
      decodeKey(`CLIP_ENCRYPTION_KEYS (${id})`, clean(String(val)) ?? '', true),
    ]),
  );
  if (!keys[e.CLIP_ACTIVE_KEY_ID])
    throw new ConfigError('CLIP_ACTIVE_KEY_ID does not match a key name in CLIP_ENCRYPTION_KEYS');
  const codeKey = decodeKey('CODE_HASH_KEY', e.CODE_HASH_KEY),
    rateKey = decodeKey('RATE_LIMIT_HASH_KEY', e.RATE_LIMIT_HASH_KEY);
  if (codeKey.equals(rateKey))
    throw new ConfigError('CODE_HASH_KEY and RATE_LIMIT_HASH_KEY must be different');
  if (Object.values(keys).some((k) => k.equals(codeKey) || k.equals(rateKey)))
    throw new ConfigError(
      'CLIP_ENCRYPTION_KEYS must differ from CODE_HASH_KEY and RATE_LIMIT_HASH_KEY',
    );
  return { ...e, APP_ORIGIN: appOrigin, keys, codeKey, rateKey };
}

export function env() {
  try {
    return (cached ??= load());
  } catch (error) {
    const reason = error instanceof ConfigError ? error.message : 'unexpected validation error';
    throw new Error(
      `ClipDock server configuration is incomplete or invalid: ${reason}. Configuration values are intentionally not logged.`,
    );
  }
}
