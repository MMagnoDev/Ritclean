import { clearSessionCookies } from '../../../../lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return Response.json({ error: 'Origem não permitida.' }, { status: 403 });
  }
  const headers = new Headers({ 'Cache-Control': 'private, no-store' });
  for (const c of clearSessionCookies(request)) {
    headers.append('Set-Cookie', c);
  }
  return Response.json({ ok: true }, { headers });
}
