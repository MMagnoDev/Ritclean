import { readBusiness } from './business-store';
import { readWorkspace } from './workspace-store';
import { getMemoryStore } from './memory-store';
import { getSupabaseAdmin } from './supabase';

export const sheets = {
  Clean: '16JAwkuF1zEnow01ksunPh--gsJxCKJmLGR0TmYKlM4o',
  Minimum: '1jU4WSL-QNdsjmy17ojKyUBfuTuN36OneAiwv7HHGyS8',
};

export async function journeyFeed() {
  const commercial = await readBusiness('commercial');
  const { workspace, version } = await readWorkspace();
  const sb = getSupabaseAdmin();

  const receipts = new Map<string, Record<string, unknown>>();
  const materials = new Map<string, { url?: string }>();

  if (!sb) {
    for (const [id, entry] of getMemoryStore().business.entries()) {
      if (id.startsWith('journey_briefing:')) {
        receipts.set(id.slice(17), entry.data as Record<string, unknown>);
      } else if (id.startsWith('journey_materials:')) {
        materials.set(id.slice(18), entry.data as { url?: string });
      }
    }
  } else {
    const { data: rows } = await sb
      .from('business_records')
      .select('id, data')
      .or('id.like.journey_briefing:%,id.like.journey_materials:%');
    for (const r of rows ?? []) {
      const id = r.id as string;
      if (id.startsWith('journey_briefing:')) {
        receipts.set(id.slice(17), r.data as Record<string, unknown>);
      } else if (id.startsWith('journey_materials:')) {
        materials.set(id.slice(18), r.data as { url?: string });
      }
    }
  }

  const sales = commercial.data.sales.map((s) => {
    const p = workspace.projects.find((p) => p.id === s.projectId);
    return {
      id: s.id,
      client: s.client,
      phone: s.phone,
      agency: s.agency,
      packageName: s.packageName,
      deliverables: p?.deliverables || s.deliverables,
      special: s.special,
      deadlines: s.deadlines,
      hasSpecialDeadline: s.hasSpecialDeadline,
      createdAt: s.createdAt,
      day: s.day,
      updatedAt: s.updatedAt,
      projectId: s.projectId,
      briefing: receipts.get(s.id) || null,
      driveUrl: materials.get(s.id)?.url || '',
      activities: p
        ? workspace.activities
            .filter((a) => a.projectId === p.id && !a.deleted)
            .map((a) => ({
              id: a.id,
              stage: a.stage,
              status: a.status,
              serviceId: a.serviceId,
              leadDays: a.leadDays,
              due: a.due,
              createdAt: a.createdAt,
              approvedAt: a.approvedAt,
              decisions: a.decisions.map((d) => ({ type: d.type, at: d.at })),
              revisionCount: a.revisionCount,
              components: a.serviceComponents?.map((c) => ({ id: c.id, label: c.label, quantity: c.quantity })),
            }))
        : [],
    };
  });

  return { version: commercial.version, workspaceVersion: version, sales, briefingSheets: sheets };
}
