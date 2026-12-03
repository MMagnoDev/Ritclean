import { derivePin, equalHash, makePin, validPin } from './pin';
import { authorizePin, PinError } from './deletion-security';
import { SALES_TEAM } from './commercial';
import { isHolding, isLeader, type Workspace } from './model';
import { getMemoryStore, type EmployeePinRecord } from './memory-store';
import { getSupabaseAdmin } from './supabase';

export type PinPerson = { key: string; id: string; name: string; sector: 'design' | 'commercial'; leader: boolean };
export type EmployeeProof = { key: string; revision: number };

export function pinPeople(w: Workspace): PinPerson[] {
  return [
    ...w.people
      .filter((p) => !isHolding(p))
      .map((p) => ({
        key: 'design:' + p.id,
        id: p.id,
        name: p.name,
        sector: 'design' as const,
        leader: isLeader(p),
      })),
    ...SALES_TEAM.map((p) => ({
      key: 'commercial:' + p.id,
      id: p.id,
      name: p.name,
      sector: 'commercial' as const,
      leader: p.id === 'raquel',
    })),
  ];
}

export async function employeePinStatus(people: PinPerson[]) {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const store = getMemoryStore();
    return people.map((p) => {
      const r = store.employeePins.get(p.key);
      return {
        ...p,
        configured: p.leader || !!r,
        revision: p.leader ? null : (r?.revision ?? null),
        updatedAt: p.leader ? null : (r?.updated_at ?? null),
      };
    });
  }
  const { data: rows } = await sb
    .from('employee_pins')
    .select('id, revision, updated_at');
  const map = new Map((rows ?? []).map((r) => [r.id as string, r as { id: string; revision: number; updated_at: string }]));
  return people.map((p) => {
    const r = map.get(p.key);
    return {
      ...p,
      configured: p.leader || !!r,
      revision: p.leader ? null : (r?.revision ?? null),
      updatedAt: p.leader ? null : (r?.updated_at ?? null),
    };
  });
}

export async function authorizePersonPin(
  person: PinPerson | undefined,
  name: unknown,
  pin: unknown,
): Promise<{ employee: EmployeeProof | null; leaderRevision: number | null }> {
  if (!person || name !== person.name) {
    throw new PinError('Confirme o nome do responsável por este registro.', 403);
  }
  if (person.leader) return { employee: null, leaderRevision: await authorizePin(pin) };
  if (!validPin(pin)) throw new PinError('Informe seu PIN individual de 6 a 12 números.', 403);

  const sb = getSupabaseAdmin();
  if (!sb) {
    const row = getMemoryStore().employeePins.get(person.key);
    if (!row) {
      throw new PinError('Seu PIN ainda não foi configurado. Peça à liderança para criá-lo em Segurança e backup.', 409);
    }
    const now = Date.now();
    const cutoff = now - 15 * 60 * 1000;
    if (row.window_start <= cutoff) {
      row.attempts = 1;
      row.window_start = now;
    } else if (row.attempts < 5) {
      row.attempts += 1;
    } else {
      throw new PinError(
        'Tentativas deste colaborador bloqueadas. Aguarde até 15 minutos ou peça à liderança para redefinir o PIN.',
        429,
      );
    }
    if (!equalHash(await derivePin(pin, row.salt, row.iterations), row.hash)) {
      throw new PinError('PIN incorreto para o colaborador selecionado.', 403);
    }
    row.attempts = 0;
    row.window_start = now;
    return { employee: { key: person.key, revision: row.revision }, leaderRevision: null };
  }

  const { data: row } = await sb
    .from('employee_pins')
    .select('id, hash, salt, iterations, revision, attempts, window_start, updated_at')
    .eq('id', person.key)
    .maybeSingle<EmployeePinRecord>();
  if (!row) {
    throw new PinError('Seu PIN ainda não foi configurado. Peça à liderança para criá-lo em Segurança e backup.', 409);
  }

  const now = Date.now();
  const cutoff = now - 15 * 60 * 1000;
  let nextAttempts: number;
  let nextWindowStart: number;
  if (row.window_start <= cutoff) {
    nextAttempts = 1;
    nextWindowStart = now;
  } else if (row.attempts < 5) {
    nextAttempts = row.attempts + 1;
    nextWindowStart = row.window_start;
  } else {
    throw new PinError(
      'Tentativas deste colaborador bloqueadas. Aguarde até 15 minutos ou peça à liderança para redefinir o PIN.',
      429,
    );
  }

  const { data: slot } = await sb
    .from('employee_pins')
    .update({ attempts: nextAttempts, window_start: nextWindowStart })
    .eq('id', person.key)
    .eq('revision', row.revision)
    .eq('attempts', row.attempts)
    .select('revision')
    .maybeSingle();
  if (!slot) throw new PinError('O PIN mudou ou houve tentativas paralelas. Tente novamente.', 409);

  if (!equalHash(await derivePin(pin, row.salt, row.iterations), row.hash)) {
    throw new PinError('PIN incorreto para o colaborador selecionado.', 403);
  }

  await sb.from('employee_pins').update({ attempts: 0, window_start: now }).eq('id', person.key).eq('revision', row.revision);
  return { employee: { key: person.key, revision: row.revision }, leaderRevision: null };
}

