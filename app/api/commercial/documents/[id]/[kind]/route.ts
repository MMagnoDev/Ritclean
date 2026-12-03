import { AuthError, requireAuth } from '../../../../../../lib/auth';
import { readBusiness } from '../../../../../../lib/business-store';
import { getBlob } from '../../../../../../lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(r: Request, context: { params: Promise<{ id: string; kind: string }> }) {
  try {
    await requireAuth(r);
    const { id, kind } = await context.params;
    if (kind !== 'contract' && kind !== 'receipt' && kind !== 'creditReceipt') {
      return new Response('Documento inválido.', { status: 400 });
    }
    const { data } = await readBusiness('commercial');
    const file = data.sales.find((s) => s.id === id)?.documents?.[kind];
    if (!file) return new Response('Documento não encontrado.', { status: 404 });
    const object = await getBlob(file.key);
    if (!object) return new Response('Arquivo indisponível.', { status: 404 });
    const name = encodeURIComponent(file.name).replace(
      /['()*]/g,
      (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase(),
    );
    return new Response(new Uint8Array(object.bytes), {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="documento"; filename*=UTF-8''${name}`,
        'Content-Length': String(object.bytes.byteLength),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "sandbox; default-src 'none'",
      },
    });
  } catch (e) {
    if (e instanceof AuthError) return new Response(e.message, { status: e.status });
    return new Response('Não foi possível baixar o documento.', { status: 503 });
  }
}
