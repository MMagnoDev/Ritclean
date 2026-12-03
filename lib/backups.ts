import { BACKUP_FOLDER_ID, BACKUP_FOLDER_URL, BACKUP_PROJECT_ID } from './backup-config';
import { isManager, requireAuth } from './auth';
import type { Commercial } from './commercial';
import { commercialFiles } from './commercial-files';
import { readBusiness } from './business-store';
import { readWorkspace } from './workspace-store';
import { clientRecords, syncEntities, type SyncEntity, type SyncItem } from './client-backup';
import { getMemoryStore, type BackupRunRecord } from './memory-store';
import { deleteBlob, getBlob, getSupabaseAdmin, putBlob } from './supabase';

export type BackupFile = {
  id: string;
  project_id: string;
  activity_id: string | null;
  kind: string;
  name: string;
  size: number;
  mime: string;
  object_key: string;
  created_at: string;
};

export const backupHeaders = {
  'Cache-Control': 'private, no-store',
  Vary: 'Cookie',
  'X-Content-Type-Options': 'nosniff',
};

export async function digest(value: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))))
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('');
}

export function sameOrigin(r: Request) {
  const origin = r.headers.get('origin');
  if (origin && origin !== new URL(r.url).origin) throw new Error('Origem não permitida.');
}

export function strictSameOrigin(r: Request) {
  const origin = r.headers.get('origin');
  if (!origin || origin !== new URL(r.url).origin) throw new Error('Origem não permitida.');
}

export function isBackupOwner(r: Request) {
  const ownerEmail = typeof process !== 'undefined' ? process.env.BACKUP_OWNER_EMAIL?.toLowerCase() : '';
  return (
    !!ownerEmail &&
    !!r.headers.get('oai-authenticated-user-id') &&
    r.headers.get('oai-authenticated-user-email')?.toLowerCase() === ownerEmail
  );
}

export async function authorizeBackup(r: Request, _body?: Record<string, unknown>) {
  sameOrigin(r);
  if (isBackupOwner(r)) return;
  const user = await requireAuth(r);
  if (!isManager(user)) throw new Error('Apenas CEO ou supervisores autorizados podem acessar backups.');
}

