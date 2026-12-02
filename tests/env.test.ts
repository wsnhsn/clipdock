import { afterEach, beforeEach, expect, it, vi } from 'vitest';
beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllEnvs());
it('forbids embedded storage in production', async () => {
  vi.stubEnv('NODE_ENV', 'production');
  const { env } = await import('@/lib/server/env');
  expect(() => env()).toThrow('configuration');
});
it('allows server-disk storage in production only when explicitly enabled', async () => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('APP_ORIGIN', 'https://clipdock.example');
  vi.stubEnv('TRUSTED_IP_HEADER', 'x-real-ip');
  vi.stubEnv('ALLOW_LOCAL_STORAGE', 'true');
  const { env } = await import('@/lib/server/env');
  expect(env().CLIP_STORAGE).toBe('pglite');
});
it('requires a trusted IP contract and HTTPS for production', async () => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('CLIP_STORAGE', 'supabase');
  vi.stubEnv('APP_ORIGIN', 'https://clipdock.example');
  vi.stubEnv('SUPABASE_URL', 'https://project.supabase.co');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-placeholder');
  vi.stubEnv('TRUSTED_IP_HEADER', undefined);
  const { env } = await import('@/lib/server/env');
  expect(() => env()).toThrow('configuration');
});
it('rejects missing active keys and key reuse', async () => {
  vi.stubEnv('CLIP_ACTIVE_KEY_ID', 'missing');
  let configModule = await import('@/lib/server/env');
  expect(() => configModule.env()).toThrow();
  vi.resetModules();
  vi.stubEnv('CLIP_ACTIVE_KEY_ID', 'v1');
  vi.stubEnv('RATE_LIMIT_HASH_KEY', process.env.CODE_HASH_KEY!);
  configModule = await import('@/lib/server/env');
  expect(() => configModule.env()).toThrow();
});
it('never includes invalid key material in configuration errors', async () => {
  vi.stubEnv('CLIP_ENCRYPTION_KEYS', 'private-key-secret-marker');
  const { env } = await import('@/lib/server/env');
  try {
    env();
    throw new Error('Expected validation failure');
  } catch (e) {
    expect((e as Error).message).toContain('configuration');
    expect((e as Error).message).not.toContain('private-key-secret-marker');
  }
});
