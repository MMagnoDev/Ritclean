import { plannedMinutesByDay, releaseReceipt, supersededPlan } from './day-plan.ts';
import { productionAttention } from './production-day';
import { currentExecutionLogs } from './execution-cycle';
import { leaderName } from './scoped-permissions';
import { authorizePin, PinError } from './deletion-security';
import { dateKey, revisions, type Workspace } from './model';
import { dailyTimeSummaries } from './daily-time';
import { monthlySpotlight } from './performance';
import { getMemoryStore } from './memory-store';
import { getSupabaseAdmin } from './supabase';

export const TEAM_COMMANDS = [
  'ready',
  'timer',
  'startDay',
  'startActivity',
  'pauseActivity',
  'startBreak',
  'endBreak',
  'endDay',
];
export const LEADER_COOKIE = 'ritclean_leader';
const TTL = 30 * 60 * 1000;

type Session = { token_hash: string; name: string; actor_id: string; expires_at: number; revision: number };

export class LeaderRequiredError extends Error {
  status = 403;
  constructor() {
    super('Acesso de liderança necessário. Informe o PIN para continuar.');
  }
}

const actor = (r?: Request) => r?.headers.get('oai-authenticated-user-id') || 'local';
const token = (r?: Request) =>
  r?.headers
    .get('cookie')
    ?.split(';')
    .map((x) => x.trim())
    .find((x) => x.startsWith(LEADER_COOKIE + '='))
    ?.slice(LEADER_COOKIE.length + 1);

async function hash(value: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function leaderSession(request?: Request): Promise<Session | null> {
  const value = token(request);
  if (!value || !/^[a-f\d]{64}$/.test(value)) return null;
  const tokenHash = await hash(value);
  const sb = getSupabaseAdmin();
  if (!sb) {
    const store = getMemoryStore();
    const s = store.leaderSessions.get(tokenHash);
    const currentRev = store.deletionSecurity?.revision;
    if (!s || !currentRev || s.revision !== currentRev || s.actor_id !== actor(request) || s.expires_at <= Date.now()) {
      return null;
    }
    return s;
  }

  const { data: sec } = await sb.from('deletion_security').select('revision').eq('id', 'main').maybeSingle<{ revision: number }>();
  if (!sec) return null;
  const { data: s } = await sb
    .from('leader_sessions')
    .select('token_hash, name, actor_id, expires_at, revision')
    .eq('token_hash', tokenHash)
    .eq('actor_id', actor(request))
    .eq('revision', sec.revision)
    .gt('expires_at', Date.now())
    .maybeSingle<Session>();
  return s ?? null;
}

export async function requireLeader(request: Request) {
  const s = await leaderSession(request);
  if (!s) throw new LeaderRequiredError();
  return s;
}

export async function unlockLeader(request: Request, pin: unknown, name: unknown) {
  name = leaderName(name);
  const revision = await authorizePin(pin);
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80 || /[\u0000-\u001f\u007f]/.test(name)) {
    throw new PinError('Informe o nome do líder.');
  }
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const value = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const expires = Date.now() + TTL;
  const tokenHash = await hash(value);
  const sb = getSupabaseAdmin();

  if (!sb) {
    const store = getMemoryStore();
    const now = Date.now();
    for (const [k, s] of store.leaderSessions.entries()) {
      if (s.expires_at <= now) store.leaderSessions.delete(k);
    }
    store.leaderSessions.set(tokenHash, {
      token_hash: tokenHash,
      name: name.trim(),
      actor_id: actor(request),
      expires_at: expires,
      revision,
    });
  } else {
    await sb.from('leader_sessions').delete().lte('expires_at', Date.now());
    await sb.from('leader_sessions').insert({
      token_hash: tokenHash,
      name: name.trim(),
      actor_id: actor(request),
      expires_at: expires,
      revision,
    });
  }
  return { name: name.trim(), expiresAt: expires, cookie: cookie(request, value, TTL / 1000) };
}

function cookie(request: Request, value: string, maxAge: number) {
  return `${LEADER_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${new URL(request.url).protocol === 'https:' ? '; Secure' : ''}`;
}

export async function lockLeader(request: Request) {
  const value = token(request);
  if (value) {
    const tokenHash = await hash(value);
    const sb = getSupabaseAdmin();
    if (!sb) {
      getMemoryStore().leaderSessions.delete(tokenHash);
    } else {
      await sb.from('leader_sessions').delete().eq('token_hash', tokenHash);
    }
  }
  return cookie(request, '', 0);
}

export function workspacePayload(current: { workspace: Workspace; version: number }, session: Session | null) {
  const dailySummaries = dailyTimeSummaries(current.workspace);
  const spotlight = monthlySpotlight(current.workspace);
  const planTotals = plannedMinutesByDay(current.workspace);
  if (session) {
    return {
      ...current,
      spotlight,
      workspace: {
        ...current.workspace,
        planTotals,
        dailySummaries,
        productionAttention: productionAttention(current.workspace),
      },
      access: { leader: true, name: session.name, expiresAt: session.expires_at },
    };
  }
  const w = structuredClone(current.workspace);
  w.planTotals = planTotals;
  w.dailySummaries = dailySummaries;
  w.productionAttention = productionAttention(current.workspace);
  w.activities = w.activities
    .filter((a) => !a.deleted)
    .map((a) => ({
      ...a,
      recordedMinutes: currentExecutionLogs(a).reduce((sum, log) => sum + log.minutes, 0),
      revisionCount: revisions(a),
      decisions: [],
      logs: [],
      deliveries: undefined,
    }));
  w.transferNotices = w.transferRequests?.map(({ id, owner, day, label, minutes, state, at }) => ({
    id,
    owner,
    day,
    label,
    minutes,
    state,
    at,
  }));
  delete w.transferRequests;
  w.events = [];
  delete w.fillHistory;
  delete w.planChanges;
  delete w.movements;
  delete w.deletionHistory;
  w.workDays = (w.workDays ?? [])
    .filter((d) => !d.endedAt || d.day === dateKey())
    .map((d) => ({
      id: d.id,
      ownerId: d.ownerId,
      day: d.day,
      productionDay: d.productionDay,
      superseded: !d.endedAt ? supersededPlan(current.workspace, d.ownerId, d.productionDay ?? d.day) : undefined,
      planRelease: d.planRelease ?? releaseReceipt(current.workspace, d.ownerId, d.productionDay ?? d.day, d.startedAt),
      startedAt: d.startedAt,
      endedAt: d.endedAt,
      segments: d.segments.at(-1) && !d.segments.at(-1)!.endedAt ? [d.segments.at(-1)!] : [],
    }));
  return {
    workspace: w,
    version: current.version,
    spotlight,
    access: { leader: false, name: null, expiresAt: null },
  };
}
