import { AuthError, hasPermission, requireAuth } from '../../../lib/auth';
import { readWorkspace } from '../../../lib/workspace-store';
import { attachmentScope, validateFile, fileName, MAX_FILE_SIZE } from '../../../lib/attachments';
import { getMemoryStore, type AttachmentRecord } from '../../../lib/memory-store';
import { deleteBlob, getSupabaseAdmin, putBlob } from '../../../lib/supabase';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };

function toPublic(f: AttachmentRecord) {
  return {
    id: f.id,
    project_id: f.project_id,
    activity_id: f.activity_id,
    kind: f.kind,
    name: f.name,
    size: Number(f.size),
    mime: f.mime,
    created_at: f.created_at,
  };
}

export async function GET(request: Request) {
  try {
    await requireAuth(request);
    const q = new URL(request.url).searchParams;
    const projectId = q.get('projectId') || '';
    const kind = q.get('kind') || '';
    const activityId = q.get('activityId');
    const { workspace } = await readWorkspace();
    attachmentScope(workspace, projectId, kind, activityId);

    const sb = getSupabaseAdmin();
    let files;
    if (!sb) {
      files = Array.from(getMemoryStore().attachments.values())
        .filter((f) => f.project_id === projectId && f.kind === kind && f.activity_id === (activityId ?? null))
        .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
        .map(toPublic);
    } else {
      let query = sb
        .from('attachments')
        .select('id, project_id, activity_id, kind, name, size, mime, object_key, created_at')
        .eq('project_id', projectId)
        .eq('kind', kind);
      query = activityId === null ? query.is('activity_id', null) : query.eq('activity_id', activityId);
      const { data, error } = await query
        .order('created_at', { ascending: false })
        .order('id', { ascending: false });
      if (error) throw new Error('Não foi possível carregar os arquivos.');
      files = ((data ?? []) as AttachmentRecord[]).map(toPublic);
    }

    return Response.json({ files }, { headers });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'Não foi possível carregar os arquivos.' },
      { status: e instanceof AuthError ? e.status : 400, headers },
    );
  }
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return Response.json({ error: 'Origem não permitida.' }, { status: 403 });
  }
  if (Number(request.headers.get('content-length') || 0) > MAX_FILE_SIZE + 1024 * 1024) {
    return Response.json({ error: 'Cada arquivo pode ter até 50 MB.' }, { status: 413 });
  }
  let orphanKey: string | null = null;
  try {
    const user = await requireAuth(request);
    const form = await request.formData();
    const projectId = String(form.get('projectId') || '');
    const kind = String(form.get('kind') || '');
    const activityId = form.get('activityId') ? String(form.get('activityId')) : null;
    const id = String(form.get('uploadId') || '');
    if (kind === 'briefing' && !hasPermission(user, 'can_edit') && !hasPermission(user, 'can_manage_clients')) {
      throw new AuthError('Sem permissão para anexar ao briefing.', 403);
    }
    if (!/^[a-f\d-]{36}$/i.test(id)) throw new Error('Identificador de upload inválido.');

    const { workspace } = await readWorkspace();
    attachmentScope(workspace, projectId, kind, activityId);
    const file = form.get('file');
    if (!(file instanceof File)) throw new Error('Selecione um arquivo.');
    validateFile(file.size, file.name);

    const sb = getSupabaseAdmin();
    const store = getMemoryStore();

    let existing: AttachmentRecord | null = null;
    if (!sb) {
      existing = store.attachments.get(id) ?? null;
    } else {
      const { data } = await sb.from('attachments').select('*').eq('id', id).maybeSingle<AttachmentRecord>();
      existing = data ?? null;
    }

    if (existing) {
      if (existing.project_id !== projectId || existing.activity_id !== activityId || existing.kind !== kind) {
        throw new Error('Identificador já usado em outro anexo.');
      }
      return Response.json({ file: toPublic(existing) }, { headers });
    }

    const key = `projects/${projectId}/${kind}/${crypto.randomUUID()}`;
    const name = fileName(file.name);
    const createdAt = new Date().toISOString();
    const bytes = new Uint8Array(await file.arrayBuffer());
    await putBlob(key, bytes, 'application/octet-stream');
    orphanKey = key;

    const saved: AttachmentRecord = {
      id,
      project_id: projectId,
      activity_id: activityId,
      kind,
      name,
      size: file.size,
      mime: file.type.slice(0, 100) || 'application/octet-stream',
      object_key: key,
      created_at: createdAt,
    };

    if (!sb) {
      store.attachments.set(id, saved);
    } else {
      const { error } = await sb.from('attachments').insert(saved);
      if (error) throw new Error('Não foi possível registrar o anexo.');
    }
    orphanKey = null;

    return Response.json({ file: toPublic(saved) }, { status: 201, headers });
  } catch (e) {
    if (orphanKey) await deleteBlob(orphanKey).catch(() => {});
    return Response.json(
      { error: e instanceof Error ? e.message : 'Não foi possível anexar o arquivo.' },
      { status: e instanceof AuthError ? e.status : 400, headers },
    );
  }
}
