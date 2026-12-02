import 'server-only';
import { createHmac } from 'node:crypto';
import ipaddr from 'ipaddr.js';
import { MAX_BODY_BYTES } from '@/lib/contracts';
import { env } from './env';
import { ApiError } from './errors';
import { rpc } from './store';

const responseHeaders = {
  'Cache-Control': 'no-store, private',
  'X-Robots-Tag': 'noindex, nofollow',
};
export function json(data: unknown, status = 200, extra: Record<string, string> = {}) {
  return Response.json(data, { status, headers: { ...responseHeaders, ...extra } });
}
export function methodNotAllowed() {
  return json(
    {
      error: {
        code: 'METHOD_NOT_ALLOWED',
        message: 'Please use the Send, Receive, or Delete button in ClipDock.',
      },
    },
    405,
    { Allow: 'POST' },
  );
}
export function fail(error: unknown) {
  if (error instanceof ApiError)
    return json(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.field ? { field: error.field } : {}),
          ...(error.retryAfter ? { retryAfter: error.retryAfter } : {}),
        },
      },
      error.status,
      error.retryAfter ? { 'Retry-After': String(error.retryAfter) } : {},
    );
  // Deliberately never log request bodies, codes, secrets, or database errors.
  if (process.env.NODE_ENV !== 'production')
    console.error('ClipDock request failed', {
      name: error instanceof Error ? error.name : 'Unknown',
      category: (error as { code?: string })?.code || 'configuration-or-dependency',
    });
  return json(
    {
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'The service is temporarily unavailable. Please try again later.',
      },
    },
    503,
  );
}
export async function guardedBody(request: Request, action: 'create' | 'retrieve' | 'delete') {
  if (request.headers.get('origin') !== env().APP_ORIGIN)
    throw new ApiError(403, 'ORIGIN_NOT_ALLOWED', 'Please open ClipDock again and try from there.');
  if (
    request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json'
  )
    throw new ApiError(
      415,
      'UNSUPPORTED_MEDIA_TYPE',
      'We could not read what you sent. Please reload the page and try again.',
    );
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES)
    throw new ApiError(
      413,
      'PAYLOAD_TOO_LARGE',
      'This text is too long. Please shorten it before sending.',
    );
  const reader = request.body?.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  if (reader) {
    try {
      while (true) {
        const next = await reader.read();
        if (next.done) break;
        size += next.value.length;
        if (size > MAX_BODY_BYTES) {
          await reader.cancel();
          throw new ApiError(
            413,
            'PAYLOAD_TOO_LARGE',
            'This text is too long. Please shorten it before sending.',
          );
        }
        chunks.push(next.value);
      }
    } finally {
      reader.releaseLock();
    }
  }
  const ip = subject(request);
  const hash = createHmac('sha256', env().rateKey).update(ip).digest('hex');
  const limit = await rpc<{ allowed: boolean; retry_after: number }>('consume_rate_limit', {
    p_action: action,
    p_subject_hash: hash,
  });
  if (!limit.allowed)
    throw new ApiError(
      429,
      'RATE_LIMITED',
      'Too many attempts. Please wait before trying again.',
      undefined,
      limit.retry_after,
    );
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  } catch {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'We could not read what you sent. Please reload the page and try again.',
    );
  }
}
export function subject(request: Request) {
  const header = env().TRUSTED_IP_HEADER;
  if (!header) {
    if (process.env.NODE_ENV !== 'production') return 'local-development';
    throw new Error('Missing trusted IP contract');
  }
  const raw = request.headers.get(header)?.trim();
  if (!raw || raw.includes(',') || !ipaddr.isValid(raw))
    throw new Error('Missing trusted client IP');
  const addr = ipaddr.process(raw);
  if (addr.kind() === 'ipv6') {
    const bytes = addr.toByteArray();
    bytes.fill(0, 8);
    return ipaddr.fromByteArray(bytes).toNormalizedString() + '/64';
  }
  return addr.toString();
}
