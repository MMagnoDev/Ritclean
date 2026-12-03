import { type Workspace, type Command, uid } from './model';
import { requiresCompletionFile } from './attachments';
import { getMemoryStore, type AttachmentRecord } from './memory-store';
import { getBlob, getSupabaseAdmin } from './supabase';

export class AttachmentRequiredError extends Error {
  activityId: string;
  constructor(activityId: string) {
    super(
      'Anexe pelo menos um arquivo do material na aba Arquivos desta etapa antes de concluir ou encaminhar a entrega. Arquivos do briefing e de outras etapas não substituem este anexo.',
    );
    this.activityId = activityId;
  }
}

export async function completionAttachment(w: Workspace, c: Command) {
  if (!requiresCompletionFile(c)) return null;
  const a = w.activities.find((a) => a.id === c.id && !a.deleted);
  if (!a) throw new Error('Card indisponível. Atualize o painel.');

  const sb = getSupabaseAdmin();
  let files: AttachmentRecord[];
  if (!sb) {
    files = Array.from(getMemoryStore().attachments.values())
      .filter((f) => f.project_id === a.projectId && f.activity_id === a.id && f.kind === 'deliverable' && f.size > 0)
      .sort((x, y) => y.created_at.localeCompare(x.created_at) || y.id.localeCompare(x.id));
  } else {
    const { data } = await sb
      .from('attachments')
      .select('id, project_id, activity_id, kind, name, size, mime, object_key, created_at')
      .eq('project_id', a.projectId)
      .eq('activity_id', a.id)
      .eq('kind', 'deliverable')
      .gt('size', 0)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });
    files = (data ?? []) as AttachmentRecord[];
  }

  for (const file of files) {
    const object = await getBlob(file.object_key);
    if (object && object.bytes.byteLength === Number(file.size)) {
      return { id: file.id, name: file.name, activityId: a.id };
    }
  }
  throw new AttachmentRequiredError(a.id);
}

export function recordCompletionAttachment(
  w: Workspace,
  proof: Awaited<ReturnType<typeof completionAttachment>>,
  c: Command,
) {
  if (!proof) return;
  const a = w.activities.find((a) => a.id === proof.activityId)!;
  const delivery = a.deliveries?.at(-1);
  if (
    delivery &&
    (['ready', 'submit'].includes(c.type) ||
      (c.type === 'moveCard' && ['ready', 'review'].includes(String(c.destination))))
  ) {
    delivery.attachmentIds = [...new Set([...(delivery.attachmentIds ?? []), proof.id])];
  }
  w.events.push({
    id: uid(),
    activityId: a.id,
    at: new Date().toISOString(),
    text: `Arquivo verificado para concluir ou encaminhar a entrega: ${proof.name}. Disponível na aba Arquivos desta etapa.`,
    attachments: [{ id: proof.id, name: proof.name }],
  });
}
