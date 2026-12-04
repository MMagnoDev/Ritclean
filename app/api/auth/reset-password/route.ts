import { clearSessionCookies, getAuthUser } from '../../../../lib/auth';
import { createSupabaseAuthClient, getSupabaseAdmin } from '../../../../lib/supabase';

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
    const body = (await request.json()) as {
      newPassword?: unknown;
      confirmation?: unknown;
      currentPassword?: unknown;
      recoveryToken?: unknown;
      code?: unknown;
    };

    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    const confirmation = typeof body.confirmation === 'string' ? body.confirmation : '';
    if (newPassword.length < 8 || newPassword.length > 128) {
      return Response.json({ error: 'A nova senha deve ter de 8 a 128 caracteres.' }, { status: 400, headers: baseHeaders });
    }
    if (newPassword !== confirmation) {
      return Response.json({ error: 'A confirmação da senha não confere.' }, { status: 400, headers: baseHeaders });
    }

    let targetUserId: string | null = null;
    const recoveryToken = typeof body.recoveryToken === 'string' ? body.recoveryToken.trim() : '';
    const code = typeof body.code === 'string' ? body.code.trim() : '';

    if (recoveryToken) {
      const { data, error } = await sb.auth.getUser(recoveryToken);
      if (error || !data.user) {
        return Response.json(
          { error: 'Link de recuperação inválido ou expirado. Solicite um novo.' },
          { status: 401, headers: baseHeaders },
        );
      }
      targetUserId = data.user.id;
    } else if (code) {
      const { data, error } = await authSb.auth.exchangeCodeForSession(code);
      if (error || !data.user) {
        return Response.json(
          { error: 'Código de recuperação inválido ou expirado. Solicite um novo.' },
          { status: 401, headers: baseHeaders },
        );
      }
      targetUserId = data.user.id;
    } else {
      const user = await getAuthUser(request);
      if (!user) {
        return Response.json({ error: 'Sessão expirada. Faça login novamente.' }, { status: 401, headers: baseHeaders });
      }
      const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
      if (!currentPassword) {
        return Response.json({ error: 'Informe sua senha atual.' }, { status: 400, headers: baseHeaders });
      }
      const { error: verifyErr } = await authSb.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });
      if (verifyErr) {
        return Response.json({ error: 'Senha atual incorreta.' }, { status: 403, headers: baseHeaders });
      }
      targetUserId = user.id;
    }

    const { error: updateError } = await sb.auth.admin.updateUserById(targetUserId, {
      password: newPassword,
    });
    if (updateError) {
      return Response.json({ error: 'Não foi possível atualizar a senha.' }, { status: 400, headers: baseHeaders });
    }

    const headers = new Headers(baseHeaders);
    if (recoveryToken || code) {
      for (const c of clearSessionCookies(request)) headers.append('Set-Cookie', c);
    }
    return Response.json({ ok: true, message: 'Senha redefinida com sucesso.' }, { headers });
  } catch {
    return Response.json({ error: 'Falha ao redefinir a senha.' }, { status: 400, headers: baseHeaders });
  }
}
