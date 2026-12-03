import type { Commercial } from './commercial';
import type { Payments } from './payments';
import { seedWorkspace, type Workspace } from './model';

export interface AttachmentRecord {
  id: string;
  project_id: string;
  activity_id: string | null;
  kind: string;
  name: string;
  size: number;
  mime: string;
  object_key: string;
  created_at: string;
}

export interface RemovedAttachmentRecord {
  id: string;
  operation: string;
  metadata: string;
  removed_at: string;
  removed_by: string;
}

export interface BlobRecord {
  bytes: Uint8Array;
  contentType: string;
}

export interface DeletionSecurityRecord {
  hash: string;
  salt: string;
  iterations: number;
  revision: number;
  attempts: number;
  window_start: number;
  updated_at: string;
}

export interface LeaderSessionRecord {
  token_hash: string;
  name: string;
  actor_id: string;
  expires_at: number;
  revision: number;
}

export interface ScopedSessionRecord {
  token_hash: string;
  scope: string;
  name: string;
  actor_id: string;
  expires_at: number;
  revision: number;
}

export interface EmployeePinRecord {
  id: string;
  hash: string;
  salt: string;
  iterations: number;
  revision: number;
  attempts: number;
  window_start: number;
  updated_at: string;
}

export interface MonthlyHistoryRecord {
  month: string;
  data: string;
  sha256: string;
}

export interface BackupRunRecord {
  id: string;
  created_at: string;
  expires_at: number;
  token_hash: string;
  snapshot_key: string;
  workspace_version: number;
  summary: string;
  receipt: string | null;
  verified_at: string | null;
}

export interface BackupItemRecord {
  entity_key: string;
  drive_id: string;
  parent_id: string;
  name: string;
  kind: string;
  source_signature: string;
  sha256: string | null;
  size: number | null;
  verified_at: string;
  workspace_version: number;
}

export interface MemoryStore {
  workspace: { data: Workspace; version: number } | null;
  workspaceArchives: Array<{ id: string; data: Workspace; version: number; reason: string; created_at: string }>;
  business: Map<string, { data: Commercial | Payments | Record<string, unknown>; version: number }>;
  attachments: Map<string, AttachmentRecord>;
  removedAttachments: RemovedAttachmentRecord[];
  blobs: Map<string, BlobRecord>;
  deletionSecurity: DeletionSecurityRecord | null;
  leaderSessions: Map<string, LeaderSessionRecord>;
  scopedSessions: Map<string, ScopedSessionRecord>;
  employeePins: Map<string, EmployeePinRecord>;
  monthlyHistory: Map<string, MonthlyHistoryRecord>;
  monthlySettings: Map<string, string>;
  backupRuns: Map<string, BackupRunRecord>;
  backupItems: Map<string, BackupItemRecord>;
  backupSettings: Map<string, string>;
}

const STORE_KEY = '__ritclean_memory_store__';

function createMemoryStore(): MemoryStore {
  return {
    workspace: { data: seedWorkspace(), version: 1 },
    workspaceArchives: [],
    business: new Map(),
    attachments: new Map(),
    removedAttachments: [],
    blobs: new Map(),
    deletionSecurity: null,
    leaderSessions: new Map(),
    scopedSessions: new Map(),
    employeePins: new Map(),
    monthlyHistory: new Map(),
    monthlySettings: new Map(),
    backupRuns: new Map(),
    backupItems: new Map(),
    backupSettings: new Map(),
  };
}

export function getMemoryStore(): MemoryStore {
  const g = globalThis as unknown as Record<string, MemoryStore | undefined>;
  if (!g[STORE_KEY]) {
    g[STORE_KEY] = createMemoryStore();
  }
  return g[STORE_KEY];
}

export function putMemoryBlob(key: string, bytes: Uint8Array, contentType = 'application/octet-stream') {
  getMemoryStore().blobs.set(key, { bytes, contentType });
}

export function getMemoryBlob(key: string): BlobRecord | null {
  return getMemoryStore().blobs.get(key) ?? null;
}

export function deleteMemoryBlob(key: string) {
  getMemoryStore().blobs.delete(key);
}
