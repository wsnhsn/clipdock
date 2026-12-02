import { z } from 'zod';

export const MAX_CONTENT_BYTES = 65_536;
export const MAX_BODY_BYTES = 98_304;
export const KINDS = ['text', 'url', 'code'] as const;
export const LANGUAGES = {
  plaintext: 'Plain text',
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  json: 'JSON',
  html: 'HTML',
  css: 'CSS',
  python: 'Python',
  sql: 'SQL',
  bash: 'Bash',
} as const;
export type Kind = (typeof KINDS)[number];
export type Language = keyof typeof LANGUAGES;
export const normalizeCode = (value: string) => value.trim().toUpperCase();
export const codeSchema = z
  .string()
  .transform(normalizeCode)
  .pipe(
    z
      .string()
      .regex(
        /^[A-Z0-9][A-Z0-9-]{7,31}$/,
        'Use 8–32 letters, numbers, or dashes (-). Start with a letter or number.',
      ),
  );
const languageSchema = z.enum(Object.keys(LANGUAGES) as [Language, ...Language[]]);
export const MAX_CLIPS = 5;
const MULTI_PREFIX = '\u0000clipdock:items:v1\u0000';
const itemSchema = z
  .object({
    content: z
      .string()
      .min(1, 'Add some content before sending.')
      .refine((v) => v.trim().length > 0, 'Add some content before sending.'),
    kind: z.enum(KINDS).default('text'),
    language: languageSchema.nullable().default(null),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.kind === 'code' && !data.language)
      ctx.addIssue({
        code: 'custom',
        path: ['language'],
        message: 'Choose the language your code is written in.',
      });
    if (data.kind !== 'code' && data.language !== null)
      ctx.addIssue({
        code: 'custom',
        path: ['language'],
        message: 'Choose Code before selecting a programming language.',
      });
    if (data.kind === 'url' && !isSafeUrl(data.content))
      ctx.addIssue({
        code: 'custom',
        path: ['content'],
        message: 'Paste a complete link starting with http:// or https://, without spaces.',
      });
  });
// A single clipboard may still be sent in the flat shape { content, kind, language }.
function flatToItems(raw: unknown) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const { content, kind, language, ...rest } = raw as Record<string, unknown>;
  if (content === undefined && kind === undefined && language === undefined) return raw;
  if ('items' in rest) return raw;
  const item: Record<string, unknown> = {};
  if (content !== undefined) item.content = content;
  if (kind !== undefined) item.kind = kind;
  if (language !== undefined) item.language = language;
  return { ...rest, items: [item] };
}
export const createSchema = z.preprocess(
  flatToItems,
  z
    .object({
      items: z
        .array(itemSchema, 'Add some content before sending.')
        .min(1, 'Add some content before sending.')
        .max(MAX_CLIPS, `You can send up to ${MAX_CLIPS} clipboards with one code.`),
      customCode: codeSchema.nullable().default(null),
      ttlSeconds: z.union([z.literal(600), z.literal(1800), z.literal(3600)]).default(600),
      oneTime: z.boolean().default(false),
    })
    .strict(),
);
export type ClipItem = { content: string; kind: Kind; language: Language | null };
/** Plain text for one clipboard; a tagged JSON list when several are sent under one code. */
export function encodeItems(items: ClipItem[]) {
  if (items.length === 1 && !items[0].content.startsWith(MULTI_PREFIX)) return items[0].content;
  return MULTI_PREFIX + JSON.stringify(items);
}
export function decodeItems(plain: string, kind: Kind, language: Language | null): ClipItem[] {
  if (plain.startsWith(MULTI_PREFIX)) {
    const items = JSON.parse(plain.slice(MULTI_PREFIX.length)) as ClipItem[];
    if (Array.isArray(items) && items.length) return items;
  }
  return [{ content: plain, kind, language }];
}
export const payloadBytes = (items: ClipItem[]) =>
  new TextEncoder().encode(encodeItems(items)).length;
export const retrieveSchema = z.object({ code: codeSchema }).strict();
export const deleteSchema = z
  .object({ deleteToken: z.string().regex(/^[A-Za-z0-9_-]{43}$/) })
  .strict();
export function isSafeUrl(value: string) {
  if (!/^https?:\/\/[^/?#\\]/i.test(value) || /\s/.test(value)) return false;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !!url.hostname;
  } catch {
    return false;
  }
}
export type Receipt = {
  code: string;
  expiresAt: string;
  oneTime: boolean;
  kind: Kind;
  count?: number;
  deleteToken: string;
};
export type ClipResult = {
  content: string;
  kind: Kind;
  language: Language | null;
  items: ClipItem[];
  expiresAt: string;
  oneTime: boolean;
};
export type ApiFailure = { code: string; message: string; field?: string; retryAfter?: number };
