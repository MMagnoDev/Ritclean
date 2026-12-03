import { AuthError, requireAuth } from '../../../../lib/auth';
import { readBusiness } from '../../../../lib/business-store';
import { commercialSpreadsheet } from '../../../../lib/commercial-spreadsheet';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie', 'X-Content-Type-Options': 'nosniff' };

export async function GET(request: Request) {
  try {
    await requireAuth(request);
    const month = new URL(request.url).searchParams.get('mes');
    if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return Response.json({ error: 'Selecione um mês válido.' }, { status: 400, headers });
    }
    const { data } = await readBusiness('commercial');
    const file = await commercialSpreadsheet(data, month);
    return new Response(file, {
      headers: {
        ...headers,
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="RitClean-Comercial-' + month + '.xlsx"',
      },
    });
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: e.status, headers });
    return Response.json({ error: 'Não foi possível baixar a planilha. Tente novamente.' }, { status: 503, headers });
  }
}