export async function createBackup(request: Request) {
  const sb = getSupabaseAdmin();
  const store = getMemoryStore();
  const { workspace, version } = await readWorkspace();
  const commercial = await readBusiness('commercial');

  let projectFiles: BackupFile[];
  let known: SyncItem[];
  if (!sb) {
    projectFiles = Array.from(store.attachments.values()).sort((a, b) => a.id.localeCompare(b.id));
    known = Array.from(store.backupItems.values());
  } else {
    const [{ data: att }, { data: items }] = await Promise.all([
      sb.from('attachments').select('*').order('id'),
      sb.from('backup_items').select('*'),
    ]);
    projectFiles = ((att ?? []) as BackupFile[]).map((f) => ({ ...f, size: Number(f.size) }));
    known = (items ?? []) as SyncItem[];
  }

  const sales = (commercial.data as Commercial).sales;
  const attachments = [...projectFiles, ...commercialFiles(sales, projectFiles)];
  const clients = clientRecords(workspace, attachments, sales);
  const entities = await syncEntities(clients);

  if (clients.reduce((n, c) => n + c.attachments.length, 0) !== attachments.length) {
    throw new Error('Há anexos sem cliente correspondente. Resolva antes de concluir o backup.');
  }

  const createdAt = new Date().toISOString();
  const id = crypto.randomUUID();
  const key = `backups/staging/${id}.json`;
  const token = crypto.randomUUID() + crypto.randomUUID();
  const expiresAt = Date.now() + 2 * 60 * 60 * 1000;
  const summary = {
    mode: 'clients',
    projects: clients.length,
    files: attachments.length,
    bytes: attachments.reduce((n, f) => n + f.size, 0),
  };
  const data = {
    format: 'ritclean-clients',
    formatVersion: 2,
    siteId: BACKUP_PROJECT_ID,
    runId: id,
    createdAt,
    workspaceVersion: version,
    clients,
    attachments,
    entities,
    known,
    summary,
  };
  const json = JSON.stringify(data);
  const sha256 = await digest(json);
  const lockValue = { id, expiresAt };

  if (!sb) {
    const existingLockRaw = store.backupSettings.get('client_lock');
    if (existingLockRaw) {
      const existingLock = JSON.parse(existingLockRaw) as { id: string; expiresAt: number };
      if (existingLock.expiresAt >= Date.now()) {
        throw new Error('Uma cópia de clientes está em andamento. Aguarde a conclusão ou a expiração da execução.');
      }
    }
    store.backupSettings.set('client_lock', JSON.stringify(lockValue));
    try {
      await putBlob(key, new TextEncoder().encode(json), 'application/json');
      store.backupRuns.set(id, {
        id,
        created_at: createdAt,
        expires_at: expiresAt,
        token_hash: await digest(token),
        snapshot_key: key,
        workspace_version: version,
        summary: JSON.stringify({ ...summary, sha256 }),
        receipt: null,
        verified_at: null,
      });
    } catch (e) {
      await deleteBlob(key);
      if (store.backupSettings.get('client_lock') === JSON.stringify(lockValue)) {
        store.backupSettings.delete('client_lock');
      }
      throw e;
    }
    const cutoff = Date.now() - 48 * 60 * 60 * 1000;
    for (const run of store.backupRuns.values()) {
      if (run.expires_at < cutoff && run.snapshot_key) {
        await deleteBlob(run.snapshot_key);
        run.snapshot_key = '';
      }
    }
  } else {
    const { data: existingLock } = await sb
      .from('backup_settings')
      .select('value')
      .eq('id', 'client_lock')
      .maybeSingle<{ value: { id: string; expiresAt: number } }>();
    if (existingLock && existingLock.value.expiresAt >= Date.now()) {
      throw new Error('Uma cópia de clientes está em andamento. Aguarde a conclusão ou a expiração da execução.');
    }
    await sb.from('backup_settings').upsert({ id: 'client_lock', value: lockValue }, { onConflict: 'id' });
    try {
      await putBlob(key, new TextEncoder().encode(json), 'application/json');
      await sb.from('backup_runs').insert({
        id,
        created_at: createdAt,
        expires_at: expiresAt,
        token_hash: await digest(token),
        snapshot_key: key,
        workspace_version: version,
        summary: { ...summary, sha256 },
        receipt: null,
        verified_at: null,
      });
    } catch (e) {
      await deleteBlob(key);
      await sb.from('backup_settings').delete().eq('id', 'client_lock');
      throw e;
    }
    const cutoff = Date.now() - 48 * 60 * 60 * 1000;
    const { data: expired } = await sb
      .from('backup_runs')
      .select('id, snapshot_key')
      .lt('expires_at', cutoff)
      .neq('snapshot_key', '')
      .limit(20);
    for (const old of expired ?? []) {
      try {
        await deleteBlob(old.snapshot_key as string);
        await sb.from('backup_runs').update({ snapshot_key: '' }).eq('id', old.id as string);
      } catch {
        /* Retry on next export */
      }
    }
  }

  return {
    runId: id,
    createdAt,
    expiresAt,
    formatVersion: 2,
    snapshotSha256: sha256,
    downloadUrl: new URL(`/api/backups/download?runId=${id}`, request.url).href,
    syncUrl: new URL(`/api/backups/sync?runId=${id}`, request.url).href,
    downloadToken: token,
    folderId: BACKUP_FOLDER_ID,
    folderUrl: BACKUP_FOLDER_URL,
    ...summary,
  };
}

