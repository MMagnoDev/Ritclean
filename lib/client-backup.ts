import {STAGES,STATUS,activityLabel,type Workspace} from './model';
import {REVIEW_TOPICS,type ReviewKey} from './transition';
import type {Sale} from './commercial';
import type {BackupFile} from './backups';
export type ClientFile=BackupFile & {stageLabel:string;stageKey:string};
export type ClientRecord={originDemand?:string;transitionReview?:string;clientType?:string;phone?:string;completedWork?:string;remainingWork?:string;trelloUrl?:string;firstDelivery?:string;agreedDeadlines?:string;deliverables?:string;id:string;name:string;agency:string;agencyKey:string;agencyFolder:string;packageName:string;briefing:string;importantNotes:string;specialConditions:string;description:string;finished:boolean;currentStages:string[];visitedStages:string[];pendingStages:string[];scopeNote:string;attachments:ClientFile[]};
export type SyncEntity={key:string;kind:'folder'|'summary'|'attachment';name:string;parentKey:string|null;projectId:string|null;sourceSignature:string;sha256:string|null;size:number|null;attachmentId?:string;content?:string};
export type SyncItem={entity_key:string;drive_id:string;parent_id:string;name:string;kind:string;source_signature:string;sha256:string|null;size:number|null;verified_at:string;workspace_version:number};
export async function contentHash(s:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(v=>v.toString(16).padStart(2,'0')).join('');}
export function cleanName(s:string){return s.replace(/[\u0000-\u001f/\\]/g,'-').trim().slice(0,180)||'Sem nome';}
function clientFiles(files:BackupFile[],id:string,activities:Workspace['activities']):ClientFile[]{
 return files.filter(f=>f.project_id===id).map(f=>{
  const a=activities.find(a=>a.id===f.activity_id),brief=f.kind==='briefing'||f.kind==='commercial';
  return {...f,stageKey:brief?'briefing':a?'stage-'+a.stage:'history',stageLabel:brief?'Briefing':a?STAGES[a.stage]:'Arquivos preservados'};
 });
}
export function clientRecords(w:Workspace,files:BackupFile[],sales:Sale[]=[]):ClientRecord[]{
 const clients:ClientRecord[]=w.projects.map(p=>{
  const list=w.activities.filter(a=>a.projectId===p.id),active=list.filter(a=>!a.deleted&&!['approved','archived'].includes(a.status));
  const completed=list.filter(a=>!a.deleted&&['approved','archived'].includes(a.status));
  const agencyKey=p.agency.toLowerCase()==='clean'?'clean':p.agency.toLowerCase()==='minimum'?'minimum':'other';
  const registered=p.workflowMode==='flexible';
  return {originDemand:p.transition?.originDemand,transitionReview:p.transition?.reviewAnswers?Object.entries(p.transition.reviewAnswers).map(([key,a])=>`${REVIEW_TOPICS[key as ReviewKey]}: ${a.status==='unknown'?'Não localizado — ':a.status==='none'?'Não houve / não se aplica — ':''}${a.note}`).join('\n'):undefined,clientType:p.clientType,phone:p.phone,completedWork:p.transition?.completedWork,remainingWork:p.transition?.remainingWork,trelloUrl:p.transition?.trelloUrl,firstDelivery:p.firstDelivery,agreedDeadlines:p.agreedDeadlines,deliverables:p.deliverables,id:p.id,name:p.name,agency:p.agency,agencyKey,agencyFolder:agencyKey==='other'?'Clientes a classificar':`Clientes ${agencyKey==='clean'?'Clean':'Minimum'}`,packageName:p.packageName??'Não informado',briefing:p.briefing??'',importantNotes:p.importantNotes??'',specialConditions:p.specialConditions??'',description:p.description,finished:!!p.finished,
   currentStages:p.transition&&!p.transition.reviewedAt?['A confirmar na revisão de transição.']:active.map(a=>`${activityLabel(a)} — ${STATUS[a.status]}`),visitedStages:[...completed.map(a=>`${activityLabel(a)} — ${STATUS[a.status]}`),...(p.transition?.completedStages??[]).map(s=>STAGES[s]+' — declarado na transição')],
   pendingStages:registered?p.stages.filter(stage=>!p.transition?.completedStages.includes(stage)&&!list.some(a=>!a.correction&&!a.deleted&&a.stage===stage)).map(s=>STAGES[s]):[],
   scopeNote:registered?'Etapas conforme o escopo cadastrado neste projeto. Entregas adicionais e brindes seguem as condições registradas abaixo.':'Entregáveis restantes ainda não confirmados no escopo do projeto. O roteiro padrão é opcional; o nome do pacote não permite presumir quais serviços foram contratados.',
   attachments:clientFiles(files,p.id,list)};
 });
 // A sale can receive files before support creates its first production activity.
 for(const s of sales.filter(s=>!s.projectId)){
  const attachments=clientFiles(files,s.id,[]);
  if(!attachments.length)continue;
  clients.push({id:s.id,name:s.client,agency:s.agency,agencyKey:s.agency.toLowerCase(),agencyFolder:'Clientes '+s.agency,packageName:s.packageName,clientType:s.clientType,phone:s.phone,briefing:'',importantNotes:'',specialConditions:s.special,description:'',finished:false,currentStages:['Aguardando encaminhamento à produção'],visitedStages:[],pendingStages:[],scopeNote:s.deliverables,agreedDeadlines:s.deadlines,deliverables:s.deliverables,attachments});
 }
 return clients;
}
export function clientSheet(c:ClientRecord){
 const lines=(v:string[])=>v.length?v.map(s=>`• ${s}`).join('\n'):'Ainda não registrado.';
 return `FICHA DO CLIENTE\n\nNome: ${c.name}\nAgência: ${c.agency}\nPacote: ${c.packageName}${c.clientType?'\nTipo: '+(c.clientType==='legacy'?'Cliente antigo':'Cliente novo'):''}${c.phone?'\nTelefone: '+c.phone:''}\nProjeto: ${c.finished?'Finalizado':'Em andamento'}\n\nPRIMEIRA ENTREGA\n${c.firstDelivery||'Ainda não informada.'}\n\nPRAZOS COMBINADOS\n${c.agreedDeadlines||'Ainda não informados.'}\n\nENTREGÁVEIS CONTRATADOS\n${c.deliverables||'Ainda não informados.'}\n\nETAPA ATUAL\n${lines(c.currentStages)}\n\nETAPAS JÁ PERCORRIDAS\n${lines(c.visitedStages)}\n\nPRÓXIMAS ETAPAS CADASTRADAS\n${lines(c.pendingStages)}\n${c.scopeNote}${c.completedWork?'\n\nENTREGAS JÁ REALIZADAS (TRANSIÇÃO)\n'+c.completedWork:''}${c.remainingWork?'\n\nPENDÊNCIAS DECLARADAS (TRANSIÇÃO)\n'+c.remainingWork:''}${c.originDemand?'\n\nDEMANDA ANTERIOR (SEM ATRIBUIÇÃO AUTOMÁTICA)\n'+c.originDemand:''}${c.transitionReview?'\n\nREVISÃO DA TRANSIÇÃO\n'+c.transitionReview:''}${c.trelloUrl?'\n\nCARD DE ORIGEM\n'+c.trelloUrl:''}\n\nPROMETIDO, BRINDES E CONDIÇÕES NEGOCIADAS\n${c.specialConditions||'Ainda não registrado.'}\n\nANOTAÇÕES IMPORTANTES\n${c.importantNotes||'Ainda não registrado.'}\n\nBRIEFING\n${c.briefing||'Não há briefing em texto. Consulte os anexos na subpasta cliente.'}\n\nARQUIVOS DO CLIENTE\n${lines(c.attachments.map(f=>`${f.stageLabel}: ${f.name}`))}\n\nOs anexos ficam na subpasta cliente. Novos anexos são acrescentados sem apagar os anteriores.\nRegistro do projeto: ${c.id}\n`;
}
export async function syncEntities(clients:ClientRecord[]):Promise<SyncEntity[]>{
 const entities:SyncEntity[]=[],seen=new Set<string>();
 const add=async(e:Omit<SyncEntity,'sourceSignature'>)=>{if(seen.has(e.key))return;seen.add(e.key);entities.push({...e,sourceSignature:await contentHash(JSON.stringify(e))});};
 for(const c of clients){
  const agency=`agency:${c.agencyKey}`,client=`client:${c.id}`;
  await add({key:agency,kind:'folder',name:c.agencyFolder,parentKey:null,projectId:null,sha256:null,size:null});
  await add({key:client,kind:'folder',name:cleanName(c.name),parentKey:agency,projectId:c.id,sha256:null,size:null});
  const content=clientSheet(c);await add({key:`summary:${c.id}`,kind:'summary',name:'Ficha do cliente.txt',parentKey:client,projectId:c.id,sha256:await contentHash(content),size:new TextEncoder().encode(content).length,content});
  const attachmentFolder='client-files:'+c.id;
  if(c.attachments.length)await add({key:attachmentFolder,kind:'folder',name:'cliente',parentKey:client,projectId:c.id,sha256:null,size:null});
  for(const f of c.attachments){
   // Keep the original extension and a stable short ID so distinct uploads with
   // the same filename never replace one another.
   const original=cleanName(f.name),dot=original.lastIndexOf('.'),suffix=` [${f.id.slice(0,8)}]`,name=dot>0?original.slice(0,dot)+suffix+original.slice(dot):original+suffix;
   await add({key:`attachment:${f.id}`,kind:'attachment',name,parentKey:attachmentFolder,projectId:c.id,sha256:null,size:f.size,attachmentId:f.id});
  }
 }
 return entities;
}
