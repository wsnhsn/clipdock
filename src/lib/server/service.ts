import 'server-only';
import {
  createSchema,
  retrieveSchema,
  deleteSchema,
  MAX_CONTENT_BYTES,
  encodeItems,
  decodeItems,
  payloadBytes,
  type Receipt,
  type ClipResult,
} from '@/lib/contracts';
import { ApiError, unavailable } from './errors';
import {
  encrypt,
  decrypt,
  generateCode,
  hashCode,
  generateDeleteToken,
  hashDeleteToken,
  type Envelope,
} from './crypto';
import { rpc } from './store';

export async function createClip(input: unknown): Promise<Receipt> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new ApiError(400, 'VALIDATION_ERROR', issue.message, issue.path.join('.') || 'items');
  }
  const v = parsed.data;
  const first = v.items[0];
  if (payloadBytes(v.items) > MAX_CONTENT_BYTES)
    throw new ApiError(
      413,
      'PAYLOAD_TOO_LARGE',
      v.items.length > 1
        ? 'These clipboards are too long together. Please shorten them before sending.'
        : 'This text is too long. Please shorten it before sending.',
      v.items.length > 1 ? 'items' : 'items.0.content',
    );
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = v.customCode || generateCode();
    const deleteToken = generateDeleteToken();
    const encrypted = encrypt(encodeItems(v.items), {
      code_hash: hashCode(code),
      kind: first.kind,
      language: first.language,
      one_time: v.oneTime,
    });
    try {
      const receipt = await rpc<{ expires_at: string }>('create_clip', {
        p_row: { ...encrypted, delete_token_hash: hashDeleteToken(deleteToken) },
        p_ttl: v.ttlSeconds,
      });
      return {
        code,
        expiresAt: receipt.expires_at,
        oneTime: v.oneTime,
        kind: first.kind,
        count: v.items.length,
        deleteToken,
      };
    } catch (e) {
      if (!(e instanceof ApiError) || e.status !== 409 || v.customCode) throw e;
    }
  }
  throw new Error('Code allocation failed');
}
export async function deleteClip(input: unknown): Promise<{ deleted: true }> {
  const parsed = deleteSchema.safeParse(input);
  if (!parsed.success)
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Please use the page where you sent this clipboard to delete it.',
    );
  const deleted = await rpc<boolean>('delete_clip', {
    p_delete_token_hash: hashDeleteToken(parsed.data.deleteToken),
  });
  if (!deleted)
    throw new ApiError(
      404,
      'CLIP_UNAVAILABLE',
      'Clipboard unavailable. Its time may have run out, or it may have been received once or deleted.',
    );
  return { deleted: true };
}
export async function retrieveClip(input: unknown): Promise<ClipResult> {
  const parsed = retrieveSchema.safeParse(input);
  if (!parsed.success)
    throw new ApiError(400, 'VALIDATION_ERROR', parsed.error.issues[0].message, 'code');
  const row = await rpc<Envelope | null>('retrieve_clip', {
    p_code_hash: hashCode(parsed.data.code),
  });
  if (!row) throw unavailable();
  const items = decodeItems(decrypt(row), row.kind, row.language);
  return {
    content: items[0].content,
    kind: items[0].kind,
    language: items[0].language,
    items,
    oneTime: row.one_time,
    expiresAt: row.expires_at!,
  };
}
