import {activityLabel,awaitingPlan,hours,inProduction,isHolding,required,revisions,snapshotOwners,stopTimer,uid,validDate,weekStart,type Activity,type Workspace,type Command} from './model.ts';
import {dayPlanKey,plannedMinutesByDay,plannedRounds} from './day-plan.ts';

export type TransferRequest={
 id:string;sessionId:string;owner:string;day:string;sourceId:string;label:string;minutes:number;cycle:string;
 targetOwner:string;targetDay:string;reason:string;by:string;at:string;
 state:'pending'|'applied'|'cancelled'|'expired';resolvedAt?:string;resolvedBy?:string;
 replacements?:{id:string;label:string;minutes:number}[];before?:number;after?:number
};
export type TransferNotice=Pick<TransferRequest,'id'|'owner'|'day'|'state'|'label'|'minutes'|'at'>;
export const transferCommands=['requestTransfer','applyTransfer','cancelTransfer'];
export const openShift=(w:Workspace,owner:string,day:string)=>w.workDays?.find(d=>d.ownerId===owner&&!d.endedAt&&(d.productionDay??d.day)===day);
export const taskName=(w:Workspace,a:Activity)=>(w.projects.find(p=>p.id===a.projectId)?.name??'Projeto')+' · '+activityLabel(a);
const cycleKey=(a:Activity)=>[a.stage,a.workKind??'initial',revisions(a),a.resendCount??0,a.serviceId??'',a.executionCycleStartedAt??''].join('|');

export function guardOpenSchedules(before:Workspace,after:Workspace,exception?:{owner:string;day:string;sourceId:string}){
 const shifts=(before.workDays??[]).filter(d=>!d.endedAt);
 if(!shifts.length)return;
 const locked=new Set(shifts.map(d=>dayPlanKey(d.ownerId,d.productionDay??d.day)));
 const next=new Map(after.activities.map(a=>[a.id,a]));
 function check(id:string,owner:string,day:string){
  if(locked.has(dayPlanKey(owner,day))&&!(exception?.sourceId===id&&exception.owner===owner&&exception.day===day))
   throw new Error('A jornada de '+(before.people.find(p=>p.id===owner)?.name??owner)+' de '+day.split('-').reverse().join('/')+' está aberta. Aguarde o encerramento ou use Alertas da liderança → Solicitações de remanejamento para registrar o motivo e repor o tempo.');
 }
 for(const old of before.activities){
  if(old.deleted)continue;
  const a=next.get(old.id);
  if(inProduction(old)&&locked.has(dayPlanKey(old.ownerId,old.scheduled))){
   const same=a&&!a.deleted&&old.ownerId===a.ownerId&&old.scheduled===a.scheduled;
   // Production completion is handled by the authenticated team route. Management
   // may send an already finished round onwards while its delivery stays credited.
   const delivered=same&&a.deliveries?.some(d=>!d.returnedAt&&d.readyBy===old.ownerId&&d.scheduled===old.scheduled&&!(old.deliveries??[]).some(prev=>prev.id===d.id));
   if(!same||!delivered&&(!inProduction(a)||a.stage!==old.stage||a.serviceId!==old.serviceId||a.workKind!==old.workKind||revisions(a)!==revisions(old)||JSON.stringify(a.serviceComponents)!==JSON.stringify(old.serviceComponents)||a.estimate<old.estimate))check(old.id,old.ownerId,old.scheduled);
  }
  if(old.correction)continue;
  const previous=plannedRounds(old);
  const current=a&&!a.deleted&&!a.correction?plannedRounds(a):new Map();
  for(const [key,row] of previous){
   if(!locked.has(dayPlanKey(row.owner,row.day)))continue;
   const updated=current.get(key);
   if(!updated||updated.owner!==row.owner||updated.day!==row.day||updated.minutes<row.minutes)check(old.id,row.owner,row.day);
  }
 }
}

