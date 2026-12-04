import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { deleteMemoryBlob, getMemoryBlob, putMemoryBlob, type BlobRecord } from './memory-store';

export const SUPABASE_BUCKET = 'ritclean-files';

const CLIENT_KEY = '__ritclean_supabase_admin__';

export function getSupabaseAdmin(): SupabaseClient | null {
  const url = typeof process !== 'undefined' ? process.env.SUPABASE_URL : undefined;
  const key = typeof process !== 'undefined' ? process.env.SUPABASE_SERVICE_ROLE_KEY : undefined;
  if (!url || !key) return null;

  const g = globalThis as unknown as Record<string, SupabaseClient | undefined>;
  if (!g[CLIENT_KEY]) {
    g[CLIENT_KEY] = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return g[CLIENT_KEY]!;
}

export function createSupabaseAuthClient(): SupabaseClient | null {
  const url = typeof process !== 'undefined' ? process.env.SUPABASE_URL : undefined;
  const key = typeof process !== 'undefined' ? process.env.SUPABASE_SERVICE_ROLE_KEY : undefined;
  if (!url || !key) return null;

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export async function putBlob(key: string, bytes: Uint8Array, contentType = 'application/octet-stream') {
  const sb = getSupabaseAdmin();
  if (!sb) {
    putMemoryBlob(key, bytes, contentType);
    return;
  }
  const { error } = await sb.storage.from(SUPABASE_BUCKET).upload(key, bytes, {
    contentType,
    upsert: true,
  });
  if (error) throw new Error('Falha ao salvar arquivo no armazenamento.');
}

export async function getBlob(key: string): Promise<BlobRecord | null> {
  const sb = getSupabaseAdmin();
  if (!sb) return getMemoryBlob(key);
  const { data, error } = await sb.storage.from(SUPABASE_BUCKET).download(key);
  if (error || !data) return null;
  const bytes = new Uint8Array(await data.arrayBuffer());
  return { bytes, contentType: data.type || 'application/octet-stream' };
}

export async function deleteBlob(key: string) {
  const sb = getSupabaseAdmin();
  if (!sb) {
    deleteMemoryBlob(key);
    return;
  }
  await sb.storage.from(SUPABASE_BUCKET).remove([key]);
}
