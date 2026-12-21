import type { Workspace } from './model';

const ARRAY_CHUNK_SIZES = {
  projects: 100,
  activities: 50,
  events: 250,
  movements: 150,
  workDays: 4,
} as const;

type ArrayShardKey = keyof typeof ARRAY_CHUNK_SIZES;

const RECORD_CHUNK_KEY = 'planChanges' as const;
const RECORD_CHUNK_SIZE = 40;

const ARRAY_SHARD_KEYS = Object.keys(ARRAY_CHUNK_SIZES) as ArrayShardKey[];
const ALL_SHARD_KEYS = new Set<string>([...ARRAY_SHARD_KEYS, RECORD_CHUNK_KEY]);

export function serializeWorkspaceParts(workspace: Workspace): Map<string, string> {
  const parts = new Map<string, string>();
  const meta: Record<string, unknown> = {};
  const present: string[] = [];

  for (const [key, value] of Object.entries(workspace)) {
    if (value === undefined) continue;
    if (ALL_SHARD_KEYS.has(key)) {
      present.push(key);
    } else {
      meta[key] = value;
    }
  }
  meta.__present = present;
  parts.set('meta', JSON.stringify(meta));

  for (const key of ARRAY_SHARD_KEYS) {
    const arr = workspace[key];
    if (arr === undefined) continue;
    const size = ARRAY_CHUNK_SIZES[key];
    for (let i = 0; i < arr.length; i += size) {
      const chunkIndex = i / size;
      parts.set(`${key}:${chunkIndex}`, JSON.stringify(arr.slice(i, i + size)));
    }
  }

  const record = workspace[RECORD_CHUNK_KEY];
  if (record !== undefined) {
    const entries = Object.entries(record).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    for (let i = 0; i < entries.length; i += RECORD_CHUNK_SIZE) {
      const chunkIndex = i / RECORD_CHUNK_SIZE;
      parts.set(
        `${RECORD_CHUNK_KEY}:${chunkIndex}`,
        JSON.stringify(Object.fromEntries(entries.slice(i, i + RECORD_CHUNK_SIZE))),
      );
    }
  }

  return parts;
}

export function deserializeWorkspaceParts(
  rows: Array<{ part_key: string; data: unknown }>,
): { version: number | null; workspace: Workspace | null } {
  const map = new Map<string, unknown>();
  for (const row of rows) {
    map.set(row.part_key, row.data);
  }

  const rawVersion = map.get('__version__');
  const version = typeof rawVersion === 'number' && Number.isInteger(rawVersion) ? rawVersion : null;
  const rawMeta = map.get('meta');
  if (version === null || !rawMeta || typeof rawMeta !== 'object' || Array.isArray(rawMeta)) {
    return { version: null, workspace: null };
  }

  const metaObj = rawMeta as Record<string, unknown>;
  const presentList = Array.isArray(metaObj.__present)
    ? metaObj.__present.filter((item): item is string => typeof item === 'string')
    : [];
  const presentSet = new Set(presentList);

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metaObj)) {
    if (key === '__present') continue;
    result[key] = value;
  }

  const collectChunks = (prefix: string) => {
    const chunks: Array<{ index: number; data: unknown }> = [];
    for (const [partKey, data] of map.entries()) {
      if (!partKey.startsWith(`${prefix}:`)) continue;
      const idx = Number(partKey.slice(prefix.length + 1));
      if (!Number.isInteger(idx) || idx < 0) continue;
      chunks.push({ index: idx, data });
    }
    chunks.sort((a, b) => a.index - b.index);
    return chunks;
  };

  for (const key of ARRAY_SHARD_KEYS) {
    const chunks = collectChunks(key);
    if (!presentSet.has(key) && chunks.length === 0) continue;
    const merged: unknown[] = [];
    for (const chunk of chunks) {
      if (Array.isArray(chunk.data)) {
        merged.push(...chunk.data);
      }
    }
    result[key] = merged;
  }

  const recordChunks = collectChunks(RECORD_CHUNK_KEY);
  if (presentSet.has(RECORD_CHUNK_KEY) || recordChunks.length > 0) {
    const mergedRecord: Record<string, unknown> = {};
    for (const chunk of recordChunks) {
      if (chunk.data && typeof chunk.data === 'object' && !Array.isArray(chunk.data)) {
        Object.assign(mergedRecord, chunk.data);
      }
    }
    result[RECORD_CHUNK_KEY] = mergedRecord;
  }

  return { version, workspace: result as Workspace };
}

export function diffWorkspaceParts(
  previous: Map<string, string> | null,
  next: Map<string, string>,
): { parts: Record<string, unknown>; deleteKeys: string[]; replaceAll: boolean } {
  const parts: Record<string, unknown> = {};
  if (!previous) {
    for (const [key, value] of next.entries()) {
      parts[key] = JSON.parse(value);
    }
    return { parts, deleteKeys: [], replaceAll: true };
  }

  for (const [key, value] of next.entries()) {
    if (previous.get(key) !== value) {
      parts[key] = JSON.parse(value);
    }
  }

  const deleteKeys: string[] = [];
  for (const key of previous.keys()) {
    if (!next.has(key)) {
      deleteKeys.push(key);
    }
  }

  return { parts, deleteKeys, replaceAll: false };
}