function randomPin() {
  let n: number;
  do {
    n = crypto.getRandomValues(new Uint32Array(1))[0];
  } while (n >= 4_200_000_000);
  return String(n % 100_000_000).padStart(8, '0');
}

export async function createEmployeePins(people: PinPerson[], reset?: { key: unknown; revision: unknown }) {
  const sb = getSupabaseAdmin();
  const store = getMemoryStore();

  let universal: { hash: string; salt: string; iterations: number } | null = null;
  let currentRows: EmployeePinRecord[] = [];
  if (!sb) {
    universal = store.deletionSecurity;
    currentRows = Array.from(store.employeePins.values());
  } else {
    const { data: sec } = await sb
      .from('deletion_security')
      .select('hash, salt, iterations')
      .eq('id', 'main')
      .maybeSingle<{ hash: string; salt: string; iterations: number }>();
    universal = sec ?? null;
    const { data: rows } = await sb.from('employee_pins').select('*');
    currentRows = (rows ?? []) as EmployeePinRecord[];
  }

  if (!universal) throw new PinError('Configure primeiro o PIN universal da liderança.', 409);

  const currentMap = new Map(currentRows.map((r) => [r.id, r]));
  const candidates = reset
    ? people.filter((p) => p.key === reset.key && !p.leader)
    : people.filter((p) => !p.leader && !currentMap.has(p.key));
  if (reset && candidates.length !== 1) {
    throw new PinError('Selecione um colaborador ativo. Líderes usam o PIN universal.');
  }

  const used = new Set<string>();
  const generated: Array<{
    person: PinPerson;
    pin: string;
    credential: Awaited<ReturnType<typeof makePin>>;
    revision: number | null;
  }> = [];

  for (const person of candidates) {
    const old = currentMap.get(person.key);
    if (reset && (!old || old.revision !== reset.revision)) {
      throw new PinError('O PIN foi atualizado em outra janela. Recarregue antes de redefinir.', 409);
    }
    let pin: string;
    do {
      pin = randomPin();
    } while (
      used.has(pin) ||
      equalHash(await derivePin(pin, universal.salt, universal.iterations), universal.hash) ||
      (!!old && equalHash(await derivePin(pin, old.salt, old.iterations), old.hash))
    );
    used.add(pin);
    const credential = await makePin(pin);
    generated.push({ person, pin, credential, revision: old?.revision ?? null });
  }

  if (!generated.length) return [];
  const at = new Date().toISOString();
  const saved: Array<{ key: string; name: string; sector: 'design' | 'commercial'; pin: string }> = [];

  for (const g of generated) {
    if (!sb) {
      if (reset) {
        const existing = store.employeePins.get(g.person.key);
        if (!existing || existing.revision !== g.revision) {
          throw new PinError('O PIN mudou em outra janela. Recarregue e tente novamente.', 409);
        }
        store.employeePins.set(g.person.key, {
          id: g.person.key,
          hash: g.credential.hash,
          salt: g.credential.salt,
          iterations: g.credential.iterations,
          revision: existing.revision + 1,
          attempts: 0,
          window_start: 0,
          updated_at: at,
        });
        saved.push({ key: g.person.key, name: g.person.name, sector: g.person.sector, pin: g.pin });
      } else if (!store.employeePins.has(g.person.key)) {
        store.employeePins.set(g.person.key, {
          id: g.person.key,
          hash: g.credential.hash,
          salt: g.credential.salt,
          iterations: g.credential.iterations,
          revision: 1,
          attempts: 0,
          window_start: 0,
          updated_at: at,
        });
        saved.push({ key: g.person.key, name: g.person.name, sector: g.person.sector, pin: g.pin });
      }
      continue;
    }

    if (reset) {
      const { data: updated } = await sb
        .from('employee_pins')
        .update({
          hash: g.credential.hash,
          salt: g.credential.salt,
          iterations: g.credential.iterations,
          revision: (g.revision ?? 0) + 1,
          attempts: 0,
          window_start: 0,
          updated_at: at,
        })
        .eq('id', g.person.key)
        .eq('revision', g.revision!)
        .select('id')
        .maybeSingle();
      if (!updated) throw new PinError('O PIN mudou em outra janela. Recarregue e tente novamente.', 409);
      saved.push({ key: g.person.key, name: g.person.name, sector: g.person.sector, pin: g.pin });
    } else {
      const { error } = await sb.from('employee_pins').insert({
        id: g.person.key,
        hash: g.credential.hash,
        salt: g.credential.salt,
        iterations: g.credential.iterations,
        revision: 1,
        attempts: 0,
        window_start: 0,
        updated_at: at,
      });
      if (!error) {
        saved.push({ key: g.person.key, name: g.person.name, sector: g.person.sector, pin: g.pin });
      }
    }
  }
  return saved;
}
