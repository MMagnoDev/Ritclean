import { notifyJourney, withJourneyLinks } from '../../../lib/journey-bridge';
import { trackPlanChanges } from '../../../lib/day-plan';
import { readBusiness, writeBusiness } from '../../../lib/business-store';
import { commercialCommand, saleRequiresDocuments, saleDocumentKinds, saleDocumentLabel, SALES_TEAM } from '../../../lib/commercial';
import { saleDocuments, verifySaleDocuments, MAX_SALE_FILE } from '../../../lib/commercial-documents';
import { prepareSaleHandoff } from '../../../lib/commercial-handoff';
import { readWorkspace, writeWorkspace } from '../../../lib/workspace-store';
import { getMemoryStore, type AttachmentRecord } from '../../../lib/memory-store';
import { deleteBlob, getSupabaseAdmin } from '../../../lib/supabase';
import { AuthError, hasPermission, requireAuth } from '../../../lib/auth';
import { dateKey } from '../../../lib/model';
import { ensureClientDriveFolder } from '../../../lib/google-drive';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };

export async function GET(request: Request) {
  try {
    await requireAuth(request);
    const record = await readBusiness('commercial');
    return Response.json({ ...record, data: await withJourneyLinks(record.data), team: SALES_TEAM }, { headers });
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: e.status, headers });
    return Response.json({ error: 'Não foi possível carregar o comercial.' }, { status: 503, headers });
  }
}

