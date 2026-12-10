import { emptyCommercial, upgradeCommercial, type Commercial } from './commercial';
import { emptyPayments, type Payments } from './payments';
import type { EmployeeProof } from './employee-pins';
import { getMemoryStore } from './memory-store';
import { getSupabaseAdmin } from './supabase';

type Records = { commercial: Commercial; payments: Payments };

export async function readBusiness<K extends keyof Records>(
  id: K,
): Promise<{ data: Records[K]; version: number }> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const store = getMemoryStore();
    let entry = store.business.get(id);
    if (!entry) {
      const initial = id === 'commercial' ? emptyCommercial() : emptyPayments();
      entry = { data: initial, version: 1 };
      store.business.set(id, entry);
    }
    const data = entry.data as Records[K];
    if (id === 'commercial') {
      const upgraded = upgradeCommercial(data as Commercial);
      if (upgraded !== data) {
        if (await writeBusiness('commercial', upgraded, entry.version)) {
          return { data: upgraded as Records[K], version: entry.version + 1 };
        }
        throw new Error('O comercial foi atualizado durante a configuração. Recarregue.');
      }
    }
    return { data, version: entry.version };
  }

  let { data: row } = await sb
    .from('business_records')
    .select('data, version')
    .eq('id', id)
    .maybeSingle<{ data: Records[K]; version: number }>();

  if (!row) {
    const initial = id === 'commercial' ? emptyCommercial() : emptyPayments();
    await sb.from('business_records').upsert(
      { id, data: initial, version: 1, updated_at: new Date().toISOString() },
      { onConflict: 'id', ignoreDuplicates: true },
    );
    const res = await sb
      .from('business_records')
      .select('data, version')
      .eq('id', id)
      .maybeSingle<{ data: Records[K]; version: number }>();
    row = res.data;
  }
  if (!row) throw new Error('Não foi possível carregar os registros.');

  const data = row.data;
  if (id === 'commercial') {
    const upgraded = upgradeCommercial(data as Commercial);
    if (upgraded !== data) {
      if (await writeBusiness('commercial', upgraded, row.version)) {
        return { data: upgraded as Records[K], version: row.version + 1 };
      }
      throw new Error('O comercial foi atualizado durante a configuração. Recarregue.');
    }
  }
  return { data, version: row.version };
}

export async function writeBusiness<K extends keyof Records>(
  id: K,
  data: Records[K],
  version: number,
  revision: number | null = null,
  employee: EmployeeProof | null = null,
): Promise<boolean> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const store = getMemoryStore();
    const entry = store.business.get(id);
    if (!entry || entry.version !== version) return false;
    if (revision !== null && store.deletionSecurity?.revision !== revision) return false;
    if (employee) {
      const pinRecord = store.employeePins.get(employee.key);
      if (!pinRecord || pinRecord.revision !== employee.revision) return false;
    }
    store.business.set(id, { data, version: version + 1 });
    return true;
  }

  if (revision !== null) {
    const { data: sec } = await sb
      .from('deletion_security')
      .select('revision')
      .eq('id', 'main')
      .maybeSingle<{ revision: number }>();
    if (!sec || sec.revision !== revision) return false;
  }
  if (employee) {
    const { data: emp } = await sb
      .from('employee_pins')
      .select('revision')
      .eq('id', employee.key)
      .maybeSingle<{ revision: number }>();
    if (!emp || emp.revision !== employee.revision) return false;
  }

  const { data: updated, error } = await sb
    .from('business_records')
    .update({ data, version: version + 1, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('version', version)
    .select('version')
    .maybeSingle();
  if (error) {
    console.error('[writeBusiness] Supabase update error:', error);
    throw new Error('Falha ao salvar no banco de dados. Tente novamente.');
  }
  return !!updated;
}
