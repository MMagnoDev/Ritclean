import { AuthError, requireAuth, requirePermission } from '../../../../lib/auth';
import { readWorkspace, writeWorkspace } from '../../../../lib/workspace-store';
import { attachmentScope } from '../../../../lib/attachments';
import { getMemoryStore, type AttachmentRecord } from '../../../../lib/memory-store';
import { deleteBlob, getBlob, getSupabaseAdmin } from '../../../../lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireAuth(request);
    const { id } = await context.params;
    const { workspace } = await readWorkspace();
    const sb = getSupabaseAdmin();

    let file: AttachmentRecord | null = null;
    if (!sb) {
      file = getMemoryStore().attachments.get(id) ?? null;
    } else {
      const { data } = await sb.from('attachments').select('*').eq('id', id).maybeSingle<AttachmentRecord>();
      file = data ?? null;
    }

    if (!file) return new Response('Arquivo não encontrado.', { status: 404 });
    attachmentScope(workspace, file.project_id, file.kind, file.activity_id);
    const object = await getBlob(file.object_key);
    if (!object) return new Response('Arquivo indisponível.', { status: 404 });
    const encoded = encodeURIComponent(file.name).replace(
      /['()*]/g,
      (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase(),
    );
    return new Response(new Uint8Array(object.bytes), {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="arquivo"; filename*=UTF-8''${encoded}`,
        'Content-Length': String(object.bytes.byteLength),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "sandbox; default-src 'none'",
      },
    });
  } catch (e) {
    if (e instanceof AuthError) return new Response(e.message, { status: e.status });
    return new Response('Não foi possível baixar o arquivo.', { status: 503 });
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return new Response(null, { status: 403 });
  }
  try {
    const user = await requirePermission(request, 'can_delete');
    const { uid } = await import('../../../../lib/model');
    const { id } = await context.params;
    const { workspace, version } = await readWorkspace();
    const sb = getSupabaseAdmin();
    const store = getMemoryStore();

    let file: AttachmentRecord | null = null;
    if (!sb) {
      file = store.attachments.get(id) ?? null;
    } else {
      const { data: f } = await sb.from('attachments').select('*').eq('id', id).maybeSingle<AttachmentRecord>();
      file = f ?? null;
    }
    if (!file) return Response.json({ error: 'Arquivo não encontrado.' }, { status: 404 });

    const operation = uid();
    const at = new Date().toISOString();
    const nextWorkspace = structuredClone(workspace);
    nextWorkspace.events.push({
      id: operation,
      activityId: file.activity_id ?? nextWorkspace.activities.find((a) => a.projectId === file.project_id)?.id ?? file.project_id,
      at,
      text: `Anexo ${file.name} excluído por ${user.name}.`,
      actorId: user.id,
    });
    if (!(await writeWorkspace(nextWorkspace, version, workspace))) {
      return Response.json({ error: 'O projeto mudou. Atualize e tente novamente.' }, { status: 409 });
    }

    if (!sb) {
      store.removedAttachments.push({
        id,
        operation,
        metadata: JSON.stringify(file),
        removed_at: at,
        removed_by: user.name,
      });
      store.attachments.delete(id);
    } else {
      await sb.from('removed_attachments').insert({
        id,
        operation,
        metadata: file,
        removed_at: at,
        removed_by: user.name,
      });
      await sb.from('attachments').delete().eq('id', id);
    }

    await deleteBlob(file.object_key);
    return Response.json({ deleted: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'Não foi possível excluir.' },
      { status: e instanceof AuthError ? e.status : 403 },
    );
  }
}