async function getBackupRun(id: string): Promise<BackupRunRecord | null> {
  const sb = getSupabaseAdmin();
  if (!sb) return getMemoryStore().backupRuns.get(id) ?? null;
  const { data } = await sb.from('backup_runs').select('*').eq('id', id).maybeSingle();
  if (!data) return null;
  return {
    id: data.id as string,
    created_at: data.created_at as string,
    expires_at: Number(data.expires_at),
    token_hash: data.token_hash as string,
    snapshot_key: data.snapshot_key as string,
    workspace_version: Number(data.workspace_version),
    summary: typeof data.summary === 'string' ? data.summary : JSON.stringify(data.summary),
    receipt: data.receipt ? (typeof data.receipt === 'string' ? data.receipt : JSON.stringify(data.receipt)) : null,
    verified_at: (data.verified_at as string | null) ?? null,
  };
}

export async function authorizeRun(r: Request, id: string) {
  const row = await getBackupRun(id);
  if (!row || row.expires_at < Date.now() || !row.snapshot_key) {
    throw new Error('Exportação expirada ou indisponível. Gere uma nova cópia.');
  }
  const token = r.headers.get('X-RitClean-Backup-Token');
  if (!token || (await digest(token)) !== row.token_hash) {
    throw new Error('Acesso ao backup não autorizado.');
  }
  return row;
}

export async function backupDownload(r: Request) {
  const q = new URL(r.url).searchParams;
  const row = await authorizeRun(r, q.get('runId') ?? '');
  const fileId = q.get('fileId');
  const snapshot = await getBlob(row.snapshot_key);
  if (!snapshot) throw new Error('Snapshot indisponível.');
  if (!fileId) {
    return new Response(new Uint8Array(snapshot.bytes), {
      headers: {
        ...backupHeaders,
        'Content-Type': 'application/json',
        'Content-Disposition': 'attachment; filename="ritclean-dados.json"',
      },
    });
  }
  const data = JSON.parse(new TextDecoder().decode(snapshot.bytes)) as { attachments: BackupFile[] };
  const file = data.attachments.find((f) => f.id === fileId);
  if (!file) throw new Error('Anexo fora desta cópia.');
  const object = await getBlob(file.object_key);
  if (!object || object.bytes.byteLength !== file.size) {
    throw new Error(`Anexo ausente ou incompleto: ${file.name}. O backup não pode ser confirmado.`);
  }
  return new Response(new Uint8Array(object.bytes), {
    headers: {
      ...backupHeaders,
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(object.bytes.byteLength),
      'Content-Disposition': 'attachment; filename="anexo"',
    },
  });
}

export async function confirmBackup(input: Record<string, unknown>) {
  const id = String(input.runId ?? '');
  const row = await getBackupRun(id);
  if (!row) throw new Error('Cópia não encontrada.');
  const summary = JSON.parse(row.summary);
  if (summary.mode === 'clients') {
    throw new Error('Use o endpoint sync desta exportação para verificar fichas e arquivos individuais.');
  }
  if (
    input.folderId !== BACKUP_FOLDER_ID ||
    input.snapshotSha256 !== summary.sha256 ||
    input.fileCount !== summary.files ||
    input.restoreTestPassed !== true ||
    !/^[a-f0-9]{64}$/.test(String(input.archiveSha256)) ||
    !/^[a-f0-9]{32}$/.test(String(input.archiveMd5)) ||
    !Number.isSafeInteger(input.archiveBytes) ||
    Number(input.archiveBytes) <= 0 ||
    !Array.isArray(input.driveFiles) ||
    !input.driveFiles.length
  ) {
    throw new Error('Comprovante de cópia ou teste de recuperação incompleto.');
  }
  const driveFiles = (input.driveFiles as Array<Record<string, unknown>>).map((f) => {
    if (!/^[\w-]{10,200}$/.test(String(f.id)) || typeof f.name !== 'string' || !f.name.endsWith('.zip')) {
      throw new Error('Arquivo de backup do Drive inválido.');
    }
    return { id: f.id, name: f.name };
  });
  const receipt = {
    folderId: BACKUP_FOLDER_ID,
    driveFiles,
    archiveSha256: input.archiveSha256,
    archiveMd5: input.archiveMd5,
    archiveBytes: input.archiveBytes,
    fileCount: input.fileCount,
    restoreTestPassed: true,
  };
  const verifiedAt = new Date().toISOString();
  const sb = getSupabaseAdmin();
  if (!sb) {
    const memRow = getMemoryStore().backupRuns.get(id)!;
    memRow.receipt = JSON.stringify(receipt);
    memRow.verified_at = verifiedAt;
  } else {
    await sb.from('backup_runs').update({ receipt, verified_at: verifiedAt }).eq('id', id);
  }
  return { confirmed: true, runId: id, folderUrl: BACKUP_FOLDER_URL };
}

