import {closeProduction,type ClosedProduction} from './journey-production';
import {minimumPlanMinutes} from './production-goals.ts';
import {PLAN_START,planStatus,releaseBlock,releaseReceipt} from './day-plan.ts';
import {requireNoteAcknowledgement} from './important-notes';
import {nextProductionDay,pendingProduction,plannedDay,productionStartBlock} from './production-day';
import {isLeader,isHolding,type Workspace,type Command,type Activity,hours,dateKey,uid,required,inProduction,isRevision,stopTimer,activityLabel} from './model';
export type WorkSegment={estimateAtStart?:number;correction?:boolean;id:string;kind:'activity'|'break';startedAt:string;endedAt?:string;activityId?:string;projectName?:string;label:string;reason?:string;endReason?:string};
export type WorkDay={closedProduction?:ClosedProduction;plannedAtStart?:number;id:string;ownerId:string;day:string;productionDay?:string;planRelease?:ReturnType<typeof releaseReceipt>;superseded?:{returned:number;reassigned:number};startedAt:string;endedAt?:string;incomplete?:boolean;segments:WorkSegment[];actorId?:string;completions?:{id:string;activityId:string;at:string;label:string;tracked:boolean}[];gapNotes?:Record<string,{reason:string;by:string;at:string}>};
export const TRACKING_COMMANDS=['startDay','startActivity','pauseActivity','startBreak','endBreak','endDay'];
export function activeDay(w:Workspace,ownerId:string,day=dateKey()){if(isLeader(w.people.find(p=>p.id===ownerId)))return undefined;return w.workDays?.find(d=>d.ownerId===ownerId&&(w.settings.executionResetAt||d.productionDay||d.day===day)&&!d.endedAt);}
function closeSegment(w:Workspace,d:WorkDay,at:string,reason:string){const seg=d.segments.at(-1);if(seg&&!seg.endedAt){seg.endedAt=at;seg.endReason=reason;if(seg.activityId){const a=w.activities.find(a=>a.id===seg.activityId);if(a&&a.ownerId===d.ownerId)stopTimer(a,at);}}}
export function applyTracking(previous:Workspace,c:Command,actorId?:string,now=new Date().toISOString(),options?:{forceManager?:boolean}):Workspace{
 const forceManager=!!options?.forceManager;
 const w=structuredClone(previous),today=dateKey(new Date(now));w.workDays??=[];
 const a=c.id?w.activities.find(a=>a.id===c.id&&!a.deleted):undefined;
 const ownerId=String(c.ownerId??a?.ownerId??'');if(!w.people.some(p=>p.id===ownerId))throw new Error('Selecione o colaborador.');
 if(isHolding(w.people.find(p=>p.id===ownerId)))throw new Error('Setores de espera não iniciam jornada nem produzem. Designe um colaborador.');
 if(a&&a.ownerId!==ownerId)throw new Error('Esta atividade pertence a outro colaborador.');
 if(c.type==='startActivity'&&a)requireNoteAcknowledgement(w,a);
 if(isLeader(w.people.find(p=>p.id===ownerId))){
  if(c.type==='startActivity'){if(c.confirmedName!==w.people.find(p=>p.id===ownerId)?.name)throw new Error('Confirme seu nome antes de iniciar.');if(!a||!inProduction(a))throw new Error('Escolha uma atividade em produção.');for(const other of w.activities.filter(t=>t.ownerId===ownerId&&t.timer))stopTimer(other,now);a.timer={at:now,kind:isRevision(a)?'revision':'initial'};if(a.status==='todo')a.status='doing';w.events.push({id:uid(),activityId:a.id,at:now,text:'Projeto iniciado pelo líder.'});return w;}
  if(c.type==='pauseActivity'){if(!a?.timer)throw new Error('Nenhuma atividade em execução.');required(c.reason,'o motivo da pausa',300);stopTimer(a,now);return w;}
  throw new Error('O líder registra projetos, sem controle de jornada ou graduação.');
 }
 const d=activeDay(w,ownerId,today);
 if(['startDay','startActivity'].includes(c.type)&&(forceManager?!String(c.confirmedName??'').trim():c.confirmedName!==w.people.find(p=>p.id===ownerId)?.name))throw new Error('Confirme seu nome antes de iniciar.');
 const onBreak=d?.segments.at(-1)?.kind==='break'&&!d.segments.at(-1)?.endedAt;
 if(onBreak&&((c.type==='startActivity'&&c.returnConfirmed!==true)||c.type==='endDay'))throw new Error('Avise que voltou: confirme o retorno da pausa primeiro.');
 if(c.type==='startDay'){
  if(d)throw new Error('O dia deste colaborador já foi iniciado.');
  const ordered=!!w.settings.executionResetAt||today>=PLAN_START;
  const productionDay=ordered?nextProductionDay(w,ownerId):null;
  if(ordered&&!productionDay){
   const minimum=minimumPlanMinutes(ownerId,today);
   throw new Error(minimum?'O suporte ainda não concluiu o preenchimento das '+hours(minimum)+' de produção. Nenhuma atividade programada.':'Dia sem meta de produção. Nenhuma atividade programada.');
  }
  if(productionDay&&c.productionDay!==undefined&&c.productionDay!==productionDay)throw new Error('Conclua o primeiro dia de produção pendente antes de antecipar outro.');
  if(!forceManager&&today>=PLAN_START&&productionDay){const reason=releaseBlock(w,ownerId,productionDay);if(reason)throw new Error(reason);}
  for(const old of w.workDays.filter(d=>d.ownerId===ownerId&&!d.endedAt)){
   // A forgotten clock must not invent overnight work or overnight idle time.
   const last=old.segments.at(-1),at=last?.endedAt??last?.startedAt??old.startedAt;
   closeSegment(w,old,at,'Dia anterior sem encerramento');old.endedAt=at;old.incomplete=true;
  }
  for(const other of w.activities.filter(a=>a.ownerId===ownerId&&a.timer))stopTimer(other,other.timer!.at);
  w.workDays.push({id:uid(),ownerId,day:today,plannedAtStart:planStatus(w,ownerId,productionDay??today).minutes,...(productionDay?{productionDay,planRelease:releaseReceipt(w,ownerId,productionDay)}:{}),startedAt:now,segments:[],...(actorId?{actorId}:{})});return w;
 }
 if(!d)throw new Error('Clique em Iniciar atividades do dia antes de começar uma atividade.');
 if(c.type==='startActivity'){
  if(!a||!inProduction(a))throw new Error('Escolha uma atividade programada em produção.');
  const blocked=productionStartBlock(w,a.id,today);if(blocked)throw new Error(blocked);
  if(d.segments.at(-1)?.activityId===a.id&&!d.segments.at(-1)?.endedAt)throw new Error('Esta atividade já está em execução.');
  closeSegment(w,d,now,onBreak?'Pausa encerrada · atividade iniciada':'Próxima atividade iniciada');
  for(const other of w.activities.filter(t=>t.ownerId===ownerId&&t.timer))stopTimer(other,now);
  a.timer={at:now,kind:isRevision(a)?'revision':'initial'};if(a.status==='todo')a.status='doing';
  d.segments.push({id:uid(),kind:'activity',startedAt:now,activityId:a.id,estimateAtStart:a.estimate,...(a.correction?{correction:true}:{}),projectName:w.projects.find(p=>p.id===a.projectId)?.name,label:activityLabel(a)});
 }else if(c.type==='pauseActivity'){
  const current=d.segments.at(-1);if(!current||current.endedAt||current.kind!=='activity'||(a&&current.activityId!==a.id))throw new Error('Nenhuma atividade em execução para pausar.');const reason=required(c.reason,'o motivo da pausa',300);closeSegment(w,d,now,'Atividade pausada');d.segments.push({id:uid(),kind:'break',label:reason,reason,startedAt:now});
 }else if(c.type==='startBreak'){
  const reason=required(c.reason,'o motivo da pausa',300);if(d.segments.at(-1)?.kind==='break'&&!d.segments.at(-1)?.endedAt)throw new Error('Uma pausa já está em andamento.');
  closeSegment(w,d,now,'Pausa iniciada');d.segments.push({id:uid(),kind:'break',label:reason,reason,startedAt:now});
 }else if(c.type==='endBreak'){
  if(c.returnConfirmed!==true)throw new Error('Confirme que voltou da pausa.');
  if(d.segments.at(-1)?.kind!=='break'||d.segments.at(-1)?.endedAt)throw new Error('Nenhuma pausa em andamento.');closeSegment(w,d,now,'Pausa encerrada');
 }else if(c.type==='endDay'){
  if(!forceManager&&(w.settings.executionResetAt||today>=PLAN_START)){const pending=pendingProduction(w,ownerId,plannedDay(d));if(pending.length)throw new Error('Dia incompleto: conclua as '+pending.length+' atividade(s) pendentes antes de encerrar e liberar o próximo dia.');}
  if(!forceManager&&dateKey(new Date(d.startedAt))>=PLAN_START){const blocked=releaseBlock(w,ownerId,plannedDay(d));if(blocked)throw new Error(blocked);}
  closeSegment(w,d,now,'Dia encerrado');for(const a of w.activities.filter(a=>a.ownerId===ownerId&&a.timer))stopTimer(a,now);d.endedAt=now;
  d.closedProduction=closeProduction(w,ownerId,plannedDay(d),now);
 }else throw new Error('Registro de jornada inválido.');
 if(a)w.events.push({id:uid(),activityId:a.id,at:now,text:c.type==='startActivity'?'Atividade iniciada no cronograma diário.':'Atividade pausada no cronograma diário.',...(actorId?{actorId}:{})});
 return w;
}
// Finish or protected management changes close the active interval atomically
// with the card update. Failed file/PIN checks never close the interval.
export function reconcileTracking(w:Workspace,c:Command,now=new Date().toISOString()){
 for(const d of w.workDays??[]){
  const current=d.segments.at(-1);if(!d.endedAt&&current?.kind==='activity'&&!current.endedAt){const a=w.activities.find(a=>a.id===current.activityId);if(!a?.timer||a.ownerId!==d.ownerId||a.deleted||!inProduction(a))closeSegment(w,d,now,c.type==='ready'?'Trabalho concluído':'Alteração de planejamento');}
 }
 if(c.type==='ready'){
  const a=w.activities.find(a=>a.id===c.id);if(!a)return;const d=activeDay(w,a.ownerId,dateKey(new Date(now)));if(!d)return;
  const tracked=d.segments.some(s=>s.activityId===a.id);d.completions??=[];d.completions.push({id:uid(),activityId:a.id,at:now,label:activityLabel(a),tracked});
 }
}
export type TimelineRow={correction?:boolean;id:string;kind:'activity'|'break'|'gap';start:string;end:string;minutes:number;label:string;activityId?:string;reason?:string;endReason?:string;ongoing:boolean};
export function dayTimeline(d:WorkDay,now=new Date().toISOString()):TimelineRow[]{
 const stale=!d.endedAt&&d.day<dateKey(new Date(now)),last=d.segments.at(-1);
 const end=d.endedAt??(stale?(last?.endedAt??last?.startedAt??d.startedAt):now),rows:TimelineRow[]=[];let cursor=d.startedAt;
 const add=(r:Omit<TimelineRow,'minutes'>)=>{const minutes=Math.max(0,(Date.parse(r.end)-Date.parse(r.start))/60000);if(minutes>0||r.kind!=='gap')rows.push({...r,minutes});};
 for(const s of d.segments){
  if(Date.parse(s.startedAt)>Date.parse(end))break;
  if(s.startedAt>cursor){const id='gap:'+cursor;add({id,kind:'gap',start:cursor,end:s.startedAt,label:'Intervalo sem atividade',reason:d.gapNotes?.[id]?.reason,ongoing:false});}
  const until=s.endedAt&&s.endedAt<end?s.endedAt:end;
  add({id:s.id,kind:s.kind,correction:s.correction,start:s.startedAt,end:until,label:s.kind==='activity'?`${s.projectName??'Projeto'} · ${s.label}`:s.label,activityId:s.activityId,reason:s.reason,endReason:s.endReason,ongoing:!s.endedAt&&!d.endedAt&&!stale});cursor=until;
 }
 if(end>cursor){const id='gap:'+cursor;add({id,kind:'gap',start:cursor,end,label:'Intervalo sem atividade',reason:d.gapNotes?.[id]?.reason,ongoing:!d.endedAt&&!stale});}
 return rows;
}
export function annotateGap(previous:Workspace,c:Command,by:string,now=new Date().toISOString()){
 const w=structuredClone(previous),d=w.workDays?.find(d=>d.id===c.dayId),id=String(c.gapId??'');
 if(!d||!dayTimeline(d,now).some(r=>r.id===id&&r.kind==='gap'))throw new Error('Intervalo não encontrado.');
 const reason=required(c.reason,'o contexto do intervalo',500);d.gapNotes??={};d.gapNotes[id]={reason,by,at:now};return w;
}
export function dayTotals(d:WorkDay,now=new Date().toISOString()){
 const rows=dayTimeline(d,now),sum=(kind:TimelineRow['kind'])=>rows.filter(r=>r.kind===kind).reduce((n,r)=>n+r.minutes,0);
 return {rows,active:sum('activity'),correction:rows.reduce((n,r)=>n+(r.correction?r.minutes:0),0),breaks:sum('break'),gaps:sum('gap'),elapsed:rows.reduce((n,r)=>n+r.minutes,0),incomplete:!!d.incomplete||(!d.endedAt&&d.day<dateKey(new Date(now)))};
}
