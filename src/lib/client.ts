import type { ApiFailure } from './contracts';
export class RequestError extends Error {
  constructor(public failure: ApiFailure) {
    super(failure.message);
  }
}
export async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    throw new RequestError({
      code: 'NETWORK_UNCERTAIN',
      message:
        'The connection was lost. Your last action may still have gone through. ClipDock will not try it again on its own.',
    });
  }
  let result;
  try {
    result = await res.json();
  } catch {
    throw new RequestError({
      code: 'NETWORK_UNCERTAIN',
      message:
        'We could not confirm what happened. Your last action may still have gone through. ClipDock will not try it again on its own.',
    });
  }
  if (!res.ok)
    throw new RequestError({
      ...result.error,
      retryAfter: Number(res.headers.get('retry-after')) || undefined,
    });
  return result.data;
}
export async function copyText(value: string) {
  if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
  await clipboardDeadline(navigator.clipboard.writeText(value));
}
export async function clipboardDeadline<T>(operation: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Clipboard permission timed out')), 5000);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
export const dateLabel = (value: string) =>
  new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  );
