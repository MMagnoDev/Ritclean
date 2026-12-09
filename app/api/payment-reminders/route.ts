import { isAuthorizedManager } from '../../../lib/auth';
import { isBackupOwner } from '../../../lib/backups';
import { leaderSession } from '../../../lib/leadership';
import { readBusiness } from '../../../lib/business-store';
import { paymentAlerts } from '../../../lib/payments';
import { dateKey } from '../../../lib/model';

export const dynamic = 'force-dynamic';

export async function GET(r: Request) {
  if (!isBackupOwner(r) && !(await isAuthorizedManager(r)) && !(await leaderSession(r))) {
    return Response.json({ error: 'Somente a conta proprietária ou liderança autenticada.' }, { status: 403 });
  }
  try {
    const { data } = await readBusiness('payments');
    return Response.json(
      {
        today: dateKey(),
        timezone: 'America/Sao_Paulo',
        alerts: paymentAlerts(data),
        pendingSetup: data.bills
          .filter((b) => b.active && (b.amountCents === null || !(b.recurrence === 'once' ? b.dueDate : b.dueDay)))
          .map((b) => b.name),
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch {
    return Response.json({ error: 'Não foi possível conferir os pagamentos.' }, { status: 503 });
  }
}
