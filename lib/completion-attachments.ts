import { type Workspace, type Command, uid } from './model';
import { requiresCompletionFile } from './attachments';
import { getMemoryStore, type AttachmentRecord } from './memory-store';
import { getBlob, getSupabaseAdmin } from './supabase';

export class AttachmentRequiredError extends Error {
  activityId: string;
  constructor(activityId: string) {
    super(
      'Informe o link do Google Drive do material concluído ou clique em "Não se aplica" antes de concluir ou encaminhar a entrega.',
    );
    this.activityId = activityId;
  }
}

export type CompletionProof =
  | { kind: 'link'; url: string; activityId: string }
  | { kind: 'not_applicable'; activityId: string }
  | { kind: 'existing'; activityId: string }
  | { kind: 'file'; id: string; name: string; activityId: string };

function validDeliveryUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2000) {
    throw new Error('Informe um link válido (até 2.000 caracteres) ou selecione "Não se aplica".');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Link inválido. Informe uma URL completa começando com https:// ou http://.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Link inválido. Use um endereço http:// ou https:// (ex.: Google Drive).');
  }
  return trimmed;
}

export async function completionAttachment(w: Workspace, c: Command): Promise<CompletionProof | null> {
  if (!requiresCompletionFile(c)) return null;
  const a = w.activities.find((a) => a.id === c.id && !a.deleted);
  if (!a) throw new Error('Card indisponível. Atualize o painel.');

  if (c.deliveryLinkNotApplicable === true) {
    return { kind: 'not_applicable', activityId: a.id };
  }
  if (typeof c.deliveryLink === 'string' && c.deliveryLink.trim()) {
    return { kind: 'link', url: validDeliveryUrl(c.deliveryLink), activityId: a.id };
  }

  const latestDelivery = a.deliveries?.at(-1);
  if (
    a.completionLink ||
    a.completionLinkNotApplicable ||
    latestDelivery?.deliveryLink ||
    latestDelivery?.deliveryLinkNotApplicable
  ) {
    return { kind: 'existing', activityId: a.id };
  }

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
      return { kind: 'file', id: file.id, name: file.name, activityId: a.id };
    }
  }
  throw new AttachmentRequiredError(a.id);
}

export function recordCompletionAttachment(
  w: Workspace,
  proof: Awaited<ReturnType<typeof completionAttachment>>,
  c: Command,
) {
  if (!proof || proof.kind === 'existing') return;
  const a = w.activities.find((a) => a.id === proof.activityId)!;
  const delivery = a.deliveries?.at(-1);
  const attachToDelivery =
    delivery &&
    (['ready', 'submit'].includes(c.type) ||
      (c.type === 'moveCard' && ['ready', 'review'].includes(String(c.destination))));

  if (proof.kind === 'link') {
    a.completionLink = proof.url;
    delete a.completionLinkNotApplicable;
    if (attachToDelivery) {
      delivery.deliveryLink = proof.url;
      delete delivery.deliveryLinkNotApplicable;
    }
    w.events.push({
      id: uid(),
      activityId: a.id,
      at: new Date().toISOString(),
      text: `Link da entrega registrado (Google Drive): ${proof.url}`,
    });
    return;
  }

  if (proof.kind === 'not_applicable') {
    a.completionLinkNotApplicable = true;
    delete a.completionLink;
    if (attachToDelivery) {
      delivery.deliveryLinkNotApplicable = true;
      delete delivery.deliveryLink;
    }
    w.events.push({
      id: uid(),
      activityId: a.id,
      at: new Date().toISOString(),
      text: 'Entrega concluída com "Não se aplica" (sem link de arquivo).',
    });
    return;
  }

  if (attachToDelivery) {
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
