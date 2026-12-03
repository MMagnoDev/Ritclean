import { uid, type Command, type Workspace } from './model';
import { requiresApprovedLogo } from './approved-logo';
import { getMemoryStore, type AttachmentRecord } from './memory-store';
import { getBlob, getSupabaseAdmin } from './supabase';

export class ApprovedLogoRequiredError extends Error {
  constructor(
    message = 'Anexe ou selecione o logo aprovado pelo cliente e confirme a aprovação antes de mudar de etapa ou finalizar o projeto.',
  ) {
    super(message);
  }
}

export async function approvedLogoAttachment(w: Workspace, c: Command) {
  if (!requiresApprovedLogo(w, c)) return null;
  const a = w.activities.find((a) => a.id === c.id && !a.deleted)!;
  if (typeof c.approvedLogoId !== 'string' || !c.approvedLogoId || c.logoApprovedConfirmed !== true) {
    throw new ApprovedLogoRequiredError();
  }

  const sb = getSupabaseAdmin();
  let file: AttachmentRecord | null = null;
  if (!sb) {
    file = getMemoryStore().attachments.get(c.approvedLogoId) ?? null;
  } else {
    const { data } = await sb
      .from('attachments')
      .select('id, project_id, activity_id, kind, name, size, mime, object_key, created_at')
      .eq('id', c.approvedLogoId)
      .maybeSingle<AttachmentRecord>();
    file = data ?? null;
  }

  if (
    !file ||
    file.project_id !== a.projectId ||
    file.kind !== 'deliverable' ||
    file.size <= 0 ||
    !file.activity_id ||
    !w.activities.some((t) => t.id === file.activity_id && t.projectId === a.projectId && !t.deleted)
  ) {
    throw new ApprovedLogoRequiredError(
      'O logo selecionado não está disponível nos arquivos deste cliente. Anexe o arquivo aprovado e tente novamente.',
    );
  }
  const object = await getBlob(file.object_key);
  if (!object || object.bytes.byteLength !== Number(file.size)) {
    throw new ApprovedLogoRequiredError(
      'O arquivo do logo está ausente ou incompleto. Anexe novamente antes de mudar de etapa.',
    );
  }
  return { id: file.id, name: file.name, activityId: file.activity_id, projectId: a.projectId, sourceId: a.id };
}

export function recordApprovedLogo(
  w: Workspace,
  proof: Awaited<ReturnType<typeof approvedLogoAttachment>>,
  by: string,
  at: string,
) {
  if (!proof) return;
  w.projects.find((p) => p.id === proof.projectId)!.approvedLogo = {
    id: proof.id,
    name: proof.name,
    activityId: proof.activityId,
    confirmedAt: at,
    confirmedBy: by,
  };
  w.events.push({
    id: uid(),
    activityId: proof.sourceId,
    at,
    text: `Logo aprovado pelo cliente confirmado por ${by} para a movimentação: ${proof.name}.`,
    attachments: [{ id: proof.id, name: proof.name }],
  });
}
