import {isLeader,isHolding,metricLogs,type Workspace,type Activity,type Delivery,STAGES,revisionLabel,dateKey,shiftDate,inProduction,awaitingPlan} from './model';

import {dayAuthorized,PLAN_START,DAILY_MINIMUM,plannedMinutesByDay,dayPlanKey} from './day-plan.ts';
import {weekdayProductionTarget, minimumPlanMinutes, MAGNO_DAILY_MINUTES, isWeekday} from './production-goals.ts';
export {isWeekday} from './production-goals.ts';
import {journeyEvidence} from './journey-evidence.ts';
export const DAILY_PRODUCTION_TARGET=DAILY_MINIMUM;
export const productionTarget=(ownerId:string,day=dateKey())=>weekdayProductionTarget(ownerId,day);
export const LEVELS=[
 {key:'irregular',label:'Irregular',from:0,to:360,range:'Abaixo de 6h'},
 {key:'regular',label:'Regular',from:360,to:480,range:'6h a menos de 8h'},
 {key:'vip',label:'VIP',from:480,to:540,range:'8h a menos de 9h'},
 {key:'star',label:'Estrela',from:540,to:600,range:'9h a menos de 10h'},
 {key:'diamond',label:'Diamond',from:600,to:Infinity,range:'10h ou mais'},
];
const MAGNO_LEVELS=[
 {key:'irregular',label:'Irregular',from:0,to:240,range:'Abaixo de 4h'},
 {key:'regular',label:'Regular',from:240,to:300,range:'4h a menos de 5h'},
 {key:'vip',label:'VIP',from:300,to:360,range:'5h a menos de 6h'},
 {key:'star',label:'Estrela',from:360,to:420,range:'6h a menos de 7h'},
 {key:'diamond',label:'Diamond',from:420,to:Infinity,range:'7h ou mais'},
];
export const productionLevels=(ownerId='',day=dateKey())=>productionTarget(ownerId,day)===MAGNO_DAILY_MINUTES?MAGNO_LEVELS:LEVELS;
export function productionLevel(minutes:number,ownerId='',day=dateKey()){const levels=productionLevels(ownerId,day);return levels.find(l=>minutes>=l.from&&minutes<l.to)??levels[0];}
export type CompletedMaterial={key:string;activityId:string;projectId:string;stage:number;label:string;ownerId:string;day:string;at:string;due:string|null;scheduled:string|null;minutes:number|null;onTime:boolean|null;delivery:Delivery};
export function completedMaterials(activities:Activity[],asOf?:string):CompletedMaterial[]{
 const records:CompletedMaterial[]=[];
 for(const a of activities.filter(a=>(!a.deleted||asOf&&a.deleted.deletedAt>asOf)&&!a.correction)){
  const seen=new Set<string>();
  for(const d of [...(a.deliveries??[])].sort((x,y)=>x.readyAt.localeCompare(y.readyAt))){
   if((asOf&&d.readyAt>asOf)||(d.returnedAt&&(!asOf||d.returnedAt<=asOf))||d.countsAsProduction===false||d.metricsExcluded||(!d.metricsRetained&&a.metricsStartAt&&Date.parse(d.readyAt)<Date.parse(a.metricsStartAt)))continue;
   const key=d.productionKey??`${a.id}:round:${d.round}`;
   if(seen.has(key))continue;seen.add(key);
   const day=dateKey(new Date(d.readyAt)),due=d.due??null;
   records.push({key,activityId:a.id,projectId:a.projectId,stage:a.stage,label:d.serviceLabel??(d.workKind==='resend'?'Reenviar e-mail':d.workKind==='revision'||(!d.workKind&&d.round>0)?revisionLabel(a.stage):STAGES[a.stage]),ownerId:d.readyBy,day,at:d.readyAt,due,scheduled:d.scheduled??null,minutes:d.productionMinutes??null,onTime:d.dueAt?Date.parse(d.readyAt)<=Date.parse(d.dueAt):due?day<=due:null,delivery:d});
  }
 }
 return records.sort((a,b)=>b.at.localeCompare(a.at));
}
export function deliveryPerformance(w:Workspace,month:string,person='all',stage='all',today=dateKey()){
 const activities=w.activities.filter(a=>!a.deleted&&(stage==='all'||a.stage===Number(stage)));
 const records=completedMaterials(activities).filter(r=>person==='all'||r.ownerId===person);
 const completed=records.filter(r=>r.day.startsWith(month)),onTime=completed.filter(r=>r.onTime===true),late=completed.filter(r=>r.onTime===false),unknownDeadline=completed.filter(r=>r.onTime===null);
 const overdue=activities.filter(a=>(person==='all'||a.ownerId===person)&&(inProduction(a)||awaitingPlan(a))&&(a.dueAt?Date.parse(a.dueAt)<Date.now():a.due<today));
 return {records,completed,onTime,late,unknownDeadline,overdue,rate:onTime.length+late.length?Math.round(onTime.length/(onTime.length+late.length)*100):null};
}
export function dailyProduction(w:Workspace,ownerId:string,day:string,stage='all',today=dateKey()){
 const target=day<PLAN_START?productionTarget(ownerId,day):minimumPlanMinutes(ownerId,day);
 const eligible=!isLeader(w.people.find(p=>p.id===ownerId))&&(!w.settings.metricsStartAt||day>=dateKey(new Date(w.settings.metricsStartAt)));
 const scoped=eligible?w.activities.filter(a=>!a.deleted&&(stage==='all'||a.stage===Number(stage))):[];
 const records=completedMaterials(scoped).filter(r=>r.ownerId===ownerId&&r.day===day);
 const known=records.filter(r=>r.minutes!==null),unknown=records.filter(r=>r.minutes===null),produced=known.reduce((sum,r)=>sum+r.minutes!,0);
 const plannedMinutes=eligible?((stage==='all'&&w.planTotals?w.planTotals:plannedMinutesByDay({activities:scoped}))[dayPlanKey(ownerId,day)]??0):0;
 const hasWork=plannedMinutes>0||records.length>0;
 const supportBlocked=day>=PLAN_START&&isWeekday(day)&&!records.length&&!dayAuthorized(w,ownerId,day)&&!w.workDays?.some(d=>d.ownerId===ownerId&&(d.productionDay??d.day)===day&&d.segments.some(s=>s.kind==='activity'));
 const state=!target?'off':day>today?'future':!isWeekday(day)?'off':supportBlocked?'blocked':unknown.length?'incomplete':!hasWork?'empty':'rated';
 return {ownerId,day,records,produced,unknown:unknown.length,completed:records.length,planned:plannedMinutes,hasWork,state,level:productionLevel(produced,ownerId,day),nextLevel:productionLevels(ownerId,day).find(l=>l.from>produced),target,remaining:Math.max(0,target-produced),progress:target?produced/target*100:0,provisional:day===today};
}
// Use the first observed work or delivery, independent of the selected service filter.
export function journeyPeriod(w:Workspace,owner:string,from:string,to:string,stage='all',today=dateKey(),now=Date.now()) {
 const evidence=journeyEvidence(w,owner,stage,now);
 const allEvidence=stage==='all'?evidence:journeyEvidence(w,owner,'all',now);
 const allMaterials=completedMaterials(w.activities).filter(m=>m.ownerId===owner&&m.day<=today);
 const first=[...allEvidence.workedDays,...allMaterials.map(m=>m.day)].filter(d=>d<=today).sort()[0]??null;
 const end=to<today?to:today;
 const days:ReturnType<typeof dailyProduction>[]=[];
 if(first&&!isLeader(w.people.find(p=>p.id===owner)))for(let day=from>first?from:first;day<=end;day=shiftDate(day,1)){
   if(!isWeekday(day))continue;
   const row=dailyProduction(w,owner,day,stage,today);
   const worked=evidence.workedDays.has(day);
   if(row.completed||worked||(day<today&&row.hasWork&&(day<PLAN_START||dayAuthorized(w,owner,day))))days.push(row);
 }
 const production=days.reduce((n,d)=>n+d.produced,0),unknown=days.reduce((n,d)=>n+d.unknown,0);
 const measured=[...evidence.workedDays].filter(d=>!evidence.correction.has(d)||evidence.elapsed.has(d)).filter(d=>d>=from&&d<=end);
 const actual=measured.reduce((n,d)=>n+(evidence.elapsed.get(d)??0),0);
 const periodMaterials=allMaterials.filter(m=>m.day>=from&&m.day<=end&&(stage==='all'||m.stage===Number(stage)));
 const periodTotal=periodMaterials.reduce((n,m)=>n+(m.minutes??0),0);
 const weekendDay=from===to&&!isWeekday(from)&&periodMaterials.length>0;

 const correction=[...evidence.correction].reduce((n,[d,minutes])=>n+(d>=from&&d<=end?minutes:0),0);
 return {first,days,correction,production:periodTotal,unknown:periodMaterials.filter(m=>m.minutes===null).length,actual,measuredDays:measured.length,productionDays:weekendDay?1:days.length,
   productionAverage:weekendDay?(periodMaterials.some(m=>m.minutes===null)?null:periodTotal):days.length&&!unknown?production/days.length:null,
   actualAverage:measured.length?actual/measured.length:null,
   completed:periodMaterials.length};
}
export function monthProduction(w:Workspace,ownerId:string,month:string,stage='all',today=dateKey()){
 const through=month===today.slice(0,7)?today:month+'-31';
 const scoped=isLeader(w.people.find(p=>p.id===ownerId))?[]:w.activities.filter(a=>!a.deleted&&(stage==='all'||a.stage===Number(stage))),records=completedMaterials(scoped).filter(r=>r.ownerId===ownerId&&r.day.startsWith(month)&&r.day<=today);
 const period=journeyPeriod(w,ownerId,month+'-01',through,stage,today);
 const days=period.days;
 const evaluated=days.filter(d=>!d.unknown);
 const incompleteDays=days.length-evaluated.length;
 const evaluatedProduction=evaluated.reduce((n,d)=>n+d.produced,0);
 // Use uncapped production, not an average of category ranks: strong days
 // compensate for weaker days, including assigned days with zero completions.
 // Missing historical weights must not silently inflate the month's grade.
 const gradeFor=(value:number,rows:typeof days)=>{
   const scale=LEVELS.map((level,i)=>({...level,from:rows.reduce((sum,d)=>sum+productionLevels(ownerId,d.day)[i].from,0)/rows.length}));
   return scale.filter(l=>value>=l.from).at(-1)??scale[0];
 };
 const average=evaluated.length&&!incompleteDays?evaluatedProduction/evaluated.length:null;
 const partialDays=days;
 const knownProduction=partialDays.reduce((n,d)=>n+d.produced,0);
 const partialAverage=partialDays.length&&knownProduction>0?knownProduction/partialDays.length:null;
 return {baselineTarget:days.length?days.reduce((n,d)=>n+d.target,0)/days.length:productionTarget(ownerId,through),partialAverage,partialLevel:partialAverage===null?null:gradeFor(partialAverage,partialDays),partialDays:partialDays.length,produced:records.reduce((n,r)=>n+(r.minutes??0),0),completed:records.length,unknown:records.filter(r=>r.minutes===null).length,goalDays:evaluated.filter(d=>d.produced>=d.target).length,evaluatedDays:evaluated.length,evaluatedProduction,incompleteDays,average,level:average===null?null:gradeFor(average,evaluated),provisional:month===today.slice(0,7),levels:productionLevels(ownerId,through).map(l=>({...l,count:evaluated.filter(d=>d.level.key===l.key).length}))};
}

