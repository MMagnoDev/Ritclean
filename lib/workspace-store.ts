import { repairDecemberProduction } from './december-production-repair.ts';
import { isHolding, seedWorkspace, upgradeWorkspace, expireTrash, uid, type Workspace } from './model';
import { getMemoryStore } from './memory-store';
import { deleteBlob, getSupabaseAdmin } from './supabase';
import { deserializeWorkspaceParts, diffWorkspaceParts, serializeWorkspaceParts } from './workspace-parts.ts';
import { assertSafeWorkspaceWrite, hourlyArchiveId } from './workspace-safety.ts';

const HOURLY_ARCHIVE_KEY = '__ritclean_last_hourly_archive__';
const HOURLY_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

async function maybeHourlyArchive(workspace: Workspace, version: number) {
  try {
    const sb = getSupabaseAdmin();
    if (!sb) return;
    const id = hourlyArchiveId();
    const g = globalThis as unknown as Record<string, string | undefined>;
    if (g[HOURLY_ARCHIVE_KEY] === id) return;
    g[HOURLY_ARCHIVE_KEY] = id;
    await archiveWorkspace(id, workspace, version, 'Backup automático horário');
    const cutoff = new Date(Date.now() - HOURLY_RETENTION_MS).toISOString();
    await sb
      .from('workspace_archives')
      .delete()
      .like('id', 'hourly:%')
      .lt('created_at', cutoff);
  } catch (err) {
    const g = globalThis as unknown as Record<string, string | undefined>;
    g[HOURLY_ARCHIVE_KEY] = undefined;
    console.error('[maybeHourlyArchive] Falha no backup automático horário:', err);
  }
}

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

type WorkspaceCache = { version: number; workspace: Workspace; parts: Map<string, string> | null };
const CACHE_KEY = '__ritclean_workspace_cache__';

function getWorkspaceCache(): WorkspaceCache | null {
  const g = globalThis as unknown as Record<string, WorkspaceCache | null | undefined>;
  return g[CACHE_KEY] ?? null;
}

function setWorkspaceCache(entry: WorkspaceCache | null) {
  const g = globalThis as unknown as Record<string, WorkspaceCache | null | undefined>;
  g[CACHE_KEY] = entry
    ? {
        version: entry.version,
        workspace: structuredClone(entry.workspace),
        parts: entry.parts ? new Map(entry.parts) : null,
      }
    : null;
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
    const { data: versionRow, error: versionError } = await sb
      .from('workspaces')
      .select('version')
      .eq('id', 'main')
      .maybeSingle<{ version: number }>();
    if (versionError) throw new Error('Banco de dados indisponível.');

    if (!versionRow) {
      await sb.from('workspaces').upsert(
        { id: 'main', data: initialProductionWorkspace(), version: 1, updated_at: new Date().toISOString() },
        { onConflict: 'id', ignoreDuplicates: true },
      );
      continue;
    }

    let rowVersion = versionRow.version;
    let previous: Workspace;
    let fromParts = false;

    const { data: partRows, error: partsError } = await sb
      .from('workspace_parts')
      .select('part_key, data');
    if (partsError) throw new Error('Banco de dados indisponível.');

    const rows = (partRows ?? []) as Array<{ part_key: string; data: unknown }>;
    const assembled = deserializeWorkspaceParts(rows);
    if (assembled.workspace && assembled.version === rowVersion) {
      previous = assembled.workspace;
      fromParts = true;
    } else if (rows.length > 0) {
      console.error(
        `[readWorkspace] Version mismatch between workspaces (${rowVersion}) and workspace_parts (${assembled.version}). Refusing stale fallback.`,
      );
      throw new Error('Inconsistência de versão entre workspaces e workspace_parts. Operação bloqueada para proteger os dados.');
    } else {
      const { data: row, error } = await sb
        .from('workspaces')
        .select('data, version')
        .eq('id', 'main')
        .maybeSingle<{ data: Workspace; version: number }>();
      if (error) throw new Error('Banco de dados indisponível.');
      if (!row) continue;
      previous = row.data;
      rowVersion = row.version;
      fromParts = false;
    }

    const upgraded = upgradeWorkspace(previous);
    const workspace = upgraded === previous ? repairDecemberProduction(previous) : upgraded;

    if (workspace === previous) {
      const expiry = expireTrash(workspace);
      if (!expiry.expiredIds.length) {
        setWorkspaceCache({
          version: rowVersion,
          workspace,
          parts: fromParts ? serializeWorkspaceParts(workspace) : null,
        });
        return { workspace, version: rowVersion };
      }
      setWorkspaceCache({
        version: rowVersion,
        workspace: previous,
        parts: fromParts ? serializeWorkspaceParts(previous) : null,
      });
      const saved = await writeWorkspace(expiry.workspace, rowVersion, previous);
      if (saved) {
        await cleanupTrashFiles(expiry.expiredIds);
        return { workspace: expiry.workspace, version: rowVersion + 1 };
      }
      continue;
    }

    const archiveMeta = describeUpgrade(previous, upgraded);
    await archiveWorkspace(`${archiveMeta.archiveKind}:${rowVersion}`, previous, rowVersion, archiveMeta.reason);
    setWorkspaceCache({
      version: rowVersion,
      workspace: previous,
      parts: fromParts ? serializeWorkspaceParts(previous) : null,
    });
    const saved = await writeWorkspace(workspace, rowVersion, previous);
    if (saved) {
      return { workspace, version: rowVersion + 1 };
    }
  }
  throw new Error('O espaço está sendo atualizado. Tente novamente.');
}

