const DEFAULT_ROOT_FOLDER_ID = '1veqFrRhyEyV7aCy3QaX45DMdlRV4CXh_';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

export const CLIENT_DRIVE_SUBFOLDERS = [
  '01 - Contrato e Comprovantes',
  '02 - Briefing',
  '03 - Prévia',
  '04 - Identidade Visual e Arquivos Finais',
  '05 - Social Media e Materiais',
] as const;

let cachedToken: { token: string; expiresAt: number } | null = null;

function driveConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN?.trim();
  const rootFolderId = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID?.trim() || DEFAULT_ROOT_FOLDER_ID;
  if (!clientId || !clientSecret || !refreshToken || !rootFolderId) return null;
  return { clientId, clientSecret, refreshToken, rootFolderId };
}

async function getAccessToken(): Promise<string | null> {
  const cfg = driveConfig();
  if (!cfg) return null;
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.token;
  }
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      refresh_token: cfg.refreshToken,
      grant_type: 'refresh_token',
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) return null;
  cachedToken = {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
  };
  return cachedToken.token;
}

function escapeDriveQuery(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll("'", "\\'");
}

function sanitizeFolderName(name: string): string {
  return name.replace(/[\u0000-\u001f\u007f]/g, '').replaceAll('/', '-').trim().slice(0, 120) || 'Cliente';
}

function agencyFolderName(agency: string): string {
  const clean = agency.trim().toLowerCase();
  if (clean === 'clean') return 'Clientes Clean';
  if (clean === 'minimum') return 'Clientes Minimum';
  if (clean === 'interno') return 'Clientes Interno';
  return 'Clientes a classificar';
}

async function findFolder(token: string, parentId: string, name: string): Promise<string | null> {
  const q = `name = '${escapeDriveQuery(name)}' and '${escapeDriveQuery(parentId)}' in parents and mimeType = '${FOLDER_MIME}' and trashed = false`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=5&supportsAllDrives=true&includeItemsFromAllDrives=true`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { files?: Array<{ id: string }> };
  return data.files?.[0]?.id ?? null;
}

async function createFolder(token: string, parentId: string, name: string): Promise<string | null> {
  const res = await fetch('https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name,
      mimeType: FOLDER_MIME,
      parents: [parentId],
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { id?: string };
  return data.id ?? null;
}

async function findOrCreateFolder(token: string, parentId: string, name: string): Promise<string | null> {
  const existing = await findFolder(token, parentId, name);
  if (existing) return existing;
  return createFolder(token, parentId, name);
}

async function listSubfolderNames(token: string, parentId: string): Promise<Set<string>> {
  const q = `'${escapeDriveQuery(parentId)}' in parents and mimeType = '${FOLDER_MIME}' and trashed = false`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(name)&pageSize=50&supportsAllDrives=true&includeItemsFromAllDrives=true`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return new Set();
  const data = (await res.json()) as { files?: Array<{ name: string }> };
  return new Set((data.files ?? []).map((f) => f.name));
}

export async function ensureClientDriveFolder(
  clientName: string,
  agency: string,
): Promise<{ folderId: string; folderUrl: string } | null> {
  try {
    const cfg = driveConfig();
    if (!cfg) return null;
    const token = await getAccessToken();
    if (!token) return null;

    const agencyFolderId = await findOrCreateFolder(token, cfg.rootFolderId, agencyFolderName(agency));
    if (!agencyFolderId) return null;

    const folderName = sanitizeFolderName(clientName);
    const clientFolderId = await findOrCreateFolder(token, agencyFolderId, folderName);
    if (!clientFolderId) return null;

    const existingSubs = await listSubfolderNames(token, clientFolderId);
    const missingSubs = CLIENT_DRIVE_SUBFOLDERS.filter((sub) => !existingSubs.has(sub));
    await Promise.all(missingSubs.map((sub) => createFolder(token, clientFolderId, sub)));

    return {
      folderId: clientFolderId,
      folderUrl: `https://drive.google.com/drive/folders/${clientFolderId}`,
    };
  } catch {
    return null;
  }
}
