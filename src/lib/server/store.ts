import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { env } from './env';
import { ApiError } from './errors';
export async function rpc<T>(
  name: 'consume_rate_limit' | 'create_clip' | 'retrieve_clip' | 'delete_clip',
  params: Record<string, unknown>,
): Promise<T> {
  if (env().CLIP_STORAGE === 'pglite') {
    const { localRpc } = await import('./local-store');
    return localRpc<T>(name, params);
  }
  const e = env();
  const supabase = createClient(e.SUPABASE_URL!, e.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(4000) }),
    },
  });
  const { data, error } = await supabase.rpc(name, params);
  if (error?.code === '23505')
    throw new ApiError(
      409,
      'CODE_UNAVAILABLE',
      'This custom code is already in use. Choose another.',
      'customCode',
    );
  if (error) throw new Error('Database operation failed');
  return data as T;
}