export function executionAverages(w:Workspace,month:string,person='all',stage='all'){
 const groups=new Map<string,{ownerId:string;label:string;count:number;total:number;missing:number;idealTotal:number;idealCount:number;comparableActual:number}>();
 for(const r of completedMaterials(w.activities).filter(r=>!r.delivery.executionExcluded&&r.day.startsWith(month)&&(person==='all'||r.ownerId===person)&&(stage==='all'||r.stage===Number(stage)))){
 const key=r.ownerId+':'+(r.delivery.serviceId??r.label),g=groups.get(key)??{ownerId:r.ownerId,label:r.label,count:0,total:0,missing:0,idealTotal:0,idealCount:0,comparableActual:0};
 const a=w.activities.find(a=>a.id===r.activityId)!;const prior=a.deliveries?.filter(d=>!d.returnedAt&&d.readyAt<r.at).sort((a,b)=>a.readyAt.localeCompare(b.readyAt)).at(-1)?.readyAt;const logs=metricLogs(a).filter(l=>l.at<=r.at&&(!prior||l.at>prior)&&(l.ownerId??a.ownerId)===r.ownerId);const measured=r.delivery.executionMinutes??(logs.length?logs.reduce((n,l)=>n+l.minutes,0):null);if(measured===null)g.missing++;else{g.count++;g.total+=measured;const ideal=r.delivery.idealMinutes??r.delivery.productionMinutes;if(ideal!==undefined){g.idealCount++;g.idealTotal+=ideal;g.comparableActual+=measured;}}groups.set(key,g);
 }return [...groups.values()].map(g=>({...g,average:g.count?g.total/g.count:null,idealAverage:g.idealCount?g.idealTotal/g.idealCount:null,balance:g.idealCount?g.idealTotal-g.comparableActual:null,averageBalance:g.idealCount?(g.idealTotal-g.comparableActual)/g.idealCount:null}));
}

