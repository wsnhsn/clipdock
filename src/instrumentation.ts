export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NEXT_PHASE === 'phase-production-build')
    return;
  const { env } = await import('./lib/server/env');
  env(); // Fail closed before accepting traffic; never print configuration values.
  if (process.env.CLIP_STORAGE === 'pglite') {
    const { localDb } = await import('./lib/server/local-store');
    await localDb();
  }
}