export async function backupStatus() {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const store = getMemoryStore();
    const last = Array.from(store.backupRuns.values())
      .filter((r) => r.verified_at !== null)
      .sort((a, b) => (b.verified_at ?? '').localeCompare(a.verified_at ?? ''))[0];
    const schedule = store.backupSettings.get('schedule');
    return {
      mode: 'clients',
      folderUrl: BACKUP_FOLDER_URL,
      folderId: BACKUP_FOLDER_ID,
      last: last
        ? {
            id: last.id,
            created_at: last.created_at,
            verified_at: last.verified_at,
            summary: JSON.parse(last.summary),
            receipt: last.receipt ? JSON.parse(last.receipt) : null,
          }
        : null,
      schedule: schedule ? JSON.parse(schedule) : null,
    };
  }

  const [{ data: last }, { data: schedule }] = await Promise.all([
    sb
      .from('backup_runs')
      .select('id, created_at, verified_at, summary, receipt')
      .not('verified_at', 'is', null)
      .order('verified_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    sb.from('backup_settings').select('value').eq('id', 'schedule').maybeSingle<{ value: unknown }>(),
  ]);
  return {
    mode: 'clients',
    folderUrl: BACKUP_FOLDER_URL,
    folderId: BACKUP_FOLDER_ID,
    last: last ?? null,
    schedule: schedule?.value ?? null,
  };
}

