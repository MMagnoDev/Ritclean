import {artConfig} from './catalog.ts';
import {closeProduction} from './journey-production.ts';
import {completedMaterials} from './performance.ts';
import {plannedMinutesByDay} from './day-plan.ts';
import {dateKey,inProduction,type Workspace} from './model.ts';

const day='2026-12-03', owner='gabriel';
const corrections=[
 {activity:'87d022c6-22d9-42ef-abff-3a1428a8bb85',completion:'a5d933e8-83ff-4eef-814b-11ba5577e71b',art:'outdoor',minutes:45},
 {activity:'82823abf-3fde-4886-bbf8-7dd57d68b5f7',completion:'3f7c0612-2ef5-4c92-bf10-220068206973',art:'business_card',minutes:30},
];

// The owner requested a correction to two completed executions, including an
// outdoor delivered on a card reused from November. Match their signed
// completion events to their real deliveries. Never synthesize timer logs.
export function repairDecemberProduction(previous:Workspace,at=new Date().toISOString()):Workspace{
 if(previous.decemberProductionRepaired)return previous;
 const targets=corrections.map(c=>{
  const activity=previous.activities.find(a=>a.id===c.activity&&!a.correction&&!a.deleted);
  const audit=activity?.timeAudit?.find(e=>e.id===c.completion&&e.ownerId===owner&&e.action==='complete'&&dateKey(new Date(e.at))===day);
  if(!activity||!audit)return null;
  const deliveries=activity.deliveries?.filter(d=>d.readyBy===owner&&d.scheduled===day&&!d.returnedAt&&!d.metricsExcluded&&Math.abs(Date.parse(d.readyAt)-Date.parse(audit.at))<1000);
  if(deliveries?.length!==1)return null;
  return {correction:c,deliveryId:deliveries[0].id};
 });
 if(targets.some(t=>!t))return previous;
 const w=structuredClone(previous);
 const key=owner+'|'+day;
 const plannedBefore=plannedMinutesByDay(previous)[key]??0;
 for(const target of targets){
  if(!target)continue;
  const {correction:c,deliveryId}=target;
  const a=w.activities.find(a=>a.id===c.activity)!;
  const d=a.deliveries!.find(d=>d.id===deliveryId)!;
  const before=completedMaterials([a]).find(m=>m.delivery.id===d.id)?.minutes??0;
  // Separate the actual outdoor execution if its round key was already
  // awarded to a prior delivery. Retain distinct existing keys otherwise.
  const roundKey=d.productionKey??a.id+':round:'+d.round;
  if(completedMaterials([a]).some(m=>m.key===roundKey&&m.delivery.id!==d.id)){
   d.productionKey=a.id+':execution:'+c.completion;
  }
  const piece={...artConfig(w.settings.catalog,c.art),minutes:c.minutes,quantity:1};
  d.serviceId='custom_arts';
  d.serviceComponents=[piece];
  d.countsAsProduction=true;
  d.productionMinutes=c.minutes;
  d.idealMinutes=c.minutes;
  if(a.ownerId===owner&&a.scheduled===day&&a.serviceId==='custom_arts'&&a.artItems?.length===1&&a.artItems[0]===c.art){
   a.estimate=c.minutes;
   a.serviceComponents=[{...(a.serviceComponents?.find(x=>x.id===c.art)??piece),minutes:c.minutes,quantity:1}];
  }
  const credit=completedMaterials([a]).find(m=>m.delivery.id===d.id);
  if(credit?.ownerId!==owner||credit.day!==day||credit.minutes!==c.minutes)return previous;
  w.events.push({id:'production-repair:'+c.completion,at,activityId:a.id,text:
   'Ajuste de produção solicitado para 03/12/2026 · '+piece.label+' · Gabriel: '+before+' → '+c.minutes+' min contabilizados.'});
 }
 // Preserve the original release receipt and the timeline. Include only the
 // correction delta in an existing closing snapshot.
 for(const session of w.workDays??[]){
  if(session.ownerId!==owner||(session.productionDay??session.day)!==day||!session.endedAt||!session.closedProduction)continue;
  const before=closeProduction(previous,owner,day,session.endedAt),after=closeProduction(w,owner,day,session.endedAt);
  for(const field of ['minutes','count','unknown'] as const)session.closedProduction[field]+=after[field]-before[field];
 }
 const plannedAfter=plannedMinutesByDay(w)[key]??0;
 if(plannedBefore!==plannedAfter){
  const pending=w.activities.filter(a=>!a.deleted&&!a.correction&&a.ownerId===owner&&a.scheduled===day&&inProduction(a)).length;
  ((w.planChanges??={})[key]??=[]).push({at,action:'Ajuste de crédito das entregas',by:'Manutenção do RitClean',before:plannedBefore,after:plannedAfter,pendingBefore:pending,pendingAfter:pending});
 }
 w.decemberProductionRepaired=true;
 return w;
}
