import { getSupabaseAdmin } from '../../../../lib/supabase';
import { checkRateLimit, clientIp } from '../../../../lib/rate-limit';

export const dynamic = 'force-dynamic';
const baseHeaders = { 'Cache-Control': 'private, no-store' };

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return Response.json({ error: 'Origem não permitida.' }, { status: 403, headers: baseHeaders });
  }
  const limit = checkRateLimit(`register:${clientIp(request)}`, 5, 15 * 60 * 1000);
  if (!limit.allowed) {
    return Response.json(
      { error: `Muitas tentativas de cadastro. Aguarde ${limit.retryAfterSeconds}s.` },
      { status: 429, headers: baseHeaders },
    );
  }
  const sb = getSupabaseAdmin();
  if (!sb) {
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

    const { error: profileError } = await sb
      .from('profiles')
      .insert({ id: created.user.id, email, name, role: 'collaborator', active: false });

    if (profileError) {
      await sb.auth.admin.deleteUser(created.user.id).catch(() => {});
      return Response.json({ error: 'Não foi possível criar o perfil do usuário.' }, { status: 500, headers: baseHeaders });
    }

    return Response.json(
      {
        pendingApproval: true,
        message: 'Cadastro realizado. Aguarde o CEO ativar sua conta no Painel Admin.',
      },
      { status: 201, headers: baseHeaders },
    );
  } catch {
    return Response.json({ error: 'Falha ao cadastrar usuário.' }, { status: 400, headers: baseHeaders });
  }
}