export async function syncBackup(r: Request, input: Record<string, unknown>) {
  sameOrigin(r);
  const id = new URL(r.url).searchParams.get('runId') ?? '';
  const row = await authorizeRun(r, id);
  const sb = getSupabaseAdmin();
  const store = getMemoryStore();
  const object = await getBlob(row.snapshot_key);
  if (!object) throw new Error('Exportação indisponível.');
  const data = JSON.parse(new TextDecoder().decode(object.bytes)) as {
    formatVersion: number;
    entities: SyncEntity[];
  };
  if (data.formatVersion !== 2) throw new Error('Esta exportação não é um arquivo de clientes.');

  const entityMap = new Map(data.entities.map((e) => [e.key, e]));
  let known: Map<string, SyncItem>;
  if (!sb) {
    known = new Map(store.backupItems);
  } else {
    const { data: items } = await sb.from('backup_items').select('*');
    known = new Map(((items ?? []) as SyncItem[]).map((i) => [i.entity_key, i]));
  }

  if (input.action === 'checkpoint') {
    if (!Array.isArray(input.entries) || !input.entries.length || input.entries.length > 100) {
      throw new Error('Envie de 1 a 100 registros por lote; não há limite de lotes.');
    }
    const items: SyncItem[] = [];
    const seen = new Set<string>();
    for (const raw of input.entries as Record<string, unknown>[]) {
      const e = typeof raw.key === 'string' ? entityMap.get(raw.key) : undefined;
      if (!e || seen.has(e.key)) throw new Error('Registro fora desta exportação ou duplicado.');
      seen.add(e.key);
      const parent = e.parentKey ? known.get(e.parentKey)?.drive_id : BACKUP_FOLDER_ID;
      if (
        !parent ||
        raw.parentId !== parent ||
        typeof raw.driveId !== 'string' ||
        !/^[\w-]{10,200}$/.test(raw.driveId) ||
        raw.name !== e.name ||
        raw.sourceSignature !== e.sourceSignature ||
        raw.verified !== true
      ) {
        throw new Error('Destino ou verificação inválidos.');
      }
      if (
        e.kind !== 'folder' &&
        (typeof raw.sha256 !== 'string' ||
          !/^[a-f0-9]{64}$/.test(raw.sha256) ||
          raw.size !== e.size ||
          (e.sha256 && raw.sha256 !== e.sha256))
      ) {
        throw new Error('Conteúdo, tamanho ou hash divergente.');
      }
      const previous = known.get(e.key);
      if (previous && previous.workspace_version > row.workspace_version) {
        throw new Error('Há uma sincronização mais recente; preserve-a.');
      }
      const item: SyncItem = {
        entity_key: e.key,
        drive_id: raw.driveId,
        parent_id: parent,
        name: e.name,
        kind: e.kind,
        source_signature: e.sourceSignature,
        sha256: e.kind === 'folder' ? null : String(raw.sha256),
        size: e.size,
        verified_at: new Date().toISOString(),
        workspace_version: row.workspace_version,
      };
      known.set(e.key, item);
      items.push(item);
    }

    if (!sb) {
      for (const item of items) {
        const existing = store.backupItems.get(item.entity_key);
        if (!existing || item.workspace_version >= existing.workspace_version) {
          store.backupItems.set(item.entity_key, item);
        }
      }
    } else {
      await sb.from('backup_items').upsert(items, { onConflict: 'entity_key' });
    }
    return { saved: items.length };
  }

  if (input.action === 'finish') {
    const pending = data.entities.filter((e) => {
      const k = known.get(e.key);
      const parent = e.parentKey ? known.get(e.parentKey)?.drive_id : BACKUP_FOLDER_ID;
      return (
        !k ||
        k.source_signature !== e.sourceSignature ||
        k.parent_id !== parent ||
        k.name !== e.name ||
        (e.kind !== 'folder' && (!k.sha256 || k.size !== e.size))
      );
    });
    if (pending.length) {
      throw new Error(`${pending.length} registros ainda precisam ser copiados ou conferidos.`);
    }
    const receipt = {
      mode: 'clients',
      folderId: BACKUP_FOLDER_ID,
      fileCount: data.entities.filter((e) => e.kind === 'attachment').length,
      clientCount: data.entities.filter((e) => e.kind === 'summary').length,
      verified: true,
    };
    const verifiedAt = new Date().toISOString();
    if (!sb) {
      const memRow = store.backupRuns.get(id)!;
      memRow.receipt = JSON.stringify(receipt);
      memRow.verified_at = verifiedAt;
      const lockRaw = store.backupSettings.get('client_lock');
      if (lockRaw && (JSON.parse(lockRaw) as { id?: string }).id === id) {
        store.backupSettings.delete('client_lock');
      }
    } else {
      await sb.from('backup_runs').update({ receipt, verified_at: verifiedAt }).eq('id', id);
      await sb.from('backup_settings').delete().eq('id', 'client_lock');
    }
    return { confirmed: true, runId: id, ...receipt };
  }
  throw new Error('Ação de sincronização inválida.');
}

export async function recordBackupSchedule(input: Record<string, unknown>) {
  if (typeof input.id !== 'string' || input.id.length < 8 || input.id.length > 200 || typeof input.enabled !== 'boolean') {
    throw new Error('Agendamento inválido.');
  }
  const value = { id: input.id, enabled: input.enabled, cadence: 'A cada hora', timezone: 'America/Sao_Paulo' };
  const sb = getSupabaseAdmin();
  if (!sb) {
    getMemoryStore().backupSettings.set('schedule', JSON.stringify(value));
  } else {
    await sb.from('backup_settings').upsert({ id: 'schedule', value }, { onConflict: 'id' });
  }
  return value;
}
