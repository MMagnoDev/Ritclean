import { repairDecemberProduction } from './december-production-repair.ts';
import { isHolding, seedWorkspace, upgradeWorkspace, expireTrash, uid, type Workspace } from './model';
import { getMemoryStore } from './memory-store';
import { deleteBlob, getSupabaseAdmin } from './supabase';

export async function archiveWorkspace(id: string, data: Workspace, version: number, reason: string) {
  const sb = getSupabaseAdmin();
  if (!sb) {
    getMemoryStore().workspaceArchives.push({
      id,
      data: structuredClone(data),
      version,
      reason,
      created_at: new Date().toISOString(),
    });
    return;
  }
  await sb.from('workspace_archives').upsert({
    id,
    data,
    version,
    reason,
    created_at: new Date().toISOString(),
  }, { onConflict: 'id', ignoreDuplicates: true });
}

function initialProductionWorkspace(): Workspace {
  const base = seedWorkspace();
  return {
    ...base,
    people: base.people.filter(isHolding),
    projects: [],
    activities: [],
    events: [],
    settings: { ...base.settings, owners: [] },
  };
}

type WorkspaceCache = { version: number; workspace: Workspace };
const CACHE_KEY = '__ritclean_workspace_cache__';
const PATCH_UNAVAILABLE_KEY = '__ritclean_patch_rpc_unavailable__';

function getWorkspaceCache(): WorkspaceCache | null {
  const g = globalThis as unknown as Record<string, WorkspaceCache | null | undefined>;
  return g[CACHE_KEY] ?? null;
}

function setWorkspaceCache(entry: WorkspaceCache | null) {
  const g = globalThis as unknown as Record<string, WorkspaceCache | null | undefined>;
  g[CACHE_KEY] = entry ? { version: entry.version, workspace: structuredClone(entry.workspace) } : null;
}

function isPatchRpcUnavailable(): boolean {
  const g = globalThis as unknown as Record<string, boolean | undefined>;
  return !!g[PATCH_UNAVAILABLE_KEY];
}

function setPatchRpcUnavailable(value: boolean) {
  const g = globalThis as unknown as Record<string, boolean | undefined>;
  g[PATCH_UNAVAILABLE_KEY] = value;
}

type ArrayPatch = { upsert: unknown[]; remove: string[] };
type WorkspacePatch = {
  set: Record<string, unknown>;
  unset: string[];
  arrays: Record<string, ArrayPatch>;
};

function canDiffById(arr: unknown[]): arr is Array<{ id: string } & Record<string, unknown>> {
  const seen = new Set<string>();
  for (const item of arr) {
    if (!item || typeof item !== 'object' || typeof (item as { id?: unknown }).id !== 'string') {
      return false;
    }
    const id = (item as { id: string }).id;
    if (seen.has(id)) return false;
    seen.add(id);
  }
  return true;
}

function computeWorkspacePatch(previous: Workspace, next: Workspace): WorkspacePatch {
  const prevObj = previous as unknown as Record<string, unknown>;
  const nextObj = next as unknown as Record<string, unknown>;
  const set: Record<string, unknown> = {};
  const unset: string[] = [];
  const arrays: Record<string, ArrayPatch> = {};

  for (const key of Object.keys(prevObj)) {
    if (!(key in nextObj) || nextObj[key] === undefined) {
      unset.push(key);
    }
  }

  for (const key of Object.keys(nextObj)) {
    const nextVal = nextObj[key];
    if (nextVal === undefined) continue;
    const prevVal = prevObj[key];
    if (prevVal === nextVal) continue;

    if (Array.isArray(prevVal) && Array.isArray(nextVal) && canDiffById(prevVal) && canDiffById(nextVal)) {
      const prevMap = new Map<string, string>();
      for (const item of prevVal) prevMap.set(item.id, JSON.stringify(item));
      const nextIds = new Set<string>();
      const upsert: unknown[] = [];
      for (const item of nextVal) {
        nextIds.add(item.id);
        const serialized = JSON.stringify(item);
        if (prevMap.get(item.id) !== serialized) {
          upsert.push(item);
        }
      }
      const remove: string[] = [];
      for (const item of prevVal) {
        if (!nextIds.has(item.id)) remove.push(item.id);
      }
      if (upsert.length || remove.length) {
        arrays[key] = { upsert, remove };
      }
      continue;
    }

    if (JSON.stringify(prevVal) !== JSON.stringify(nextVal)) {
      set[key] = nextVal;
    }
  }

  return { set, unset, arrays };
}

export async function readWorkspaceVersion(): Promise<number | null> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    return getMemoryStore().workspace?.version ?? null;
  }
  const { data, error } = await sb
    .from('workspaces')
    .select('version')
    .eq('id', 'main')
    .maybeSingle<{ version: number }>();
  if (error || !data) return null;
  return data.version;
}

