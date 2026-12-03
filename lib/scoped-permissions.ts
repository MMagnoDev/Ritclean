import { authorizePin, PinError } from './deletion-security';
import { getMemoryStore } from './memory-store';
import { getSupabaseAdmin } from './supabase';

export const SCOPES = ['move', 'files', 'clients'] as const;
export type Scope = (typeof SCOPES)[number];
export const LEADERS = ['Alice', 'Raquel', 'Rafael'];

export function leaderName(n: unknown) {
  if (typeof n !== 'string' || !LEADERS.includes(n)) throw new PinError('Selecione Alice, Raquel ou Rafael.');
  return n;
}

export function validScope(s: unknown): Scope {
  if (!SCOPES.includes(s as Scope)) throw new PinError('Permissão inválida.');
  return s as Scope;
}

const actor = (r: Request) => r.headers.get('oai-authenticated-user-id') || 'local';
const token = (r: Request, s: Scope) =>
  r.headers
    .get('cookie')
    ?.split(';')
    .map((x) => x.trim())
    .find((x) => x.startsWith('ritclean_' + s + '='))
    ?.split('=')[1];

const hash = async (v: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

export async function scopedSession(r: Request, s: Scope) {
  const t = token(r, s);
  if (!t || !/^[a-f\d]{64}$/.test(t)) return null;
  const tokenHash = await hash(t);
  const sb = getSupabaseAdmin();
  if (!sb) {
    const store = getMemoryStore();
    const row = store.scopedSessions.get(tokenHash);
    const currentRev = store.deletionSecurity?.revision;
    if (!row || !currentRev || row.revision !== currentRev || row.scope !== s || row.actor_id !== actor(r) || row.expires_at <= Date.now()) {
      return null;
    }
    return { name: row.name, expires_at: row.expires_at, revision: row.revision };
  }

  const { data: sec } = await sb.from('deletion_security').select('revision').eq('id', 'main').maybeSingle<{ revision: number }>();
  if (!sec) return null;
  const { data: row } = await sb
    .from('scoped_sessions')
    .select('name, expires_at, revision')
    .eq('token_hash', tokenHash)
    .eq('scope', s)
    .eq('actor_id', actor(r))
    .eq('revision', sec.revision)
    .gt('expires_at', Date.now())
    .maybeSingle<{ name: string; expires_at: number; revision: number }>();
  return row ?? null;
}

const cookie = (r: Request, s: Scope, v: string, age: number) =>
  `ritclean_${s}=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${new URL(r.url).protocol === 'https:' ? '; Secure' : ''}`;

export async function grant(r: Request, s: Scope, pin: unknown, n: unknown) {
  const name = leaderName(n);
  const revision = await authorizePin(pin);
  const value = Array.from(crypto.getRandomValues(new Uint8Array(32)))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const expiresAt = Date.now() + 3600000;
  const tokenHash = await hash(value);
  const sb = getSupabaseAdmin();

  if (!sb) {
    const store = getMemoryStore();
    const now = Date.now();
    for (const [k, row] of store.scopedSessions.entries()) {
      if (row.expires_at <= now) store.scopedSessions.delete(k);
    }
    store.scopedSessions.set(tokenHash, {
      token_hash: tokenHash,
      scope: s,
      name,
      actor_id: actor(r),
      expires_at: expiresAt,
      revision,
    });
  } else {
    await sb.from('scoped_sessions').delete().lte('expires_at', Date.now());
    await sb.from('scoped_sessions').insert({
      token_hash: tokenHash,
      scope: s,
      name,
      actor_id: actor(r),
      expires_at: expiresAt,
      revision,
    });
  }
  return { name, expiresAt, cookie: cookie(r, s, value, 3600) };
}

export async function revoke(r: Request, s: Scope) {
  const t = token(r, s);
  if (t) {
    const tokenHash = await hash(t);
    const sb = getSupabaseAdmin();
    if (!sb) {
      getMemoryStore().scopedSessions.delete(tokenHash);
    } else {
      await sb.from('scoped_sessions').delete().eq('token_hash', tokenHash);
    }
  }
  return cookie(r, s, '', 0);
}
