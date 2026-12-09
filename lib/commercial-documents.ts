import { fileName } from './attachments';
import { requireSaleDocuments, saleDocumentKinds, type SaleDocuments } from './commercial';
import { getBlob, putBlob } from './supabase';

export const MAX_SALE_FILE = 20 * 1024 * 1024;

export async function verifySaleDocuments(documents?: SaleDocuments, required = true) {
  if (required) requireSaleDocuments(documents);
  for (const kind of saleDocumentKinds) {
    const doc = documents?.[kind];
    if (!doc || doc.url || doc.notApplicable || !doc.key) continue;
    const object = await getBlob(doc.key);
    if (!object || object.bytes.byteLength !== doc.size) {
      throw new Error('Contrato ou comprovante ausente ou incompleto. Anexe novamente antes de encaminhar.');
    }
  }
}

function validDocUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2000) {
    throw new Error('O link do documento deve ter até 2.000 caracteres.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Link de documento inválido. Informe uma URL começando com https:// ou http://.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Link de documento inválido. Use https:// ou http://.');
  }
  return trimmed;
}

export function validateSaleFile(file: File) {
  if (!file.size || file.size > MAX_SALE_FILE) {
    throw new Error('Cada documento deve ter conteúdo e até 20 MB.');
  }
  if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Use PDF, JPG, PNG ou WebP para os documentos.');
  }
}

export async function saleDocuments(
  form: FormData | null,
  existing: SaleDocuments | undefined,
  keys: string[],
  required = true,
  mixed = false,
): Promise<SaleDocuments> {
  const docs = { ...existing };
  const now = new Date().toISOString();
  for (const kind of saleDocumentKinds) {
    const file = form?.get(kind);
    const rawLink = form?.get(kind + 'Link');
    const link = typeof rawLink === 'string' ? rawLink.trim() : '';
    const notApplicable = form?.get(kind + 'NotApplicable') === 'on';
    const hasInput = (file instanceof File && file.size > 0) || !!link || notApplicable;
    if (hasInput && kind === 'creditReceipt' && !mixed) {
      throw new Error('O segundo comprovante está disponível em Pix + crédito.');
    }
    if (file instanceof File && file.size) {
      validateSaleFile(file);
    } else if (link) {
      validDocUrl(link);
    } else if (!notApplicable && kind !== 'creditReceipt' && required && !docs[kind]) {
      throw new Error('Informe o link do Google Drive, marque "Não se aplica" ou anexe o contrato e o comprovante.');
    }
  }
  for (const kind of saleDocumentKinds) {
    const notApplicable = form?.get(kind + 'NotApplicable') === 'on';
    const rawLink = form?.get(kind + 'Link');
    const link = typeof rawLink === 'string' ? rawLink.trim() : '';
    const file = form?.get(kind);
    if (notApplicable) {
      docs[kind] = { key: '', notApplicable: true, name: 'Não se aplica', size: 0, mime: 'text/plain', at: now };
      continue;
    }
    if (link) {
      docs[kind] = { key: '', url: validDocUrl(link), name: 'Link do Google Drive', size: 0, mime: 'text/uri-list', at: now };
      continue;
    }
    if (!(file instanceof File) || !file.size) continue;
    const key = 'commercial/documents/' + crypto.randomUUID();
    keys.push(key);
    const bytes = new Uint8Array(await file.arrayBuffer());
    await putBlob(key, bytes, 'application/octet-stream');
    docs[kind] = { key, name: fileName(file.name), size: file.size, mime: file.type, at: now };
  }
  if (required) requireSaleDocuments(docs);
  return docs;
}
