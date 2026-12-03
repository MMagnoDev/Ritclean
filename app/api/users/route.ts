import { AuthError, requireCeo, type AuthUser, type UserRole } from '../../../lib/auth';
import { getSupabaseAdmin } from '../../../lib/supabase';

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
    }
    for (const key of ['can_edit', 'can_move', 'can_delete', 'can_manage_clients', 'can_view_financial', 'active'] as const) {
      if (typeof body[key] === 'boolean') {
        patch[key] = body[key];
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
    return Response.json({ user: updated }, { headers });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'Acesso negado.' },
      { status: e instanceof AuthError ? e.status : 403, headers },
    );
  }
}