export async function readWorkspace(): Promise<{ workspace: Workspace; version: number }> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const store = getMemoryStore();
    if (!store.workspace) {
      store.workspace = { data: initialProductionWorkspace(), version: 1 };
    }
    const previous = store.workspace.data;
    const upgraded = upgradeWorkspace(previous);
    const workspace = upgraded === previous ? repairDecemberProduction(previous) : upgraded;
    if (workspace === previous) {
      const expiry = expireTrash(workspace);
      if (!expiry.expiredIds.length) {
        return { workspace, version: store.workspace.version };
      }
      await cleanupTrashFiles(expiry.expiredIds);
      store.workspace = { data: expiry.workspace, version: store.workspace.version + 1 };
      return { workspace: store.workspace.data, version: store.workspace.version };
    }
    const archiveMeta = describeUpgrade(previous, upgraded);
    await archiveWorkspace(`${archiveMeta.archiveKind}:${store.workspace.version}`, previous, store.workspace.version, archiveMeta.reason);
    store.workspace = { data: workspace, version: store.workspace.version + 1 };
    return { workspace: store.workspace.data, version: store.workspace.version };
  }

  const cached = getWorkspaceCache();
  if (cached) {
    const remoteVersion = await readWorkspaceVersion();
    if (remoteVersion !== null && remoteVersion === cached.version) {
      return { workspace: structuredClone(cached.workspace), version: cached.version };
    }
  }

  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: row, error } = await sb
      .from('workspaces')
      .select('data, version')
      .eq('id', 'main')
      .maybeSingle<{ data: Workspace; version: number }>();
    if (error) throw new Error('Banco de dados indisponível.');

    if (!row) {
      await sb.from('workspaces').upsert(
        { id: 'main', data: initialProductionWorkspace(), version: 1, updated_at: new Date().toISOString() },
        { onConflict: 'id', ignoreDuplicates: true },
      );
      continue;
    }

    const previous = row.data;
    const upgraded = upgradeWorkspace(previous);
    const workspace = upgraded === previous ? repairDecemberProduction(previous) : upgraded;

    if (workspace === previous) {
      const expiry = expireTrash(workspace);
      if (!expiry.expiredIds.length) {
        setWorkspaceCache({ version: row.version, workspace });
        return { workspace, version: row.version };
      }
      const { data: updated, error: updateError } = await sb
        .from('workspaces')
        .update({ data: expiry.workspace, version: row.version + 1, updated_at: new Date().toISOString() })
        .eq('id', 'main')
        .eq('version', row.version)
        .select('version')
        .maybeSingle();
      if (updateError) throw new Error('Banco de dados indisponível.');
      if (updated) {
        await cleanupTrashFiles(expiry.expiredIds);
        setWorkspaceCache({ version: row.version + 1, workspace: expiry.workspace });
        return { workspace: expiry.workspace, version: row.version + 1 };
      }
      continue;
    }

    const archiveMeta = describeUpgrade(previous, upgraded);
    await archiveWorkspace(`${archiveMeta.archiveKind}:${row.version}`, previous, row.version, archiveMeta.reason);
    const { data: updated, error: updateError } = await sb
      .from('workspaces')
      .update({ data: workspace, version: row.version + 1, updated_at: new Date().toISOString() })
      .eq('id', 'main')
      .eq('version', row.version)
      .select('version')
      .maybeSingle();
    if (updateError) throw new Error('Banco de dados indisponível.');
    if (updated) {
      setWorkspaceCache({ version: row.version + 1, workspace });
      return { workspace, version: row.version + 1 };
    }
  }
  throw new Error('O espaço está sendo atualizado. Tente novamente.');
}

export async function writeWorkspace(workspace: Workspace, expectedVersion: number): Promise<boolean> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const store = getMemoryStore();
    if (!store.workspace || store.workspace.version !== expectedVersion) return false;
    store.workspace = { data: workspace, version: expectedVersion + 1 };
    return true;
  }

  const cached = getWorkspaceCache();
  if (cached && cached.version === expectedVersion && !isPatchRpcUnavailable()) {
    const patch = computeWorkspacePatch(cached.workspace, workspace);
    const { data: newVersion, error: rpcError } = await sb.rpc('patch_workspace', {
      p_id: 'main',
      p_expected_version: expectedVersion,
      p_patch: patch,
    });
    if (!rpcError) {
      if (typeof newVersion === 'number') {
        setWorkspaceCache({ version: newVersion, workspace });
        return true;
      }
      setWorkspaceCache(null);
      return false;
    }
    const missingRpc = rpcError.code === 'PGRST202' || rpcError.code === '42883' || rpcError.message?.includes('patch_workspace');
    if (missingRpc) {
      setPatchRpcUnavailable(true);
    } else {
      console.error('[writeWorkspace] patch_workspace RPC error:', rpcError);
      throw new Error('Falha ao salvar no banco de dados. Tente novamente.');
    }
  }

  const { data, error } = await sb
    .from('workspaces')
    .update({ data: workspace, version: expectedVersion + 1, updated_at: new Date().toISOString() })
    .eq('id', 'main')
    .eq('version', expectedVersion)
    .select('version')
    .maybeSingle();
  if (error) {
    console.error('[writeWorkspace] Supabase update error:', error);
    throw new Error('Falha ao salvar no banco de dados. Tente novamente.');
  }
  if (!data) {
    setWorkspaceCache(null);
    return false;
  }
  setWorkspaceCache({ version: expectedVersion + 1, workspace });
  return true;
}

