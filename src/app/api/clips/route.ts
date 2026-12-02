import { createClip } from '@/lib/server/service';
import { guardedBody, fail, json, methodNotAllowed } from '@/lib/server/http';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  try {
    const receipt = await createClip(await guardedBody(request, 'create'));
    return json({ data: receipt }, 201);
  } catch (e) {
    return fail(e);
  }
}
export const GET = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
export const OPTIONS = methodNotAllowed;
