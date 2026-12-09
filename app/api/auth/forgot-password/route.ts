import { getSupabaseAdmin } from '../../../../lib/supabase';
import { checkRateLimit, clientIp } from '../../../../lib/rate-limit';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return Response.json({ error: 'Origem não permitida.' }, { status: 403, headers });
  }
  const limit = checkRateLimit(`forgot:${clientIp(request)}`, 5, 15 * 60 * 1000);
  if (!limit.allowed) {
    return Response.json(
      { error: `Muitas solicitações. Aguarde ${limit.retryAfterSeconds}s.` },
      { status: 429, headers },
    );
  }
  const sb = getSupabaseAdmin();
  if (!sb) {
    return Response.json({ error: 'Supabase não configurado no servidor.' }, { status: 503, headers });
  }
  try {
    const body = (await request.json()) as { email?: unknown };
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json({ error: 'Informe um e-mail válido.' }, { status: 400, headers });
    }

    await sb.auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/login?reset=1`,
    });

    // Always return a generic message to prevent email enumeration
    return Response.json(
      {
        ok: true,
        message: 'Se o e-mail estiver cadastrado, enviaremos um link para redefinir sua senha.',
      },
      { headers },
    );
  } catch {
    return Response.json(
      {
        ok: true,
        message: 'Se o e-mail estiver cadastrado, enviaremos um link para redefinir sua senha.',
      },
      { headers },
    );
  }
}