function describeUpgrade(previous: Workspace, upgraded: Workspace) {
  const realTeam = (previous.setupVersion ?? 0) < 2;
  const previewEstimates = (previous.activityPlanVersion ?? 0) < 1;
  const serviceRepair = (previous.deliveryServiceVersion ?? 0) < 1;
  const magnoCapacity = (previous.weeklyCapacityVersion ?? 0) === 2;
  const productionRepair = upgraded === previous;
  const archiveKind = productionRepair
    ? 'production-credits-2026-12-03'
    : serviceRepair
      ? 'delivery-services-2026-11-10'
      : realTeam
        ? 'real-team-2026-11-08'
        : previewEstimates
          ? 'preview-estimates-2026-11-10'
          : (previous.weeklyCapacityVersion ?? 0) < 2
            ? 'team-capacity-2026-11-27'
            : magnoCapacity
              ? 'magno-capacity-2026-11-30'
              : 'holding-sectors-2026-11-10';
  const reason = productionRepair
    ? 'Ajuste das entregas outdoor e cartão de visitas de Gabriel em 03/12/2026'
    : serviceRepair
      ? 'Correção solicitada: classificação de prévias completas antigas do Rafael; tempos e produção preservados'
      : realTeam
        ? 'Configuração solicitada: equipe real e cliente texte'
        : previewEstimates
          ? 'Correção do tempo padrão de prévia; meta diária separada da atividade'
          : magnoCapacity
            ? 'Jornada do Magno de 5h por dia útil e 25h semanais'
            : 'Configuração solicitada: mínimo de 40h semanais para os colaboradores da produção e setores de espera sem meta';
  return { archiveKind, reason };
}

async function cleanupTrashFiles(expiredIds: string[]) {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const store = getMemoryStore();
    const expiredSet = new Set(expiredIds);
    for (const [id, file] of store.attachments.entries()) {
      if (file.activity_id && expiredSet.has(file.activity_id)) {
        await deleteBlob(file.object_key);
        store.attachments.delete(id);
      }
    }
    return;
  }
  const { data: files } = await sb
    .from('attachments')
    .select('id, object_key')
    .in('activity_id', expiredIds);
  if (files?.length) {
    for (const f of files) {
      await deleteBlob(f.object_key);
    }
    await sb.from('attachments').delete().in('id', files.map((f) => f.id));
  }
}

const TEAM_COLORS = ['#dfd3fc', '#ffdcc7', '#cce6dd', '#d4dff6'];

export async function syncCollaboratorsToWorkspace(current: {
  workspace: Workspace;
  version: number;
}): Promise<{ workspace: Workspace; version: number }> {
  const sb = getSupabaseAdmin();
  if (!sb) return current;
  const { data: profiles, error } = await sb
    .from('profiles')
    .select('id, name, role, active')
    .eq('active', true)
    .eq('role', 'collaborator');
  if (error || !profiles?.length) return current;

  let changed = false;
  const next = structuredClone(current.workspace);
  for (const prof of profiles as Array<{ id: string; name: string }>) {
    const cleanName = prof.name.trim();
    if (!cleanName) continue;
    const byAuth = next.people.find((p) => !isHolding(p) && p.authUserId === prof.id);
    if (byAuth) continue;
    const lower = cleanName.toLowerCase();
    const byName = next.people.find(
      (p) =>
        !isHolding(p) &&
        (p.name.trim().toLowerCase() === lower || lower.startsWith(p.name.trim().toLowerCase() + ' ')),
    );
    if (byName) {
      byName.authUserId = prof.id;
      changed = true;
      continue;
    }
    next.people.push({
      id: uid(),
      authUserId: prof.id,
      name: cleanName.slice(0, 70),
      role: 'Designer',
      color: TEAM_COLORS[next.people.length % TEAM_COLORS.length],
      capacity: 40,
    });
    changed = true;
  }
  if (!changed) return current;
  const saved = await writeWorkspace(next, current.version);
  return saved ? { workspace: next, version: current.version + 1 } : await readWorkspace();
}
