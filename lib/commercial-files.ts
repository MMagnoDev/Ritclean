import {saleDocumentKinds,saleDocumentLabel,type Sale} from './commercial';
import type {BackupFile} from './backups';

export function commercialFiles(sales:Sale[],existing:BackupFile[]){
 const seen=new Set(existing.map(f=>f.object_key));
 const files:BackupFile[]=[];
 for(const s of sales){
  const entries=saleDocumentKinds.flatMap(kind=>s.documents?.[kind]?[{kind,file:s.documents[kind]!}]:[]);
  for(const {kind,file} of [...entries,...(s.previousDocuments??[])]){
   if(seen.has(file.key))continue;
   seen.add(file.key);
   files.push({id:file.key.split('/').at(-1)!,project_id:s.projectId??s.id,activity_id:null,kind:'commercial',name:saleDocumentLabel(kind,s.method==='mixed')+' — '+file.name,size:file.size,mime:file.mime,object_key:file.key,created_at:file.at});
  }
 }
 return files;
}
