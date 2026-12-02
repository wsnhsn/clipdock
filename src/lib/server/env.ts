import 'server-only';
import { z } from 'zod';

const schema = z.object({
  APP_ORIGIN: z.url(),
  CLIP_STORAGE: z.enum(['supabase', 'pglite']).default('supabase'),
  // Production may keep clips on the server's own disk only when this is set deliberately.
  ALLOW_LOCAL_STORAGE: z.enum(['true', 'false']).optional(),
  SUPABASE_URL: z.url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20).optional(),
  CLIP_ENCRYPTION_KEYS: z.string(),
  CLIP_ACTIVE_KEY_ID: z.string().min(1),
  CODE_HASH_KEY: z.string(),
  RATE_LIMIT_HASH_KEY: z.string(),
  TRUSTED_IP_HEADER: z.string().optional(),
});
let cached: ReturnType<typeof load> | undefined;
function decodeKey(value: string, exact = false) {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) throw new Error('Invalid key encoding');
  const bytes = Buffer.from(value, 'base64');
  if (exact ? bytes.length !== 32 : bytes.length < 32) throw new Error('Invalid key length');
  return bytes;
}
function load() {
  const e = schema.parse(process.env);
  const origin = new URL(e.APP_ORIGIN);
  if (origin.origin !== e.APP_ORIGIN)
    throw new Error('APP_ORIGIN must be an origin without a path');
  if (
    e.CLIP_STORAGE === 'pglite' &&
    process.env.NODE_ENV === 'production' &&
    e.ALLOW_LOCAL_STORAGE !== 'true'
  )
    throw new Error('Local storage in production requires ALLOW_LOCAL_STORAGE=true');
  if (e.CLIP_STORAGE === 'supabase' && (!e.SUPABASE_URL || !e.SUPABASE_SERVICE_ROLE_KEY))
    throw new Error('Supabase configuration is required');
  if (
    process.env.NODE_ENV === 'production' &&
    (origin.protocol !== 'https:' || !e.TRUSTED_IP_HEADER)
  )
    throw new Error('Production requires HTTPS and a trusted IP contract');
  const raw: unknown = JSON.parse(e.CLIP_ENCRYPTION_KEYS);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid keyring');
  const keys = Object.fromEntries(
    Object.entries(raw).map(([id, val]) => [id, decodeKey(String(val), true)]),
  );
  if (!keys[e.CLIP_ACTIVE_KEY_ID]) throw new Error('Active key not available');
  const codeKey = decodeKey(e.CODE_HASH_KEY),
    rateKey = decodeKey(e.RATE_LIMIT_HASH_KEY);
  if (
    codeKey.equals(rateKey) ||
    Object.values(keys).some((k) => k.equals(codeKey) || k.equals(rateKey))
  )
    throw new Error('Use independent encryption and HMAC keys');
  return { ...e, keys, codeKey, rateKey };
}
export function env() {
  try {
    return (cached ??= load());
  } catch {
    throw new Error(
      'ClipDock server configuration is incomplete or invalid. Review .env.example and README. Configuration values are intentionally not logged.',
    );
  }
}
