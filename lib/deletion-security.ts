import { derivePin, equalHash, makePin, validPin } from './pin';
import { getMemoryStore } from './memory-store';
import { getSupabaseAdmin } from './supabase';

export class PinError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

type SecurityRow = {
  hash: string;
  salt: string;
  iterations: number;
  revision: number;
  attempts: number;
  window_start: number;
  updated_at: string;
};

export async function deletionSecurityStatus() {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const row = getMemoryStore().deletionSecurity;
    return { configured: !!row, updatedAt: row?.updated_at ?? null };
  }
  const { data: row } = await sb
    .from('deletion_security')
    .select('updated_at')
    .eq('id', 'main')
    .maybeSingle<{ updated_at: string }>();
  return { configured: !!row, updatedAt: row?.updated_at ?? null };
}

export async function authorizePin(pin: unknown): Promise<number> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const row = getMemoryStore().deletionSecurity;
    if (!row) throw new PinError('Configure o PIN em Segurança antes de realizar esta ação.', 409);

    const expectedRevision = row.revision;
    const now = Date.now();
    const cutoff = now - 15 * 60 * 1000;

    if (row.window_start <= cutoff) {
      row.attempts = 1;
      row.window_start = now;
    } else if (row.attempts < 5) {
      row.attempts += 1;
    } else {
      throw new PinError('Tentativas temporariamente bloqueadas. Aguarde até 15 minutos e tente novamente.', 429);
    }

    if (!validPin(pin) || !equalHash(await derivePin(pin, row.salt, row.iterations), row.hash)) {
      throw new PinError('PIN incorreto. A ação não foi autorizada.', 403);
    }
    if (row.revision !== expectedRevision) {
      throw new PinError('A configuração mudou em outra janela. Atualize e tente novamente.', 409);
    }
    row.attempts = 0;
    row.window_start = now;
    return row.revision;
  }

  const { data: row } = await sb
    .from('deletion_security')
    .select('hash, salt, iterations, revision, attempts, window_start, updated_at')
    .eq('id', 'main')
    .maybeSingle<SecurityRow>();
  if (!row) throw new PinError('Configure o PIN em Segurança antes de realizar esta ação.', 409);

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
    throw new PinError('Tentativas temporariamente bloqueadas. Aguarde até 15 minutos e tente novamente.', 429);
  }

  const { data: slot } = await sb
    .from('deletion_security')
    .update({ attempts: nextAttempts, window_start: nextWindowStart })
    .eq('id', 'main')
    .eq('revision', row.revision)
    .eq('attempts', row.attempts)
    .select('revision')
    .maybeSingle<{ revision: number }>();
  if (!slot) {
    throw new PinError('A configuração mudou ou houve tentativas paralelas. Tente novamente.', 409);
  }

  if (!validPin(pin) || !equalHash(await derivePin(pin, row.salt, row.iterations), row.hash)) {
    throw new PinError('PIN incorreto. A ação não foi autorizada.', 403);
  }

  await sb
    .from('deletion_security')
    .update({ attempts: 0, window_start: now })
    .eq('id', 'main')
    .eq('revision', row.revision);

  return row.revision;
}

export async function configureDeletionPin(newPin: unknown, oldPin: unknown) {
  if (!validPin(newPin)) throw new PinError('O PIN precisa ter de 6 a 12 números.');
  const current = await deletionSecurityStatus();
  const revision = current.configured ? await authorizePin(oldPin) : null;
  const { salt, hash, iterations } = await makePin(newPin);
  const at = new Date().toISOString();

  const sb = getSupabaseAdmin();
  if (!sb) {
    const store = getMemoryStore();
    if (revision === null) {
      if (store.deletionSecurity) {
        throw new PinError('A configuração mudou em outra janela. Atualize e tente novamente.', 409);
      }
      store.deletionSecurity = { hash, salt, iterations, revision: 1, attempts: 0, window_start: 0, updated_at: at };
      return;
    }
    if (!store.deletionSecurity || store.deletionSecurity.revision !== revision) {
      throw new PinError('A configuração mudou em outra janela. Atualize e tente novamente.', 409);
    }
    store.deletionSecurity = {
      hash,
      salt,
      iterations,
      revision: revision + 1,
      attempts: 0,
      window_start: 0,
      updated_at: at,
    };
    return;
  }

  if (revision === null) {
    const { error } = await sb.from('deletion_security').insert({
      id: 'main',
      hash,
      salt,
      iterations,
      revision: 1,
      attempts: 0,
      window_start: 0,
      updated_at: at,
    });
    if (error) throw new PinError('A configuração mudou em outra janela. Atualize e tente novamente.', 409);
    return;
  }

  const { data: updated } = await sb
    .from('deletion_security')
    .update({ hash, salt, iterations, revision: revision + 1, attempts: 0, window_start: 0, updated_at: at })
    .eq('id', 'main')
    .eq('revision', revision)
    .select('revision')
    .maybeSingle();
  if (!updated) throw new PinError('A configuração mudou em outra janela. Atualize e tente novamente.', 409);
}