export async function writeWorkspace(
  workspace: Workspace,
  expectedVersion: number,
  previousWorkspace?: Workspace,
): Promise<boolean> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const store = getMemoryStore();
    if (!store.workspace || store.workspace.version !== expectedVersion) return false;
    store.workspace = { data: workspace, version: expectedVersion + 1 };
    return true;
  }

  const cached = getWorkspaceCache();
  if (cached && cached.version > expectedVersion) {
    return false;
  }

  const baseWorkspace =
    cached && cached.version === expectedVersion
      ? cached.workspace
      : previousWorkspace && previousWorkspace !== workspace
        ? previousWorkspace
        : null;
  if (baseWorkspace) {
    assertSafeWorkspaceWrite(baseWorkspace, workspace);
  }

  const nextParts = serializeWorkspaceParts(workspace);
  const needsBootstrap = cached && cached.version === expectedVersion && cached.parts === null;
  const baseParts =
    cached && cached.version === expectedVersion && cached.parts
      ? cached.parts
      : !needsBootstrap && previousWorkspace && previousWorkspace !== workspace
        ? serializeWorkspaceParts(previousWorkspace)
        : null;
  const diff = diffWorkspaceParts(baseParts, nextParts);

  for (let attempt = 0; attempt < 2; attempt++) {
    const { data, error } = await sb.rpc('save_workspace_parts', {
      p_expected_version: expectedVersion,
      p_parts: diff.parts,
      p_delete_keys: diff.deleteKeys,
      p_replace_all: diff.replaceAll,
    });
    if (error) {
      if (attempt === 0 && (error.code === '57014' || error.code === '55P03')) {
        await new Promise((r) => setTimeout(r, 300));
        continue;
      }
      setWorkspaceCache(null);
      console.error('[writeWorkspace] Supabase save_workspace_parts error:', error);
      throw new Error('Falha ao salvar no banco de dados. Tente novamente.');
    }
    if (data === null || data === undefined) {
      setWorkspaceCache(null);
      return false;
    }
    const savedVersion = typeof data === 'number' ? data : expectedVersion + 1;
    setWorkspaceCache({ version: savedVersion, workspace, parts: nextParts });
    void maybeHourlyArchive(workspace, savedVersion);
    return true;
  }
  setWorkspaceCache(null);
  throw new Error('Falha ao salvar no banco de dados. Tente novamente.');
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
  const saved = await writeWorkspace(next, current.version, current.workspace);
  return saved ? { workspace: next, version: current.version + 1 } : await readWorkspace();
}
