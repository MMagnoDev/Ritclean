import { createSupabaseAuthClient, getSupabaseAdmin } from './supabase';

export type UserRole = 'ceo' | 'supervisor' | 'collaborator';
export type PermissionFlag = 'can_edit' | 'can_move' | 'can_delete' | 'can_manage_clients' | 'can_view_financial';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  can_edit: boolean;
  can_move: boolean;
  can_delete: boolean;
  can_manage_clients: boolean;
  can_view_financial: boolean;
  active: boolean;
  created_at?: string;
}

export const ACCESS_COOKIE = 'ritclean_access';
export const REFRESH_COOKIE = 'ritclean_refresh';

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

export function hasPermission(user: AuthUser | null | undefined, perm: PermissionFlag): boolean {
  if (!user || !user.active) return false;
  if (user.role === 'ceo' || user.role === 'supervisor') return true;
  return !!user[perm];
}

export function isManager(user: AuthUser | null | undefined): boolean {
  if (!user || !user.active) return false;
  return user.role === 'ceo' || user.role === 'supervisor' || user.can_edit;
}

function parseCookie(request: Request | undefined, name: string): string | null {
  if (!request) return null;
  const raw = request.headers.get('cookie');
  if (!raw) return null;
  const prefix = name + '=';
  for (const part of raw.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

export function sessionCookies(request: Request, accessToken: string, refreshToken: string, maxAge = 3600): string[] {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return [
    `${ACCESS_COOKIE}=${encodeURIComponent(accessToken)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`,
    `${REFRESH_COOKIE}=${encodeURIComponent(refreshToken)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${60 * 60 * 24 * 30}${secure}`,
  ];
}

export function clearSessionCookies(request: Request): string[] {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return [
    `${ACCESS_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}`,
    `${REFRESH_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}`,
  ];
}

export async function getAuthSession(
  request?: Request,
): Promise<{ user: AuthUser; refreshedCookies?: string[] } | null> {
  const sb = getSupabaseAdmin();
  if (!sb || !request) return null;

  const accessToken = parseCookie(request, ACCESS_COOKIE);
  const refreshToken = parseCookie(request, REFRESH_COOKIE);
  if (!accessToken && !refreshToken) return null;

  let userId: string | null = null;
  let refreshedCookies: string[] | undefined;

  if (accessToken) {
    const { data, error } = await sb.auth.getUser(accessToken);
    if (!error && data.user) {
      userId = data.user.id;
    }
  }

  if (!userId && refreshToken) {
    const authSb = createSupabaseAuthClient();
    const { data, error } = authSb
      ? await authSb.auth.refreshSession({ refresh_token: refreshToken })
      : { data: { user: null, session: null }, error: new Error('Supabase não configurado') };
    if (!error && data.user && data.session) {
      userId = data.user.id;
      refreshedCookies = sessionCookies(
        request,
        data.session.access_token,
        data.session.refresh_token,
        data.session.expires_in ?? 3600,
      );
    }
  }

  if (!userId) return null;

  const { data: profile } = await sb
    .from('profiles')
    .select('id, email, name, role, can_edit, can_move, can_delete, can_manage_clients, can_view_financial, active, created_at')
    .eq('id', userId)
    .maybeSingle<AuthUser>();

  if (!profile || !profile.active) return null;
  return { user: profile, refreshedCookies };
}

export async function getAuthUser(request?: Request): Promise<AuthUser | null> {
  const session = await getAuthSession(request);
  return session?.user ?? null;
}

export async function requireAuth(request: Request): Promise<AuthUser> {
  const user = await getAuthUser(request);
  if (!user) throw new AuthError('Faça login para continuar.', 401);
  return user;
}

export async function requireCeo(request: Request): Promise<AuthUser> {
  const user = await requireAuth(request);
  if (user.role !== 'ceo') {
    throw new AuthError('Apenas o CEO pode realizar esta ação.', 403);
  }
  return user;
}

export async function requirePermission(request: Request, perm: PermissionFlag): Promise<AuthUser> {
  const user = await requireAuth(request);
  if (!hasPermission(user, perm)) {
    throw new AuthError('Você não tem permissão para esta ação. Solicite liberação ao CEO.', 403);
  }
  return user;
}

export async function isAuthorizedManager(request: Request): Promise<boolean> {
  const user = await getAuthUser(request);
  return isManager(user);
}
