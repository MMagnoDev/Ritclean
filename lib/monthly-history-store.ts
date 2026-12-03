import { dateKey, type Workspace } from './model';
import { createMonthlySnapshot, nextMonth, validMonth, type MonthlySnapshot, type MonthSummary } from './monthly-history';
import { getMemoryStore, type MonthlyHistoryRecord } from './memory-store';
import { getSupabaseAdmin } from './supabase';

type Config = { firstMonth: string; activatedAt: string };

async function digest(data: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data))))
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('');
}

async function verify(row: MonthlyHistoryRecord) {
  if ((await digest(row.data)) !== row.sha256) {
    throw new Error('Falha de integridade no fechamento de ' + row.month + '.');
  }
  return JSON.parse(row.data) as MonthlySnapshot;
}

function summary(s: MonthlySnapshot, sha256: string): MonthSummary {
  return {
    month: s.month,
    closedAt: s.closedAt,
    status: s.status,
    winners: s.spotlight.winners.map((p) => ({ id: p.id, name: p.name })),
    sha256,
    sourceVersion: s.sourceVersion,
  };
}

async function config(): Promise<Config | null> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const raw = getMemoryStore().monthlySettings.get('activation');
    return raw ? (JSON.parse(raw) as Config) : null;
  }
  const { data: row } = await sb
    .from('monthly_metric_settings')
    .select('data')
    .eq('id', 'activation')
    .maybeSingle<{ data: Config }>();
  return row?.data ?? null;
}

export async function getMonthSnapshot(month: string) {
  if (!validMonth(month)) throw new Error('Mês inválido.');
  const sb = getSupabaseAdmin();
  if (!sb) {
    const row = getMemoryStore().monthlyHistory.get(month);
    return row ? { snapshot: await verify(row), sha256: row.sha256 } : null;
  }
  const { data: row } = await sb
    .from('monthly_metric_history')
    .select('month, data, sha256')
    .eq('month', month)
    .maybeSingle<{ month: string; data: MonthlySnapshot | string; sha256: string }>();
  if (!row) return null;
  const serialized = typeof row.data === 'string' ? row.data : JSON.stringify(row.data);
  return { snapshot: await verify({ month: row.month, data: serialized, sha256: row.sha256 }), sha256: row.sha256 };
}

export async function listMonthSnapshots(cursor?: string) {
  if (cursor && !validMonth(cursor)) throw new Error('Página inválida.');
  const sb = getSupabaseAdmin();
  const limitMonth = cursor ?? '9999-99';

  let rows: MonthlyHistoryRecord[];
  if (!sb) {
    rows = Array.from(getMemoryStore().monthlyHistory.values())
      .filter((r) => r.month < limitMonth)
      .sort((a, b) => b.month.localeCompare(a.month))
      .slice(0, 13);
  } else {
    const { data } = await sb
      .from('monthly_metric_history')
      .select('month, data, sha256')
      .lt('month', limitMonth)
      .order('month', { ascending: false })
      .limit(13);
    rows = (data ?? []).map((r) => ({
      month: r.month as string,
      data: typeof r.data === 'string' ? r.data : JSON.stringify(r.data),
      sha256: r.sha256 as string,
    }));
  }

  const months = [];
  for (const row of rows.slice(0, 12)) {
    months.push(summary(await verify(row), row.sha256));
  }
  return {
    firstMonth: (await config())?.firstMonth ?? null,
    months,
    nextCursor: rows.length > 12 ? months.at(-1)!.month : null,
  };
}

export async function closeDueMonths(now = new Date()) {
  const sb = getSupabaseAdmin();
  const currentMonth = dateKey(now).slice(0, 7);

  let w: Workspace | null = null;
  let sourceVersion = 0;

  if (!sb) {
    const store = getMemoryStore();
    if (!store.monthlySettings.has('activation')) {
      store.monthlySettings.set(
        'activation',
        JSON.stringify({ firstMonth: currentMonth, activatedAt: now.toISOString() }),
      );
    }
    if (!store.workspace) throw new Error('Projetos indisponíveis. Nenhum fechamento foi confirmado.');
    w = store.workspace.data;
    sourceVersion = store.workspace.version;
  } else {
    await sb.from('monthly_metric_settings').upsert(
      { id: 'activation', data: { firstMonth: currentMonth, activatedAt: now.toISOString() } },
      { onConflict: 'id', ignoreDuplicates: true },
    );
    const { data: ws } = await sb
      .from('workspaces')
      .select('data, version')
      .eq('id', 'main')
      .maybeSingle<{ data: Workspace; version: number }>();
    if (!ws) throw new Error('Projetos indisponíveis. Nenhum fechamento foi confirmado.');
    w = ws.data;
    sourceVersion = ws.version;
  }

  const settings = (await config())!;
  const closed: MonthSummary[] = [];

  let processed = 0;
  let pending: string | null = null;
  for (let month = settings.firstMonth; month < currentMonth; month = nextMonth(month)) {
    const existing = await getMonthSnapshot(month);
    if (existing) continue;
    if (processed === 12) {
      pending = month;
      break;
    }
    const snapshot = createMonthlySnapshot(w, sourceVersion, month, now);
    const data = JSON.stringify(snapshot);
    const sha256 = await digest(data);
    if (!sb) {
      getMemoryStore().monthlyHistory.set(month, { month, data, sha256 });
    } else {
      await sb.from('monthly_metric_history').upsert({ month, data, sha256 }, { onConflict: 'month', ignoreDuplicates: true });
    }
    closed.push(summary(snapshot, sha256));
    processed++;
  }

  const latest = await listMonthSnapshots();
  return {
    firstMonth: settings.firstMonth,
    currentMonth,
    closed,
    pendingMonth: pending,
    complete: pending === null,
    latest: latest.months[0] ?? null,
  };
}