export async function POST(r: Request) {
  const keys: string[] = [];
  let committed = false;
  try {
    const origin = r.headers.get('origin');
    if (!origin || origin !== new URL(r.url).origin) {
      return Response.json({ error: 'Origem não permitida.' }, { status: 403, headers });
    }
    const user = await requireAuth(r);
    if (!hasPermission(user, 'can_manage_clients') && !hasPermission(user, 'can_edit')) {
      throw new AuthError('Você não tem permissão para editar o comercial. Solicite ao CEO.', 403);
    }
    if (Number(r.headers.get('content-length') ?? 0) > MAX_SALE_FILE * 3 + 1024 * 1024) {
      return Response.json({ error: 'Envie até 20 MB por documento.' }, { status: 413, headers });
    }
    const form = r.headers.get('content-type')?.includes('multipart/form-data') ? await r.formData() : null;
    const b = (form ? JSON.parse(String(form.get('payload'))) : await r.json()) as {
      version: number;
      command: Record<string, unknown>;
    };
    if (!b.command || typeof b.command.type !== 'string') throw new Error('Ação inválida.');
    const current = await readBusiness('commercial');
    if (b.version !== current.version) {
      return Response.json(
        { error: 'O comercial foi atualizado. Recarregue e confira antes de salvar.' },
        { status: 409, headers },
      );
    }
    const old = current.data.sales.find((s) => s.id === b.command.id);
    if (b.command.type === 'saveSale' && old && user.role !== 'ceo') {
      throw new AuthError('Apenas a liderança pode editar o card do cliente.', 403);
    }
    if (b.command.type === 'deleteSale' && user.role !== 'ceo') {
      throw new AuthError('Apenas os líderes autorizados podem excluir cards.', 403);
    }
    const documentsOnly = b.command.type === 'attachSaleDocuments';
    const handoff = b.command.type === 'handoffSale';

    if (handoff) {
      if (!old) throw new Error('Venda não encontrada.');
      await verifySaleDocuments(old.documents, saleRequiresDocuments(old));
      const workspace = await readWorkspace();
      const by = user.name;
      const prepared = prepareSaleHandoff(workspace.workspace, old, b.command, by);
      trackPlanChanges(workspace.workspace, prepared.workspace, new Date().toISOString(), { type: 'handoffSale' }, by);
      const data = structuredClone(current.data);
      const sale = data.sales.find((s) => s.id === old.id)!;
      if (!sale.driveFolderUrl) {
        const drive = await ensureClientDriveFolder(sale.client, sale.agency);
        if (drive) {
          sale.driveFolderId = drive.folderId;
          sale.driveFolderUrl = drive.folderUrl;
          const proj = prepared.workspace.projects.find((p) => p.id === prepared.projectId);
          if (proj) {
            proj.driveFolderId = drive.folderId;
            proj.driveFolderUrl = drive.folderUrl;
          }
        }
      }
      sale.projectId = prepared.projectId;
      sale.handoff = { at: new Date().toISOString(), by };

      const okBusiness = await writeBusiness('commercial', data, current.version);
      if (!okBusiness) {
        return Response.json(
          { error: 'O painel mudou durante o encaminhamento. Atualize e tente novamente.' },
          { status: 409, headers },
        );
      }
      const okWorkspace = await writeWorkspace(prepared.workspace, workspace.version, workspace.workspace).catch(() => false);
      if (!okWorkspace) {
        await writeBusiness('commercial', current.data, current.version + 1);
        return Response.json(
          { error: 'O painel mudou durante o encaminhamento. Atualize e tente novamente.' },
          { status: 409, headers },
        );
      }
      const sb = getSupabaseAdmin();
      const store = getMemoryStore();
      for (const kind of saleDocumentKinds) {
        const f = sale.documents?.[kind];
        if (!f || !f.key) continue;
        const attId = f.key.split('/').at(-1)!;
        const record: AttachmentRecord = {
          id: attId,
          project_id: prepared.projectId,
          activity_id: null,
          kind: 'briefing',
          name: saleDocumentLabel(kind, sale.method === 'mixed') + ' — ' + f.name,
          size: f.size,
          mime: f.mime,
          object_key: f.key,
          created_at: f.at,
        };
        if (!sb) {
          store.attachments.set(attId, record);
        } else {
          await sb.from('attachments').upsert(record, { onConflict: 'id' });
        }
      }
      committed = true;
      await notifyJourney();
      return Response.json({ data: await withJourneyLinks(data), version: current.version + 1, team: SALES_TEAM }, { headers });
    }

    const data = documentsOnly
      ? (() => {
          if (!old) throw new Error('Venda não encontrada.');
          return structuredClone(current.data);
        })()
      : commercialCommand(current.data, b.command, user.name);

    if (b.command.type === 'saveSale' || documentsOnly) {
      const documentsRequired = saleRequiresDocuments(old);
      const hasUploads = saleDocumentKinds.some((kind) => {
        const file = form?.get(kind);
        return file instanceof File && file.size > 0;
      });
      if ((documentsRequired || hasUploads) && b.command.documentsConfirmed !== true) {
        throw new Error('Confirme que os documentos anexados correspondem a esta venda.');
      }
      const target = documentsOnly
        ? data.sales.find((s) => s.id === old!.id)!
        : old
          ? data.sales.find((s) => s.id === old.id)!
          : data.sales.at(-1)!;
      if (documentsOnly && b.command.balancePaid === true && (target.depositCents || target.remainingCents) && !target.balancePaidAt) {
        const paidAt = new Date().toISOString();
        target.balancePaidAt = paidAt;
        target.balancePaidDay = dateKey(new Date(paidAt));
        if (target.remainingCents && target.remainingCents > 0) {
          target.balancePaidFeeCents = 0;
          target.balancePaidNetCents = target.remainingCents;
        }
      }
      target.documents = await saleDocuments(form, old?.documents, keys, documentsRequired, target.method === 'mixed');
      for (const kind of saleDocumentKinds) {
        const prior = old?.documents?.[kind];
        if (prior && target.documents[kind]?.key !== prior.key) {
          (target.previousDocuments ??= []).push({ kind, file: prior });
        }
      }
      if (documentsRequired || hasUploads) target.documentsConfirmedAt = new Date().toISOString();
      if (b.command.type === 'saveSale' && !target.driveFolderUrl) {
        const drive = await ensureClientDriveFolder(target.client, target.agency);
        if (drive) {
          target.driveFolderId = drive.folderId;
          target.driveFolderUrl = drive.folderUrl;
        }
      }
    }

    if (!(await writeBusiness('commercial', data, current.version))) {
      return Response.json({ error: 'Outra atualização ocorreu. Recarregue e tente novamente.' }, { status: 409, headers });
    }
    committed = true;
    if (b.command.type === 'deleteSale' && old) {
      const toDelete = [
        ...Object.values(old.documents ?? {}),
        ...(old.previousDocuments ?? []).map((entry) => entry.file),
      ];
      for (const file of toDelete) {
        if (file?.key) await deleteBlob(file.key).catch(() => {});
      }
    }
    await notifyJourney();
    return Response.json({ data: await withJourneyLinks(data), version: current.version + 1, team: SALES_TEAM }, { headers });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'Não foi possível salvar.' },
      { status: e instanceof AuthError ? e.status : 400, headers },
    );
  } finally {
    if (!committed && keys.length) {
      for (const key of keys) await deleteBlob(key).catch(() => {});
    }
  }
}
