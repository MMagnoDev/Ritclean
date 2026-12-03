import { fileName } from './attachments';
import { requireSaleDocuments, saleDocumentKinds, type SaleDocuments } from './commercial';
import { getBlob, putBlob } from './supabase';

export const MAX_SALE_FILE = 20 * 1024 * 1024;

export async function verifySaleDocuments(documents?: SaleDocuments, required = true) {
  if (required) requireSaleDocuments(documents);
  for (const kind of saleDocumentKinds) {
    const doc = documents?.[kind];
    if (!doc) continue;
    const object = await getBlob(doc.key);
    if (!object || object.bytes.byteLength !== doc.size) {
      throw new Error('Contrato ou comprovante ausente ou incompleto. Anexe novamente antes de encaminhar.');
    }
  }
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
  for (const kind of saleDocumentKinds) {
    const file = form?.get(kind);
    if (file instanceof File && file.size) {
      if (kind === 'creditReceipt' && !mixed) {
        throw new Error('O segundo comprovante está disponível em Pix + crédito.');
      }
      validateSaleFile(file);
    } else if (kind !== 'creditReceipt' && required && !docs[kind]) {
      throw new Error('Anexe o contrato e o comprovante de pagamento.');
    }
  }
  for (const kind of saleDocumentKinds) {
    const file = form?.get(kind);
    if (!(file instanceof File) || !file.size) continue;
    const key = 'commercial/documents/' + crypto.randomUUID();
    keys.push(key);
    const bytes = new Uint8Array(await file.arrayBuffer());
    await putBlob(key, bytes, 'application/octet-stream');
    docs[kind] = { key, name: fileName(file.name), size: file.size, mime: file.type, at: new Date().toISOString() };
  }
  if (required) requireSaleDocuments(docs);
  return docs;
}
