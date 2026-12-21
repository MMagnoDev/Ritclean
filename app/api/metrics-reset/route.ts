import { isAuthorizedManager } from '../../../lib/auth';
import { resetExecutionMetrics } from '../../../lib/execution-cycle';
import { isBackupOwner, strictSameOrigin } from '../../../lib/backups';
import { leaderSession } from '../../../lib/leadership';
import { archiveWorkspace, readWorkspace, writeWorkspace } from '../../../lib/workspace-store';
import { resetTestMetrics, resetReport } from '../../../lib/metrics-reset';
import { monthlySpotlight } from '../../../lib/performance';

export const dynamic = 'force-dynamic';

const allowed = async (r: Request) => isBackupOwner(r) || (await isAuthorizedManager(r)) || !!(await leaderSession(r));

export async function GET(r: Request) {
  if (!(await allowed(r))) return Response.json({ error: 'Somente proprietário ou liderança autenticada.' }, { status: 403 });
  const c = await readWorkspace();
  return Response.json(
    {
      ...resetReport(c.workspace),
      spotlight: monthlySpotlight(c.workspace),
      executionResetAt: c.workspace.settings.executionResetAt ?? null,
      nonRafaelLogs: c.workspace.activities.flatMap((a) => a.logs.filter((l) => (l.ownerId ?? a.ownerId) !== 'rafael')).length,
      nonRafaelRunning: c.workspace.activities.filter((a) => a.ownerId !== 'rafael' && a.timer).length,
      nonRafaelOpenDays: (c.workspace.workDays ?? []).filter((d) => d.ownerId !== 'rafael' && !d.endedAt).length,
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}

export async function POST(r: Request) {
  try {
    strictSameOrigin(r);
    if (!(await allowed(r))) return Response.json({ error: 'Somente proprietário ou liderança autenticada.' }, { status: 403 });
    const b = (await r.json()) as { action?: string };
    if (!['reset-tests-2026-11-12', 'reset-execution-2026-11-24'].includes(b.action ?? '')) {
      throw new Error('Ação inválida.');
    }
    const execution = b.action === 'reset-execution-2026-11-24';
    const c = await readWorkspace();
    const w = execution ? resetExecutionMetrics(c.workspace) : resetTestMetrics(c.workspace);
    if (w === c.workspace) return Response.json(resetReport(w));

    const archiveId = (execution ? 'execution-reset-2026-11-24:' : 'metrics-reset-2026-11-12:') + c.version;
    const reason = execution
      ? 'Reset de execução autorizado; Rafael, projetos, etapas, anexos e planejamentos preservados.'
      : 'Reset solicitado pelo proprietário; preservadas 3 prévias de Rafael / 6159 segundos.';
    if (!(await writeWorkspace(w, c.version, c.workspace))) {
      return Response.json({ error: 'Dados mudaram; tente novamente.' }, { status: 409 });
    }
    await archiveWorkspace(archiveId, c.workspace, c.version, reason);
    return Response.json({ ...resetReport(w), spotlight: monthlySpotlight(w) });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : 'Falha no reset.' }, { status: 400 });
  }
}
