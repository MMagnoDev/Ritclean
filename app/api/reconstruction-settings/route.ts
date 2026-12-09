import { isAuthorizedManager } from '../../../lib/auth';
import { isBackupOwner } from '../../../lib/backups';
import { leaderSession } from '../../../lib/leadership';
import { readBusiness } from '../../../lib/business-store';
import { SALES_TEAM } from '../../../lib/commercial';

export const dynamic = 'force-dynamic';

export async function GET(r: Request) {
  if (!isBackupOwner(r) && !(await isAuthorizedManager(r)) && !(await leaderSession(r))) {
    return Response.json({ error: 'Somente proprietário ou liderança autenticada.' }, { status: 403 });
  }
  const { data } = await readBusiness('commercial');
  return Response.json(
    { salesTeam: SALES_TEAM, creditFees: data.fees, monthlyGoals: data.goals ?? {} },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
