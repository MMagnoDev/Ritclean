import {duplicateClients} from './client-duplicates';
import {transitionCommand} from './transition';
import {required,uid,type Workspace} from './model';
import type {Payments} from './payments';
export type LegacyItem={name:string;trelloUrl:string;originDemand:string};
function trello(v:unknown){if(v===undefined||v==='')return '';const s=required(v,'o link de origem',500),u=new URL(s);if(u.protocol!=='https:'||u.hostname!=='trello.com'||!/^\/c\/[^/]+/.test(u.pathname))throw new Error('Informe um link válido ou deixe em branco quando a origem for um print.');return s;}
export function legacyPlan(previous:Workspace,agency:unknown,raw:unknown,at=new Date().toISOString()){
 if(agency!=='Minimum'&&agency!=='Clean')throw new Error('Selecione Minimum ou Clean.');
 if(!Array.isArray(raw)||!raw.length||raw.length>500)throw new Error('Envie de 1 a 500 clientes por lote.');
 let workspace=previous;const created:{id:string;name:string;trelloUrl:string}[]=[],duplicates:{name:string;existing:{id:string;name:string}[]}[]=[];
 for(const value of raw){
  if(!value||typeof value!=='object')throw new Error('Cliente inválido.');
  const name=required(value.name,'o cliente',90),trelloUrl=trello(value.trelloUrl),originDemand=required(value.originDemand,'a lista e observações de origem',3000);
  const matches=duplicateClients(workspace.projects,name,trelloUrl);
  if(matches.length){duplicates.push({name,existing:matches.map(p=>({id:p.id,name:p.name}))});continue;}
  workspace=transitionCommand(workspace,{type:'transitionEnroll',clientType:'legacy',agency,name,trelloUrl,originDemand},'Importação autorizada',at);
  const p=workspace.projects.at(-1)!;
  // The source deadline remains in the notes until the supervisors review it.
  const activity=workspace.activities.find(a=>a.projectId===p.id)!;activity.due='';
  created.push({id:p.id,name:p.name,trelloUrl});
 }
 return {workspace,created,duplicates};
}
export function legacyRefund(previous:Payments,raw:Record<string,unknown>){
 const agency=raw.agency;if(agency!=='Minimum'&&agency!=='Clean')throw new Error('Selecione Minimum ou Clean.');
 const clientName=required(raw.name,'o cliente',90),sourceUrl=trello(raw.trelloUrl),notes=required(raw.originDemand,'a origem e pendências',3000);
 const key=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
 const old=previous.bills.find(b=>!!sourceUrl&&b.sourceUrl?.split('/').slice(0,5).join('/')===sourceUrl.split('/').slice(0,5).join('/')||b.category==='refund'&&key(b.clientName??'')===key(clientName));
 if(old)return {data:previous,created:null,existing:{id:old.id,name:old.name}};
 const data=structuredClone(previous),bill={id:uid(),name:'Reembolso — '+clientName,clientName,agency,sourceUrl,recurrence:'once' as const,category:'refund' as const,amountCents:null,dueDay:null,notes,active:true};
 data.bills.push(bill);return {data,created:{id:bill.id,name:bill.name},existing:null};
}
