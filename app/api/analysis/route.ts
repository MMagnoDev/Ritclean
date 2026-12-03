import { AuthError, isManager, requireAuth } from '../../../lib/auth';
import { readWorkspace } from '../../../lib/workspace-store';
import { analysisFilters, analysisCSV } from '../../../lib/time-analysis';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };
  try {
    const user = await requireAuth(request);
    if (!isManager(user)) throw new AuthError('Apenas CEO ou supervisores autorizados podem exportar.', 403);
    const { workspace: w } = await readWorkspace();
    const q = new URL(request.url).searchParams;
    const { from, to, person } = analysisFilters(q.get('from'), q.get('to'), q.get('person'), w);
    return new Response(analysisCSV(w, from, to, person, q.get('detail') === 'true'), {
      headers: {
        ...headers,
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="ritclean-${q.get('detail') === 'true' ? 'cronograma' : 'analise'}-${from}-${to}.csv"`,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'Não foi possível exportar.' },
      { status: e instanceof AuthError ? e.status : 400, headers },
    );
  }
}
