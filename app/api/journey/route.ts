import { timingSafeEqual } from 'node:crypto';
import { isAuthorizedManager } from '../../../lib/auth';
import { journeyFeed, sheets } from '../../../lib/journey-feed';
import { readBusiness } from '../../../lib/business-store';
import { notifyJourney } from '../../../lib/journey-bridge';
import { getMemoryStore } from '../../../lib/memory-store';
import { getSupabaseAdmin } from '../../../lib/supabase';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };

function phone(v: string) {
  const n = v.replace(/\D/g, '');
  const local = n.length > 11 && n.startsWith('55') ? n.slice(2) : n;
  return local.length === 11 && local[2] === '9' ? local.slice(0, 2) + local.slice(3) : local;
}

function hasValidJourneySecret(r: Request): boolean {
  const secret = process.env.JOURNEY_SHARED_SECRET;
  const auth = r.headers.get('authorization');
  if (!secret || !auth?.startsWith('Bearer ')) return false;
  const token = auth.slice(7);
  const a = Buffer.from(token);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(r: Request) {
  if (!hasValidJourneySecret(r) && !(await isAuthorizedManager(r))) {
    return Response.json({ error: 'Acesso não autorizado.' }, { status: 401, headers });
  }
  return Response.json(await journeyFeed(), { headers });
}

export async function POST(r: Request) {
  const validSecret = hasValidJourneySecret(r);
  if (!validSecret) {
    const origin = r.headers.get('origin');
    if (!origin || origin !== new URL(r.url).origin) {
      return Response.json({ error: 'Origem inválida.' }, { status: 403, headers });
    }
    if (!(await isAuthorizedManager(r))) {
      return Response.json({ error: 'Acesso não autorizado.' }, { status: 401, headers });
    }
  }
  try {
    const b = (await r.json()) as Record<string, unknown>;
    if (b.action === 'sync') return Response.json(await notifyJourney(), { headers });
    if (b.action !== 'briefing' && b.action !== 'materials') throw Error('Ação inválida.');
    const { data } = await readBusiness('commercial');
    const sale = data.sales.find((s) => s.id === b.saleId);
    if (!sale) throw Error('Venda não encontrada.');
    const sb = getSupabaseAdmin();
    const store = getMemoryStore();

    if (b.action === 'materials') {
      const url = typeof b.url === 'string' ? b.url : '';
      if (!/^https:\/\/drive\.google\.com\/drive\/folders\/[\w-]+$/.test(url)) {
        throw Error('Pasta do Drive inválida.');
      }
      const key = 'journey_materials:' + sale.id;
      const payload = { url, at: new Date().toISOString() };
      if (!sb) {
        const existing = store.business.get(key);
        store.business.set(key, {
          data: payload,
          version: (existing?.version ?? 0) + 1,
        });
      } else {
        await sb.from('business_records').upsert(
          { id: key, data: payload, version: 1, updated_at: new Date().toISOString() },
          { onConflict: 'id' },
        );
      }
      return Response.json({ ok: true, notified: await notifyJourney() }, { headers });
    }

    const submittedAt = typeof b.submittedAt === 'string' ? b.submittedAt : '';
    const phoneInput = typeof b.phone === 'string' ? b.phone : '';
    if (
      b.spreadsheetId !== sheets[sale.agency] ||
      !Number.isInteger(b.row) ||
      (b.row as number) < 2 ||
      !/^\d{4}-\d\d-\d\dT/.test(submittedAt) ||
      isNaN(Date.parse(submittedAt)) ||
      Date.parse(submittedAt) > Date.now() + 60000 ||
      phone(phoneInput) !== phone(sale.phone) ||
      phone(sale.phone).length < 10
    ) {
      throw Error('A resposta não corresponde ao contato, empresa ou fonte da venda.');
    }

    const key = 'journey_briefing:' + sale.id;
    const receipt = {
      saleId: sale.id,
      submittedAt,
      spreadsheetId: b.spreadsheetId as string,
      sheet: 'Respostas ao formulário 1',
      row: b.row as number,
      brand: String(b.brand || '').slice(0, 200),
      recordedAt: new Date().toISOString(),
    };
    let oldData: { submittedAt?: string; row?: number } | null = null;
    if (!sb) {
      oldData = (store.business.get(key)?.data as { submittedAt?: string; row?: number } | undefined) ?? null;
    } else {
      const { data: row } = await sb
        .from('business_records')
        .select('data')
        .eq('id', key)
        .maybeSingle<{ data: { submittedAt?: string; row?: number } }>();
      oldData = row?.data ?? null;
    }
    if (oldData) {
      if (oldData.submittedAt !== receipt.submittedAt || oldData.row !== receipt.row) {
        return Response.json(
          { error: 'Briefing já vinculado. Uma troca exige conferência da equipe.' },
          { status: 409 },
        );
      }
    } else if (!sb) {
      store.business.set(key, { data: receipt, version: 1 });
    } else {
      await sb.from('business_records').upsert(
        { id: key, data: receipt, version: 1, updated_at: new Date().toISOString() },
        { onConflict: 'id', ignoreDuplicates: true },
      );
    }
    const notified = await notifyJourney();
    return Response.json({ ok: true, receipt, notified }, { headers });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : 'Falha na integração.' }, { status: 400, headers });
  }
}