function original(w:Workspace,r:TransferRequest){
 const a=w.activities.find(a=>a.id===r.sourceId);
 return a&&inProduction(a)&&a.ownerId===r.owner&&a.scheduled===r.day&&a.estimate===r.minutes&&cycleKey(a)===r.cycle&&openShift(w,r.owner,r.day)?.id===r.sessionId?a:null;
}
export function expireTransfers(w:Workspace,at:string){
 for(const r of w.transferRequests??[])if(r.state==='pending'&&!original(w,r)){r.state='expired';r.resolvedAt=at;}
}
export function replacementAvailable(w:Workspace,a:Activity,r:TransferRequest){
 if(a.id===r.sourceId||a.deleted||a.correction||a.timer||a.estimate<=0||(!inProduction(a)&&!awaitingPlan(a)))return false;
 // Reusing work already in this or another active agenda cannot finance the transfer.
 return !a.scheduled||(!(a.ownerId===r.owner&&a.scheduled===r.day)&&!openShift(w,a.ownerId,a.scheduled));
}
function assign(a:Activity,owner:string,day:string,at:string){
 stopTimer(a,at);snapshotOwners(a);
 if(a.ownerId!==owner)a.executionCycleStartedAt=at;
 a.ownerId=owner;a.scheduled=day;a.status=day?(a.workKind==='revision'?'changes':'todo'):'queued';
 a.targetWeek=weekStart(day||a.due);
}
export function transferCommand(previous:Workspace,c:Command,by:string,at:string){
 const w=structuredClone(previous);
 const requests=w.transferRequests??=[];
 if(c.type==='requestTransfer'){
  const a=w.activities.find(x=>x.id===c.id),shift=a&&openShift(w,a.ownerId,a.scheduled);
  if(!a||!inProduction(a)||!shift)throw new Error('Selecione uma tarefa pendente de uma jornada aberta.');
  if(requests.some(r=>r.state==='pending'&&r.sourceId===a.id))throw new Error('Já existe uma solicitação aberta para esta tarefa.');
  const target=w.people.find(p=>p.id===c.targetOwner&&!isHolding(p));
  if(!target)throw new Error('Selecione o responsável de destino.');
  const day=c.queue===true?'':validDate(c.targetDay);
  if(day&&target.id!=='magno'&&[0,6].includes(new Date(day+'T12:00Z').getUTCDay()))throw new Error('Escolha um dia útil para a produção.');
  if(day===a.scheduled&&target.id===a.ownerId)throw new Error('Escolha uma data ou responsável diferente.');
  const reason=required(c.reason,'o motivo do remanejamento',1000);
  requests.push({id:uid(),owner:a.ownerId,day:a.scheduled,sessionId:shift.id,sourceId:a.id,label:taskName(w,a),minutes:a.estimate,cycle:cycleKey(a),targetOwner:target.id,targetDay:day,by,at,reason,state:'pending'});
  return w;
 }
 const r=requests.find(r=>r.id===c.requestId&&r.state==='pending');
 if(!r)throw new Error('Esta solicitação já foi resolvida ou não existe.');
 if(c.type==='cancelTransfer'){r.state='cancelled';r.resolvedAt=at;r.resolvedBy=by;return w;}
 if(c.type!=='applyTransfer')throw new Error('Ação de remanejamento inválida.');
 const a=original(w,r);
 if(!a||!w.people.some(p=>p.id===r.targetOwner&&!isHolding(p)))throw new Error('A agenda mudou. Confira a solicitação antes de continuar.');
 const ids=c.replacementIds;
 if(!Array.isArray(ids)||new Set(ids).size!==ids.length)throw new Error('Selecione tarefas de reposição distintas.');
 const replacements=ids.map(id=>{
  const item=w.activities.find(a=>a.id===id);
  if(!item||!replacementAvailable(w,item,r))throw new Error('Uma tarefa de reposição já está comprometida. Atualize a seleção.');
  return item;
 });
 const total=replacements.reduce((n,a)=>n+a.estimate,0);
 if(total<r.minutes)throw new Error('Faltam '+hours(r.minutes-total)+' de tarefas de reposição.');
 assign(a,r.targetOwner,r.targetDay,at);
 for(const item of replacements)assign(item,r.owner,r.day,at);
 guardOpenSchedules(previous,w,{owner:r.owner,day:r.day,sourceId:a.id});
 const key=dayPlanKey(r.owner,r.day);
 const before=plannedMinutesByDay(previous)[key]??0,after=plannedMinutesByDay(w)[key]??0;
 if(after<before)throw new Error('A reposição efetiva precisa cobrir integralmente os minutos retirados da agenda original.');
 r.before=before;r.after=after;r.state='applied';r.resolvedAt=at;r.resolvedBy=by;
 r.replacements=replacements.map(a=>({id:a.id,label:taskName(w,a),minutes:a.estimate}));
 for(const id of [a.id,...ids])w.events.push({id:uid(),activityId:id,at,text:'Remanejamento aplicado por '+by+'. Motivo: '+r.reason+' · '+hours(r.minutes)+' retiradas e '+hours(total)+' repostas.'});
 return w;
}
