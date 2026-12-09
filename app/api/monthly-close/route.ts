import { isAuthorizedManager } from '../../../lib/auth';
import { closeDueMonths, listMonthSnapshots } from '../../../lib/monthly-history-store';
import { strictSameOrigin, isBackupOwner } from '../../../lib/backups';
import { leaderSession } from '../../../lib/leadership';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };

export async function POST(r: Request) {
  try {
    strictSameOrigin(r);
    if (!isBackupOwner(r) && !(await isAuthorizedManager(r)) && !(await leaderSession(r))) {
      throw new Error('Somente a conta proprietária ou liderança autenticada pode fechar o mês.');
    }
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : 'Acesso negado.' }, { status: 403, headers });
  }
  try {
    const body = (await r.json()) as Record<string, unknown>;
    if (Object.keys(body).some((k) => k !== 'action') || !['reconcile', 'status'].includes(String(body.action))) {
      throw new Error('Ação inválida.');
    }
    return Response.json(body.action === 'status' ? await listMonthSnapshots() : await closeDueMonths(), { headers });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'Não foi possível confirmar o fechamento.' },
      { status: 400, headers },
    );
  }
}