export type ExecutionGroup=ReturnType<typeof executionAverages>[number];
// Aggregate the original totals. Never average service means or percentages.
export function executionTotals(groups:ExecutionGroup[]){
 const sum=(key:'count'|'total'|'missing'|'idealCount'|'idealTotal'|'comparableActual')=>groups.reduce((n,g)=>n+g[key],0);
 const count=sum('count'),measuredTotal=sum('total'),missing=sum('missing'),comparableCount=sum('idealCount'),idealTotal=sum('idealTotal'),actualTotal=sum('comparableActual');
 return {count,measuredTotal,missing,comparableCount,idealTotal,actualTotal,
  average:comparableCount?actualTotal/comparableCount:null,idealAverage:comparableCount?idealTotal/comparableCount:null,
  balance:comparableCount?idealTotal-actualTotal:null,efficiency:comparableCount&&actualTotal>0?idealTotal/actualTotal*100:null};
}

// Public celebration contains production aggregates only, never execution logs.
export function monthlySpotlight(w:Workspace,today=dateKey()){
 const month=today.slice(0,7),results=w.people.filter(p=>!isHolding(p)&&!isLeader(p)).map(p=>({p,...monthProduction(w,p.id,month,'all',today)}));
 const candidates=results.flatMap(m=>{
  const average=m.average??m.partialAverage,level=m.level??m.partialLevel;
  if(!level||average===null||average<=0||!m.completed)return [];
  const baseline=level.from||m.baselineTarget;
  return [{id:m.p.id,name:m.p.name,level:{key:level.key,label:level.label},average,
   baseline,baselineLabel:level.from?level.label:'VIP',ratio:average/baseline,
   days:m.incompleteDays?m.partialDays:m.evaluatedDays,limitedHistory:m.incompleteDays>0}];
 });
 const rank=(key:string)=>LEVELS.findIndex(l=>l.key===key);
 candidates.sort((a,b)=>rank(b.level.key)-rank(a.level.key)||b.ratio-a.ratio);
 const first=candidates[0],winners=first?candidates.filter(c=>c.level.key===first.level.key&&Math.abs(c.ratio-first.ratio)<1e-9):[];
 return {month,status:winners.length?'ready' as const:'awaiting' as const,comparisonIncomplete:results.some(m=>m.incompleteDays>0),participantCount:candidates.length,winners};
}
export type MonthlySpotlight=ReturnType<typeof monthlySpotlight>;
