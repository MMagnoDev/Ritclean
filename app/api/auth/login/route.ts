import { createSupabaseAuthClient, getSupabaseAdmin } from '../../../../lib/supabase';
import { sessionCookies, type AuthUser } from '../../../../lib/auth';
import { checkRateLimit, clearRateLimit, clientIp } from '../../../../lib/rate-limit';

export const dynamic = 'force-dynamic';
const baseHeaders = { 'Cache-Control': 'private, no-store' };

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return Response.json({ error: 'Origem não permitida.' }, { status: 403, headers: baseHeaders });
  }
  const sb = getSupabaseAdmin();
  const authSb = createSupabaseAuthClient();
  if (!sb || !authSb) {
    return Response.json({ error: 'Supabase não configurado no servidor.' }, { status: 503, headers: baseHeaders });
  }
  try {
    const body = (await request.json()) as { email?: unknown; password?: unknown };
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!email || !password) {
      return Response.json({ error: 'Informe e-mail e senha.' }, { status: 400, headers: baseHeaders });
    }

    const rateKey = `login:${clientIp(request)}:${email}`;
    const limit = checkRateLimit(rateKey, 10, 15 * 60 * 1000);
    if (!limit.allowed) {
      return Response.json(
        { error: `Muitas tentativas de login. Aguarde ${limit.retryAfterSeconds}s.` },
        { status: 429, headers: baseHeaders },
      );
    }

    const { data, error } = await authSb.auth.signInWithPassword({ email, password });
    if (error || !data.session || !data.user) {
      return Response.json({ error: 'E-mail ou senha inválidos.' }, { status: 401, headers: baseHeaders });
    }
    clearRateLimit(rateKey);

    const { data: profile } = await sb
      .from('profiles')
      .select('id, email, name, role, can_edit, can_move, can_delete, can_manage_clients, can_view_financial, active')
      .eq('id', data.user.id)
      .maybeSingle<AuthUser>();

    if (!profile) {
      return Response.json({ error: 'Perfil não encontrado.' }, { status: 403, headers: baseHeaders });
    }
    if (!profile.active) {
      return Response.json({ error: 'Seu acesso está desativado. Fale com o CEO.' }, { status: 403, headers: baseHeaders });
    }

    const headers = new Headers(baseHeaders);
    for (const c of sessionCookies(request, data.session.access_token, data.session.refresh_token, data.session.expires_in ?? 3600)) {
      headers.append('Set-Cookie', c);
    }
    return Response.json({ user: profile }, { headers });
  } catch {
    return Response.json({ error: 'Não foi possível entrar. Tente novamente.' }, { status: 400, headers: baseHeaders });
  }
}
