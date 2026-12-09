import { isAuthorizedManager } from '../../../../lib/auth';
import { isBackupOwner, strictSameOrigin } from '../../../../lib/backups';
import { leaderSession } from '../../../../lib/leadership';
import { readWorkspace } from '../../../../lib/workspace-store';
import { createEmployeePins, employeePinStatus, pinPeople } from '../../../../lib/employee-pins';
import { PinError } from '../../../../lib/deletion-security';

export const dynamic = 'force-dynamic';

export async function POST(r: Request) {
  const headers = { 'Cache-Control': 'private, no-store' };
  try {
    strictSameOrigin(r);
    if (!isBackupOwner(r) && !(await isAuthorizedManager(r)) && !(await leaderSession(r))) {
      throw new PinError('Somente proprietário ou liderança autenticada.', 403);
    }
    const b = (await r.json()) as { action?: string };
    if (b.action !== 'create-missing') throw new PinError('Ação inválida.');
    const people = pinPeople((await readWorkspace()).workspace);
    const created = await createEmployeePins(people);
    return Response.json({ created, people: await employeePinStatus(people) }, { headers });
  } catch (e) {
    return Response.json(
      { error: e instanceof PinError ? e.message : e instanceof Error ? e.message : 'Não foi possível criar os PINs.' },
      { status: e instanceof PinError ? e.status : 403, headers },
    );
  }
}
