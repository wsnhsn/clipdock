import { retrieveClip } from '@/lib/server/service';
import { guardedBody, fail, json, methodNotAllowed } from '@/lib/server/http';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  try {
    return json({ data: await retrieveClip(await guardedBody(request, 'retrieve')) });
  } catch (e) {
    return fail(e);
  }
}
export const GET = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
export const OPTIONS = methodNotAllowed;
