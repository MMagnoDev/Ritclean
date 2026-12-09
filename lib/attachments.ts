import type { Workspace, Command } from './model';
export const MAX_FILE_SIZE = 50 * 1024 * 1024;
export type Attachment = { id: string; project_id: string; activity_id: string | null; kind: 'briefing' | 'deliverable'; name: string; size: number; mime: string; created_at: string };
export function attachmentScope(w: Workspace, projectId: string, kind: string, activityId: string | null) {
  if (!w.projects.some(p => p.id === projectId)) throw new Error('Cliente não encontrado.');
  if (kind !== 'briefing' && kind !== 'deliverable') throw new Error('Tipo de anexo inválido.');
  if (kind === 'briefing' && activityId) throw new Error('O briefing pertence ao cliente.');
  if (kind === 'deliverable' && !w.activities.some(a => a.id === activityId && a.projectId === projectId && !a.deleted)) throw new Error('A etapa não pertence a este cliente.');
}
export function validateFile(size: number, name: string) {
  if (!name.trim()) throw new Error('Arquivo sem nome.');
  if (size <= 0) throw new Error('O arquivo está vazio.');
  if (size > MAX_FILE_SIZE) throw new Error('Cada arquivo pode ter até 50 MB.');
}
export function fileName(name: string) { return name.split(/[\\/]/).at(-1)!.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 200).trim() || 'arquivo'; }
export function fileSize(bytes: number) { return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.ceil(bytes / 1024))} KB`; }

// Transport and legacy approval paths must obey the same rule as Concluir.
export function requiresCompletionFile(c: Command) {
  return ['ready', 'submit', 'approve'].includes(c.type)
    || (c.type === 'nextStep' && c.result === 'approved')
    || (c.type === 'moveCard' && (['ready', 'review', 'finished'].includes(String(c.destination)) || c.result === 'approved'));
}


