import { createSupabaseAuthClient, getSupabaseAdmin } from '../../../../lib/supabase';
import { sessionCookies, type AuthUser } from '../../../../lib/auth';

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
    const body = (await request.json()) as { name?: unknown; email?: unknown; password?: unknown; confirmation?: unknown };
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const confirmation = typeof body.confirmation === 'string' ? body.confirmation : '';

    if (name.length < 2 || name.length > 80) {
      return Response.json({ error: 'Informe seu nome completo (2 a 80 caracteres).' }, { status: 400, headers: baseHeaders });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json({ error: 'Informe um e-mail válido.' }, { status: 400, headers: baseHeaders });
    }
    if (password.length < 8 || password.length > 128) {
      return Response.json({ error: 'A senha deve ter pelo menos 8 caracteres.' }, { status: 400, headers: baseHeaders });
    }
    if (body.confirmation !== undefined && confirmation !== password) {
      return Response.json({ error: 'As senhas não conferem.' }, { status: 400, headers: baseHeaders });
    }

    const { data: created, error: createError } = await sb.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name },
    });
    if (createError || !created.user) {
      const msg = createError?.message?.toLowerCase().includes('already')
        ? 'Este e-mail já está cadastrado.'
        : 'Não foi possível concluir o cadastro.';
      return Response.json({ error: msg }, { status: 400, headers: baseHeaders });
    }

    const { data: profile, error: profileError } = await sb
      .from('profiles')
      .insert({ id: created.user.id, email, name })
      .select('id, email, name, role, can_edit, can_move, can_delete, can_manage_clients, can_view_financial, active')
      .single<AuthUser>();

    if (profileError || !profile) {
      await sb.auth.admin.deleteUser(created.user.id).catch(() => {});
      return Response.json({ error: 'Não foi possível criar o perfil do usuário.' }, { status: 500, headers: baseHeaders });
    }

    const { data: signedIn, error: signInError } = await authSb.auth.signInWithPassword({ email, password });
    if (signInError || !signedIn.session) {
      return Response.json({ user: profile }, { status: 201, headers: baseHeaders });
    }

    const headers = new Headers(baseHeaders);
    for (const c of sessionCookies(request, signedIn.session.access_token, signedIn.session.refresh_token, signedIn.session.expires_in ?? 3600)) {
      headers.append('Set-Cookie', c);
    }
    return Response.json({ user: profile }, { status: 201, headers });
  } catch {
    return Response.json({ error: 'Falha ao cadastrar usuário.' }, { status: 400, headers: baseHeaders });
  }
}
