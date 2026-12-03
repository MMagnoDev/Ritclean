import { getAuthSession } from '../../../../lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const session = await getAuthSession(request);
  const headers = new Headers({ 'Cache-Control': 'private, no-store', Vary: 'Cookie' });
  if (session?.refreshedCookies) {
    for (const c of session.refreshedCookies) headers.append('Set-Cookie', c);
  }
  if (!session) {
    return Response.json({ user: null }, { status: 401, headers });
  }
  return Response.json({ user: session.user }, { headers });
}
