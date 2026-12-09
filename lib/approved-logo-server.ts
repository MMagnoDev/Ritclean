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

export type ApprovedLogoProof =
  | { kind: 'file'; id: string; name: string; activityId: string; projectId: string; sourceId: string }
  | { kind: 'link'; url: string; activityId: string; projectId: string; sourceId: string }
  | { kind: 'not_applicable'; activityId: string; projectId: string; sourceId: string };

export async function approvedLogoAttachment(w: Workspace, c: Command): Promise<ApprovedLogoProof | null> {
  if (!requiresApprovedLogo(w, c)) return null;
  const a = w.activities.find((a) => a.id === c.id && !a.deleted)!;
  if (c.logoApprovedConfirmed !== true) {
    throw new ApprovedLogoRequiredError();
  }

  if (c.approvedLogoNotApplicable === true) {
    return { kind: 'not_applicable', activityId: a.id, projectId: a.projectId, sourceId: a.id };
  }

  if (typeof c.approvedLogoLink === 'string' && c.approvedLogoLink.trim()) {
    const raw = c.approvedLogoLink.trim();
    if (raw.length > 2000) {
      throw new ApprovedLogoRequiredError('O link do logo deve ter até 2.000 caracteres.');
    }
    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      throw new ApprovedLogoRequiredError('Link do logo inválido. Informe uma URL começando com https:// ou http://.');
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new ApprovedLogoRequiredError('Link do logo inválido. Use https:// ou http://.');
    }
    return { kind: 'link', url: raw, activityId: a.id, projectId: a.projectId, sourceId: a.id };
  }

  if (typeof c.approvedLogoId !== 'string' || !c.approvedLogoId) {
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
      'O logo selecionado não está disponível nos arquivos deste cliente. Informe o link do Google Drive ou anexe o arquivo aprovado.',
    );
  }
  const object = await getBlob(file.object_key);
  if (!object || object.bytes.byteLength !== Number(file.size)) {
    throw new ApprovedLogoRequiredError(
      'O arquivo do logo está ausente ou incompleto. Informe o link do Google Drive ou anexe novamente.',
    );
  }
  return { kind: 'file', id: file.id, name: file.name, activityId: file.activity_id, projectId: a.projectId, sourceId: a.id };
}

export function recordApprovedLogo(
  w: Workspace,
  proof: Awaited<ReturnType<typeof approvedLogoAttachment>>,
  by: string,
  at: string,
) {
  if (!proof) return;
  const project = w.projects.find((p) => p.id === proof.projectId)!;
  if (proof.kind === 'not_applicable') {
    project.approvedLogo = {
      id: 'not-applicable',
      name: 'Não se aplica',
      notApplicable: true,
      activityId: proof.activityId,
      confirmedAt: at,
      confirmedBy: by,
    };
    w.events.push({
      id: uid(),
      activityId: proof.sourceId,
      at,
      text: `Logo aprovado marcado como "Não se aplica" por ${by}.`,
    });
    return;
  }
  if (proof.kind === 'link') {
    project.approvedLogo = {
      id: 'link',
      name: 'Link do Google Drive',
      url: proof.url,
      activityId: proof.activityId,
      confirmedAt: at,
      confirmedBy: by,
    };
    w.events.push({
      id: uid(),
      activityId: proof.sourceId,
      at,
      text: `Logo aprovado pelo cliente confirmado por ${by} via link: ${proof.url}`,
    });
    return;
  }
  project.approvedLogo = {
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
