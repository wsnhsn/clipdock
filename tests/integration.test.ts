import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { rm } from 'node:fs/promises';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { createSchema, codeSchema, MAX_BODY_BYTES } from '@/lib/contracts';
import { encrypt, decrypt, hashCode, generateCode } from '@/lib/server/crypto';
import { createClip, retrieveClip, deleteClip } from '@/lib/server/service';
import { localDb } from '@/lib/server/local-store';
import { rpc } from '@/lib/server/store';
import { POST as send, GET } from '@/app/api/clips/route';
import { POST as receive } from '@/app/api/clips/retrieve/route';
import { POST as remove, GET as deleteGet } from '@/app/api/clips/delete/route';
import { generateDeleteToken, hashDeleteToken } from '@/lib/server/crypto';

const request = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('http://localhost:3000/api/clips', {
    method: 'POST',
    headers: { origin: 'http://localhost:3000', 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
beforeEach(async () => {
  const db = await localDb();
  await db.exec('truncate public.clips,public.rate_limit_buckets');
});
afterAll(async () => {
  const db = await localDb();
  await db.close();
  await rm(process.env.CLIP_LOCAL_DATA_DIR!, { recursive: true, force: true });
});
describe('PostgreSQL-backed lifecycle', () => {
  it('transfers original Unicode, whitespace and line endings; stores ciphertext only', async () => {
    const content = '  Hello 🌍\r\n\t<script>alert(1)</script>\n';
    const receipt = await createClip({ content, oneTime: true });
    expect(receipt.code).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/);
    const row = (
      await (
        await localDb()
      ).query<{ ciphertext: string; code_hash: string }>(
        'select ciphertext,code_hash from public.clips',
      )
    ).rows[0];
    expect(row.ciphertext).not.toContain('Hello');
    expect(row.code_hash).toBe(hashCode(receipt.code));
    expect(row.code_hash).not.toContain(receipt.code);
    expect((await retrieveClip({ code: receipt.code })).content).toBe(content);
    await expect(retrieveClip({ code: receipt.code })).rejects.toMatchObject({ status: 404 });
  });
  it('allows exactly one of two competing one-time retrievals', async () => {
    const { code } = await createClip({ content: 'One winner', oneTime: true });
    const results = await Promise.allSettled([retrieveClip({ code }), retrieveClip({ code })]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
  });
  it('defaults to reusable content when oneTime is omitted', async () => {
    const { code } = await createClip({ content: 'Default' });
    expect((await retrieveClip({ code })).oneTime).toBe(false);
    expect((await retrieveClip({ code })).content).toBe('Default');
  });
  it('preserves reusable content until expiry', async () => {
    const { code } = await createClip({ content: 'Again', oneTime: false });
    expect((await retrieveClip({ code })).content).toBe('Again');
    expect((await retrieveClip({ code })).content).toBe('Again');
  });
  it('serializes custom-code conflicts and never overwrites content', async () => {
    const values = await Promise.allSettled([
      createClip({ content: 'First', customCode: ' shared-code ' }),
      createClip({ content: 'Second', customCode: 'SHARED-CODE' }),
    ]);
    expect(values.filter((v) => v.status === 'fulfilled')).toHaveLength(1);
    expect(values.filter((v) => v.status === 'rejected')).toHaveLength(1);
    const result = await retrieveClip({ code: 'shared-code' });
    expect(['First', 'Second']).toContain(result.content);
  });
  it('denies expired content even before cleanup, and reuses expired codes', async () => {
    await createClip({ content: 'Old', customCode: 'EXPIRING' });
    const db = await localDb();
    await db.exec(
      "update public.clips set created_at=clock_timestamp()-interval '2 hours',expires_at=clock_timestamp()-interval '1 hour'",
    );
    await expect(retrieveClip({ code: 'EXPIRING' })).rejects.toMatchObject({ status: 404 });
    await createClip({ content: 'New', customCode: 'EXPIRING' });
    expect((await retrieveClip({ code: 'EXPIRING' })).content).toBe('New');
  });
  it('runs bounded cleanup for both expired clips and limiter buckets', async () => {
    await createClip({ content: 'Old' });
    const db = await localDb();
    await db.exec(
      "update public.clips set created_at=clock_timestamp()-interval '2 hours',expires_at=clock_timestamp()-interval '1 hour'",
    );
    await rpc('consume_rate_limit', { p_action: 'create', p_subject_hash: 'a'.repeat(64) });
    await db.exec(
      "update public.rate_limit_buckets set expires_at=clock_timestamp()-interval '1 minute';select public.cleanup_expired_clips()",
    );
    expect((await db.query('select * from public.clips')).rows).toHaveLength(0);
    expect((await db.query('select * from public.rate_limit_buckets')).rows).toHaveLength(0);
  });
  it('supports each allowed expiry using the database clock', async () => {
    for (const ttlSeconds of [600, 1800, 3600]) {
      const receipt = await createClip({ content: 'Time', ttlSeconds });
      expect(new Date(receipt.expiresAt).getTime() - Date.now()).toBeGreaterThan(
        ttlSeconds * 1000 - 5000,
      );
    }
    await expect(createClip({ content: 'Bad TTL', ttlSeconds: 10 })).rejects.toMatchObject({
      status: 400,
    });
  });
});
describe('sender deletion', () => {
  it('upgrades the original schema without losing existing clips', async () => {
    const db = new PGlite();
    try {
      await db.exec('create role anon; create role authenticated; create role service_role;');
      await db.exec(await readFile('supabase/migrations/202611210001_clipdock.sql', 'utf8'));
      const envelope = encrypt('Before migration', {
        code_hash: hashCode('OLD-CLIP'),
        kind: 'text',
        language: null,
        one_time: false,
      });
      await db.query('select public.create_clip($1::jsonb,3600)', [JSON.stringify(envelope)]);
      await db.exec(await readFile('supabase/migrations/202611210002_sender_controls.sql', 'utf8'));
      const row = (
        await db.query<{ value: typeof envelope }>('select public.retrieve_clip($1) as value', [
          envelope.code_hash,
        ])
      ).rows[0].value;
      expect(decrypt(row)).toBe('Before migration');
      expect(row).not.toHaveProperty('delete_token_hash');
      const token = generateDeleteToken();
      await db.query('select public.create_clip($1::jsonb,3600)', [
        JSON.stringify({
          ...encrypt('After migration', {
            code_hash: hashCode('NEW-CLIP'),
            kind: 'text',
            language: null,
            one_time: false,
          }),
          delete_token_hash: hashDeleteToken(token),
        }),
      ]);
      const deleted = await db.query<{ value: boolean }>('select public.delete_clip($1) as value', [
        hashDeleteToken(token),
      ]);
      expect(deleted.rows[0].value).toBe(true);
      expect((await db.query('select * from public.clips')).rows).toHaveLength(1);
    } finally {
      await db.close();
    }
  });
  it('requires the separate token, stores only its hash, and never returns it to recipients', async () => {
    const receipt = await createClip({ content: 'Sender controlled', oneTime: false });
    expect(receipt.deleteToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const db = await localDb();
    const stored = (
      await db.query<{ delete_token_hash: string }>('select delete_token_hash from public.clips')
    ).rows[0];
    expect(stored.delete_token_hash).toBe(hashDeleteToken(receipt.deleteToken));
    expect(JSON.stringify((await db.query('select * from public.clips')).rows)).not.toContain(
      receipt.deleteToken,
    );
    const result = await retrieveClip({ code: receipt.code });
    expect(result).not.toHaveProperty('deleteToken');
    const envelope = await rpc('retrieve_clip', { p_code_hash: hashCode(receipt.code) });
    expect(envelope).not.toHaveProperty('delete_token_hash');
    await expect(deleteClip({ code: receipt.code })).rejects.toMatchObject({ status: 400 });
    await expect(deleteClip({ deleteToken: generateDeleteToken() })).rejects.toMatchObject({
      status: 404,
    });
    expect((await retrieveClip({ code: receipt.code })).content).toBe('Sender controlled');
    expect(await deleteClip({ deleteToken: receipt.deleteToken })).toEqual({ deleted: true });
    await expect(retrieveClip({ code: receipt.code })).rejects.toMatchObject({ status: 404 });
    await expect(deleteClip({ deleteToken: receipt.deleteToken })).rejects.toMatchObject({
      status: 404,
    });
  });
  it('cannot use an old token to delete a new clipboard with the same custom code', async () => {
    const old = await createClip({ content: 'Old', customCode: 'REUSE-CODE' });
    await deleteClip({ deleteToken: old.deleteToken });
    const fresh = await createClip({ content: 'New', customCode: old.code, oneTime: true });
    expect(fresh.deleteToken).not.toBe(old.deleteToken);
    await expect(deleteClip({ deleteToken: old.deleteToken })).rejects.toMatchObject({
      status: 404,
    });
    expect((await retrieveClip({ code: fresh.code })).content).toBe('New');
    await expect(deleteClip({ deleteToken: fresh.deleteToken })).rejects.toMatchObject({
      status: 404,
    });
  });
  it('serializes deletion against one-time retrieval without two successful consumers', async () => {
    const receipt = await createClip({ content: 'Race', oneTime: true });
    const outcomes = await Promise.allSettled([
      retrieveClip({ code: receipt.code }),
      deleteClip({ deleteToken: receipt.deleteToken }),
    ]);
    expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1);
    const failure = outcomes.find(
      (outcome) => outcome.status === 'rejected',
    ) as PromiseRejectedResult;
    expect(failure.reason).toMatchObject({ status: 404 });
    expect((await (await localDb()).query('select * from public.clips')).rows).toHaveLength(0);
  });
  it('does not report deletion of expired content or affect a replacement', async () => {
    const old = await createClip({ content: 'Expired', customCode: 'EXPIRE-DELETE' });
    await (
      await localDb()
    ).exec(
      "update public.clips set created_at=clock_timestamp()-interval '2 hours',expires_at=clock_timestamp()-interval '1 hour'",
    );
    await expect(deleteClip({ deleteToken: old.deleteToken })).rejects.toMatchObject({
      status: 404,
    });
    const fresh = await createClip({ content: 'Replacement', customCode: old.code });
    await expect(deleteClip({ deleteToken: old.deleteToken })).rejects.toMatchObject({
      status: 404,
    });
    expect((await retrieveClip({ code: fresh.code })).content).toBe('Replacement');
  });
  it('guards the delete API and rate limits invalid token attempts independently', async () => {
    const receipt = await createClip({ content: 'Guarded' });
    expect(
      (
        await remove(
          request({ deleteToken: receipt.deleteToken }, { origin: 'https://other.example' }),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await remove(
          request({ deleteToken: receipt.deleteToken }, { 'content-type': 'text/plain' }),
        )
      ).status,
    ).toBe(415);
    expect(deleteGet().status).toBe(405);
    for (let i = 0; i < 20; i++)
      expect((await remove(request({ deleteToken: 'bad' }))).status).toBe(400);
    const limited = await remove(request({ deleteToken: receipt.deleteToken }));
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await retrieveClip({ code: receipt.code })).content).toBe('Guarded');
  });
});

describe('encryption and validation', () => {
  it('authenticates ciphertext, tag and metadata', () => {
    const envelope = encrypt('Secret', {
      code_hash: hashCode('SECRET-CODE'),
      kind: 'text',
      language: null,
      one_time: true,
    });
    expect(decrypt(envelope)).toBe('Secret');
    expect(() => decrypt({ ...envelope, one_time: false })).toThrow();
    expect(() => decrypt({ ...envelope, auth_tag: Buffer.alloc(16).toString('base64') })).toThrow();
    expect(() =>
      decrypt({ ...envelope, ciphertext: Buffer.alloc(6).toString('base64') }),
    ).toThrow();
  });
  it('uses a different nonce on each encryption and random code generation', () => {
    const data = {
      code_hash: hashCode('SECRET-CODE'),
      kind: 'text' as const,
      language: null,
      one_time: true,
    };
    expect(encrypt('same', data).nonce).not.toBe(encrypt('same', data).nonce);
    expect(new Set(Array.from({ length: 100 }, generateCode)).size).toBe(100);
  });
  it('validates code boundaries, normalization and unknown fields', () => {
    expect(codeSchema.parse(' abcd-123 ')).toBe('ABCD-123');
    expect(codeSchema.safeParse('A'.repeat(32)).success).toBe(true);
    for (const code of ['A'.repeat(7), 'A'.repeat(33), 'ABCD 123', '-ABCD123'])
      expect(codeSchema.safeParse(code).success).toBe(false);
    expect(createSchema.safeParse({ content: 'hello', extra: 1 }).success).toBe(false);
  });
  it('rejects dangerous URLs and inconsistent languages', async () => {
    for (const content of [
      'javascript:alert(1)',
      'data:text/html,x',
      'file:///etc/passwd',
      'https:example.com',
      'https:/example.com',
      'https:///example.com',
      ' https://example.com',
      'https://example.com\n',
    ])
      await expect(createClip({ content, kind: 'url' })).rejects.toMatchObject({ status: 400 });
    await expect(
      createClip({ content: 'code', kind: 'code', language: null }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(createClip({ content: 'text', language: 'javascript' })).rejects.toMatchObject({
      status: 400,
    });
  });
  it('enforces UTF-8 bytes, not characters, at 64 KiB', async () => {
    await createClip({ content: '🦆'.repeat(16384) });
    await expect(createClip({ content: '🦆'.repeat(16385) })).rejects.toMatchObject({
      status: 413,
    });
    await expect(createClip({ content: ' \n\t' })).rejects.toMatchObject({ status: 400 });
  });
});
describe('several clipboards under one code', () => {
  const items = [
    { content: 'Plain note', kind: 'text', language: null },
    { content: 'https://example.com/a', kind: 'url', language: null },
    { content: 'const a = "\u0000";\n', kind: 'code', language: 'javascript' },
  ];
  it('returns every clipboard in order with its own type', async () => {
    const receipt = await createClip({ items, oneTime: true });
    expect(receipt.count).toBe(3);
    const result = await retrieveClip({ code: receipt.code });
    expect(result.items).toEqual(items);
    expect(result.content).toBe('Plain note');
    await expect(retrieveClip({ code: receipt.code })).rejects.toMatchObject({ status: 404 });
  });
  it('keeps a single clipboard readable as before', async () => {
    const receipt = await createClip({ items: [items[2]] });
    const result = await retrieveClip({ code: receipt.code });
    expect(result.items).toEqual([items[2]]);
  });
  it('allows at most five clipboards and counts their total size', async () => {
    const one = { content: 'x', kind: 'text', language: null };
    await createClip({ items: Array(5).fill(one) });
    await expect(createClip({ items: Array(6).fill(one) })).rejects.toMatchObject({ status: 400 });
    await expect(createClip({ items: [] })).rejects.toMatchObject({ status: 400 });
    const big = { content: 'y'.repeat(40000), kind: 'text', language: null };
    await expect(createClip({ items: [big, big] })).rejects.toMatchObject({ status: 413 });
  });
  it('reports which clipboard is invalid', async () => {
    await expect(
      createClip({ items: [items[0], { content: 'nope', kind: 'url', language: null }] }),
    ).rejects.toMatchObject({ status: 400, field: 'items.1.content' });
  });
});
describe('HTTP contract and database permissions', () => {
  it('returns truthful envelopes, no-store and unified unavailable errors', async () => {
    const sent = await send(request({ content: 'Hello API', oneTime: true }));
    expect(sent.status).toBe(201);
    expect(sent.headers.get('cache-control')).toContain('no-store');
    const { data } = await sent.json();
    const received = await receive(request({ code: data.code }));
    expect(received.status).toBe(200);
    expect((await received.json()).data.content).toBe('Hello API');
    const gone = await receive(request({ code: data.code }));
    const missing = await receive(request({ code: 'MISSING-CODE' }));
    expect(gone.status).toBe(404);
    expect(await gone.json()).toEqual(await missing.json());
  });
  it('rejects wrong origin, media type, method and oversized escaped JSON', async () => {
    expect((await send(request({ content: 'x' }, { origin: 'https://evil.example' }))).status).toBe(
      403,
    );
    expect((await send(request({ content: 'x' }, { 'content-type': 'text/plain' }))).status).toBe(
      415,
    );
    expect(GET().status).toBe(405);
    const raw = '{"content":"' + '\\u0061'.repeat(17000) + '"}';
    expect(raw.length).toBeGreaterThan(MAX_BODY_BYTES);
    const big = new Request('http://localhost:3000/api/clips', {
      method: 'POST',
      headers: { origin: 'http://localhost:3000', 'content-type': 'application/json' },
      body: raw,
    });
    expect((await send(big)).status).toBe(413);
  });
  it('counts domain failures and spoofed IP headers against the same local limit', async () => {
    for (let i = 0; i < 20; i++)
      expect(
        (await send(request({ content: '' }, { 'x-forwarded-for': `10.0.0.${i}` }))).status,
      ).toBe(400);
    const limited = await send(request({ content: 'Now limited' }));
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0);
  });
  it('enforces independent 20/60 action limits through SQL', async () => {
    for (const [action, limit] of [
      ['create', 20],
      ['retrieve', 60],
      ['delete', 20],
    ] as const) {
      for (let i = 0; i < limit; i++)
        expect(
          (
            await rpc<{ allowed: boolean }>('consume_rate_limit', {
              p_action: action,
              p_subject_hash: 'b'.repeat(64),
            })
          ).allowed,
        ).toBe(true);
      expect(
        (
          await rpc<{ allowed: boolean }>('consume_rate_limit', {
            p_action: action,
            p_subject_hash: 'b'.repeat(64),
          })
        ).allowed,
      ).toBe(false);
    }
  });
  it('revokes table access and RPC execution from anon/authenticated roles', async () => {
    const db = await localDb();
    for (const role of ['anon', 'authenticated']) {
      const q = await db.query<{ table_access: boolean; rpc_access: boolean }>(
        `select has_table_privilege($1,'public.clips','SELECT') as table_access, has_function_privilege($1,'public.retrieve_clip(text)','EXECUTE') as rpc_access`,
        [role],
      );
      expect(q.rows[0]).toEqual({ table_access: false, rpc_access: false });
      await db.exec(`set role ${role}`);
      try {
        await expect(db.query('select * from public.clips')).rejects.toThrow();
        await expect(db.query("select public.retrieve_clip('x')")).rejects.toThrow();
        await expect(db.query("select public.delete_clip('x')")).rejects.toThrow();
      } finally {
        await db.exec('reset role');
      }
    }
  });
});
