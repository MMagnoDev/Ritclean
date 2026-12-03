import { AuthError, requirePermission } from '../../../lib/auth';
import { readBusiness, writeBusiness } from '../../../lib/business-store';
import { paymentCommand, paymentAlerts } from '../../../lib/payments';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };

const fail = (e: unknown) =>
  Response.json(
    { error: e instanceof Error ? e.message : 'Falha ao acessar a agenda.' },
    { status: e instanceof AuthError ? e.status : 400, headers },
  );

export async function GET(r: Request) {
  try {
    await requirePermission(r, 'can_view_financial');
    const current = await readBusiness('payments');
    return Response.json({ ...current, alerts: paymentAlerts(current.data) }, { headers });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(r: Request) {
  try {
    const origin = r.headers.get('origin');
    if (!origin || origin !== new URL(r.url).origin) {
      return Response.json({ error: 'Origem não permitida.' }, { status: 403, headers });
    }
    const user = await requirePermission(r, 'can_view_financial');
    const b = (await r.json()) as { version: number; command: Record<string, unknown> };
    const current = await readBusiness('payments');
    if (b.version !== current.version) {
      return Response.json({ error: 'A agenda mudou. Recarregue antes de salvar.' }, { status: 409, headers });
    }
    const data = paymentCommand(current.data, b.command, user.name);
    if (!(await writeBusiness('payments', data, current.version))) {
      return Response.json({ error: 'Outra alteração ocorreu. Recarregue.' }, { status: 409, headers });
    }
    return Response.json({ data, version: current.version + 1, alerts: paymentAlerts(data) }, { headers });
  } catch (e) {
    return fail(e);
  }
}
