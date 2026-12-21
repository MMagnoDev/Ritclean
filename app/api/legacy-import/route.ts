import { isAuthorizedManager } from '../../../lib/auth';
import { isBackupOwner, strictSameOrigin } from '../../../lib/backups';
import { leaderSession } from '../../../lib/leadership';
import { readWorkspace, writeWorkspace } from '../../../lib/workspace-store';
import { readBusiness, writeBusiness } from '../../../lib/business-store';
import { legacyPlan, legacyRefund } from '../../../lib/legacy-import';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };

export async function POST(r: Request) {
  try {
    strictSameOrigin(r);
    if (!isBackupOwner(r) && !(await isAuthorizedManager(r)) && !(await leaderSession(r))) {
      return Response.json({ error: 'Somente proprietário ou liderança autenticada.' }, { status: 403, headers });
    }
    const b = (await r.json()) as Record<string, unknown>;
    if (b.mode !== 'preview' && b.mode !== 'commit') {
      throw new Error('Selecione prévia ou confirmação do lote.');
    }
    if (b.kind === 'clients') {
      const current = await readWorkspace();
      if (b.version !== current.version) {
        return Response.json({ error: 'O painel mudou. Confira novamente.', version: current.version }, { status: 409, headers });
      }
      const plan = legacyPlan(current.workspace, b.agency, b.items);
      const out = { created: plan.created, duplicates: plan.duplicates };
      if (b.mode === 'preview' || !plan.created.length) {
        return Response.json({ ...out, committed: false, version: current.version }, { headers });
      }
      if (!(await writeWorkspace(plan.workspace, current.version, current.workspace))) {
        return Response.json({ error: 'Outra atualização aconteceu. Confira novamente.' }, { status: 409, headers });
      }
      return Response.json({ ...out, committed: true, version: current.version + 1 }, { headers });
    }
    if (b.kind === 'refund') {
      const current = await readBusiness('payments');
      const plan = legacyRefund(current.data, b);
      const out = { created: plan.created, existing: plan.existing };
      if (b.mode === 'preview' || !plan.created) {
        return Response.json({ ...out, committed: false, version: current.version }, { headers });
      }
      if (b.version !== current.version) {
        return Response.json({ error: 'A agenda mudou. Confira novamente.', version: current.version }, { status: 409, headers });
      }
      if (!(await writeBusiness('payments', plan.data, current.version))) {
        return Response.json({ error: 'Outra atualização aconteceu. Confira novamente.' }, { status: 409, headers });
      }
      return Response.json({ ...out, committed: true, version: current.version + 1 }, { headers });
    }
    throw new Error('Tipo de importação inválido.');
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : 'Falha na importação.' }, { status: 400, headers });
  }
}
