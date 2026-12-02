import 'server-only';
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { customAlphabet } from 'nanoid';
import type { Kind, Language } from '@/lib/contracts';
import { env } from './env';

export const generateCode = customAlphabet('23456789ABCDEFGHJKLMNPQRSTUVWXYZ', 12);
export const generateDeleteToken = () => randomBytes(32).toString('base64url');
export const hashDeleteToken = (token: string) =>
  createHash('sha256')
    .update('clipdock:delete:' + token)
    .digest('hex');
export const hashCode = (code: string) =>
  createHmac('sha256', env().codeKey).update(code).digest('hex');
export type Envelope = {
  code_hash: string;
  kind: Kind;
  language: Language | null;
  one_time: boolean;
  content_bytes: number;
  key_id: string;
  crypto_version: number;
  ciphertext: string;
  nonce: string;
  auth_tag: string;
  expires_at?: string;
};
function aad(
  e: Pick<Envelope, 'code_hash' | 'kind' | 'language' | 'one_time' | 'content_bytes' | 'key_id'>,
) {
  return Buffer.from(
    JSON.stringify([1, e.code_hash, e.kind, e.language, e.one_time, e.content_bytes, e.key_id]),
  );
}
export function encrypt(
  content: string,
  metadata: Pick<Envelope, 'code_hash' | 'kind' | 'language' | 'one_time'>,
): Envelope {
  const e = {
    ...metadata,
    content_bytes: Buffer.byteLength(content, 'utf8'),
    key_id: env().CLIP_ACTIVE_KEY_ID,
    crypto_version: 1,
  };
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', env().keys[e.key_id], iv);
  cipher.setAAD(aad(e));
  return {
    ...e,
    nonce: iv.toString('base64'),
    ciphertext: Buffer.concat([cipher.update(content, 'utf8'), cipher.final()]).toString('base64'),
    auth_tag: cipher.getAuthTag().toString('base64'),
  };
}
export function decrypt(e: Envelope) {
  if (e.crypto_version !== 1 || !env().keys[e.key_id])
    throw new Error('Unsupported encryption envelope');
  const decipher = createDecipheriv(
    'aes-256-gcm',
    env().keys[e.key_id],
    Buffer.from(e.nonce, 'base64'),
  );
  decipher.setAAD(aad(e));
  decipher.setAuthTag(Buffer.from(e.auth_tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(e.ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}
