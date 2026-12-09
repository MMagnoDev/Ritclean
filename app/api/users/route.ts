import { AuthError, requireCeo, type AuthUser, type UserRole } from '../../../lib/auth';
import { getSupabaseAdmin } from '../../../lib/supabase';
import { readWorkspace, syncCollaboratorsToWorkspace } from '../../../lib/workspace-store';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };

export async function GET(request: Request) {
  try {
    await requireCeo(request);
    const sb = getSupabaseAdmin();
    if (!sb) return Response.json({ users: [] }, { headers });
    const { data, error } = await sb
      .from('profiles')
      .select('id, email, name, role, can_edit, can_move, can_delete, can_manage_clients, can_view_financial, active, created_at')
      .order('created_at', { ascending: true });
    if (error) throw new Error('Não foi possível carregar os usuários.');
    return Response.json({ users: (data ?? []) as AuthUser[] }, { headers });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'Acesso negado.' },
      { status: e instanceof AuthError ? e.status : 403, headers },
    );
  }
}

export async function PATCH(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return Response.json({ error: 'Origem não permitida.' }, { status: 403, headers });
  }
  try {
    const ceo = await requireCeo(request);
    const sb = getSupabaseAdmin();
    if (!sb) return Response.json({ error: 'Supabase não configurado.' }, { status: 503, headers });

    const body = (await request.json()) as {
      id?: unknown;
      role?: unknown;
      can_edit?: unknown;
      can_move?: unknown;
      can_delete?: unknown;
      can_manage_clients?: unknown;
      can_view_financial?: unknown;
      active?: unknown;
    };
    const targetId = typeof body.id === 'string' ? body.id : '';
    if (!targetId) return Response.json({ error: 'Usuário inválido.' }, { status: 400, headers });
    if (targetId === ceo.id) {
      return Response.json({ error: 'O CEO não pode alterar o próprio cargo ou desativar a própria conta.' }, { status: 400, headers });
    }

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.role !== undefined) {
      if (body.role !== 'supervisor' && body.role !== 'collaborator') {
        return Response.json({ error: 'Cargo permitido: supervisor ou collaborator.' }, { status: 400, headers });
      }
      patch.role = body.role as UserRole;
      if (body.role === 'supervisor') {
        patch.can_edit = true;
        patch.can_move = true;
        patch.can_delete = true;
        patch.can_manage_clients = true;
        patch.can_view_financial = true;
      }
    }
    for (const key of ['can_edit', 'can_move', 'can_delete', 'can_manage_clients', 'can_view_financial', 'active'] as const) {
      if (typeof body[key] === 'boolean') {
        patch[key] = body[key];
      }
    }
    if (typeof (body as { password?: unknown }).password === 'string') {
      const newPassword = (body as { password: string }).password;
      if (newPassword.length < 8 || newPassword.length > 128) {
        return Response.json({ error: 'A senha deve ter de 8 a 128 caracteres.' }, { status: 400, headers });
      }
      const { error: pwErr } = await sb.auth.admin.updateUserById(targetId, { password: newPassword });
      if (pwErr) {
        return Response.json({ error: 'Não foi possível redefinir a senha do usuário.' }, { status: 400, headers });
      }
    }

    const { data: updated, error } = await sb
      .from('profiles')
      .update(patch)
      .eq('id', targetId)
      .neq('role', 'ceo')
      .select('id, email, name, role, can_edit, can_move, can_delete, can_manage_clients, can_view_financial, active, created_at')
      .maybeSingle<AuthUser>();

    if (error || !updated) {
      return Response.json({ error: 'Não foi possível atualizar o usuário.' }, { status: 400, headers });
    }
    if (updated.active && updated.role === 'collaborator') {
      await syncCollaboratorsToWorkspace(await readWorkspace());
    }
    return Response.json({ user: updated }, { headers });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'Acesso negado.' },
      { status: e instanceof AuthError ? e.status : 403, headers },
    );
  }
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return Response.json({ error: 'Origem não permitida.' }, { status: 403, headers });
  }
  try {
    await requireCeo(request);
    const sb = getSupabaseAdmin();
    if (!sb) return Response.json({ error: 'Supabase não configurado.' }, { status: 503, headers });

    const body = (await request.json()) as {
      name?: unknown;
      email?: unknown;
      password?: unknown;
      role?: unknown;
    };
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const role: UserRole = body.role === 'supervisor' ? 'supervisor' : 'collaborator';

    if (name.length < 2 || name.length > 80) {
      return Response.json({ error: 'Informe o nome completo (2 a 80 caracteres).' }, { status: 400, headers });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json({ error: 'Informe um e-mail válido.' }, { status: 400, headers });
    }
    if (password.length < 8 || password.length > 128) {
      return Response.json({ error: 'A senha deve ter de 8 a 128 caracteres.' }, { status: 400, headers });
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
        : 'Não foi possível criar o usuário.';
      return Response.json({ error: msg }, { status: 400, headers });
    }

    const isSupervisor = role === 'supervisor';
    const { data: profile, error: profileError } = await sb
      .from('profiles')
      .insert({
        id: created.user.id,
        email,
        name,
        role,
        can_edit: isSupervisor,
        can_move: isSupervisor,
        can_delete: isSupervisor,
        can_manage_clients: isSupervisor,
        can_view_financial: isSupervisor,
        active: true,
      })
      .select('id, email, name, role, can_edit, can_move, can_delete, can_manage_clients, can_view_financial, active, created_at')
      .single<AuthUser>();

    if (profileError || !profile) {
      await sb.auth.admin.deleteUser(created.user.id).catch(() => {});
      return Response.json({ error: 'Não foi possível salvar o perfil do usuário.' }, { status: 500, headers });
    }
    if (profile.active && profile.role === 'collaborator') {
      await syncCollaboratorsToWorkspace(await readWorkspace());
    }

    return Response.json({ user: profile }, { status: 201, headers });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'Acesso negado.' },
      { status: e instanceof AuthError ? e.status : 403, headers },
    );
  }
}

export async function DELETE(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return Response.json({ error: 'Origem não permitida.' }, { status: 403, headers });
  }
  try {
    const ceo = await requireCeo(request);
    const sb = getSupabaseAdmin();
    if (!sb) return Response.json({ error: 'Supabase não configurado.' }, { status: 503, headers });

    const id = new URL(request.url).searchParams.get('id') ?? '';
    if (!id) return Response.json({ error: 'Usuário inválido.' }, { status: 400, headers });
    if (id === ceo.id) {
      return Response.json({ error: 'O CEO não pode excluir a própria conta.' }, { status: 400, headers });
    }

    const { data: target } = await sb
      .from('profiles')
      .select('id, role')
      .eq('id', id)
      .maybeSingle<{ id: string; role: UserRole }>();

    if (!target || target.role === 'ceo') {
      return Response.json({ error: 'Usuário não encontrado ou protegido.' }, { status: 404, headers });
    }

    const { error: delProfileErr } = await sb.from('profiles').delete().eq('id', id).neq('role', 'ceo');
    if (delProfileErr) {
      return Response.json({ error: 'Não foi possível remover o perfil.' }, { status: 400, headers });
    }
    await sb.auth.admin.deleteUser(id).catch(() => {});

    return Response.json({ ok: true, id }, { headers });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'Acesso negado.' },
      { status: e instanceof AuthError ? e.status : 403, headers },
    );
  }
}
