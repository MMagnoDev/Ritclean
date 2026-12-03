import {activityLabel,dateKey,inProduction,type Workspace} from './model';
import {dayPlanKey,needsLeaderApproval,planStatus,releaseReceipt} from './day-plan';
import {taskTransitions} from './day-review';
import {dayTimeline} from './day-tracking';
import {plannedDay} from './production-day';
import {closedJourneyProduction,journeyMaterials} from './journey-production';
import {completedMaterials} from './performance';

type JourneyEvent={
 id:string;at:string;end?:string;kind:'session'|'activity'|'completion'|'break'|'gap';
 label:string;detail?:string;estimate?:number;actual?:number;credit?:number;ongoing?:boolean;correction?:boolean;
};
const minutesBetween=(start?:string,end?:string)=>start&&end&&end>=start?(Date.parse(end)-Date.parse(start))/60000:null;

export function journeyReport(w:Workspace,owner:string,day:string,now=new Date().toISOString()){
 const key=dayPlanKey(owner,day),all=(w.workDays??[]).filter(d=>d.ownerId===owner);
 const sessions=all.filter(d=>plannedDay(d)===day).sort((a,b)=>a.startedAt.localeCompare(b.startedAt));
 const first=sessions[0],last=sessions.at(-1);
 const history=w.fillHistory?.[key]??[],changes=w.planChanges?.[key]??[];
 const receipt=first?.planRelease??releaseReceipt(w,owner,day,first?.startedAt);
 const cycle=receipt?history.find(c=>c.releasedAt===receipt.at):history.filter(c=>!first||c.startedAt&&c.startedAt<=first.startedAt).at(-1);
 const approval=receipt?.leaderApproval??cycle?.leaderApproval;
 const allowedAt=needsLeaderApproval(day)?approval?.at:receipt?.at;
 const knownPlan=first&&changes.filter(c=>c.at<=first.startedAt).at(-1);
 const plannedAtStart=first?.plannedAtStart??knownPlan?.after??null;
 const byId=new Map(w.activities.map(a=>[a.id,a]));
 const projects=new Map(w.projects.map(p=>[p.id,p.name]));
 const events:JourneyEvent[]=[];
 let active=0,corrections=0,pauses=0,gaps=0,firstTask:string|undefined;
 const rows=journeyMaterials(w,owner,day,completedMaterials(w.activities),now);
 const closed=closedJourneyProduction(w,owner,day);
 const returnedAfterClose=last?.endedAt&&closed?journeyMaterials(w,owner,day,completedMaterials(w.activities,last.endedAt),last.endedAt)
  .filter(m=>m.delivery.returnedAt&&m.delivery.returnedAt>last.endedAt!)
  .map(m=>({id:m.delivery.id,at:m.delivery.returnedAt!,label:m.label,minutes:m.minutes})):[];
 const deliveryNear=(id:string,at:string)=>rows.find(m=>m.activityId===id&&Math.abs(Date.parse(m.at)-Date.parse(at))<1000);
 for(const d of sessions){
  events.push({id:d.id+'-start',at:d.startedAt,kind:'session',label:'Início da jornada'});
  const segments=new Map(d.segments.map(s=>[s.id,s]));
  const timeline=dayTimeline(d,now);
  gaps+=taskTransitions(timeline,d).reduce((sum,t)=>sum+t.gap,0);
  for(const r of timeline){
   const seg=segments.get(r.id);
   const stopped=seg?.endedAt??(r.kind==='gap'&&!r.ongoing?r.end:undefined);
   if(r.kind==='activity'){
    firstTask??=r.start;
    if(r.correction)corrections+=r.minutes;else active+=r.minutes;
   }else if(r.kind==='break')pauses+=r.minutes;
   events.push({id:r.id,kind:r.kind,at:r.start,end:stopped,ongoing:r.ongoing,label:r.label,detail:r.endReason??r.reason,
    actual:r.minutes,estimate:seg?.estimateAtStart,correction:r.correction});
  }
  for(const c of d.completions??[]){
   if(deliveryNear(c.activityId,c.at))continue;
   const a=byId.get(c.activityId);
   events.push({id:c.id,kind:'completion',at:c.at,label:[a&&projects.get(a.projectId),c.label].filter(Boolean).join(' · '),
    ...(a?.correction?{credit:0,correction:true}:{}),detail:c.tracked?undefined:'Sem início de atividade registrado'});
  }
  if(d.endedAt)events.push({id:d.id+'-end',at:d.endedAt,kind:'session',label:d.incomplete?'Encerramento incompleto':'Encerramento da jornada'});
 }
 for(const m of rows){
  events.push({id:m.key+'-delivery',kind:'completion',at:m.at,label:[projects.get(m.projectId),m.label].filter(Boolean).join(' · '),
   estimate:m.delivery.idealMinutes??m.minutes??undefined,actual:m.delivery.executionMinutes,credit:m.minutes??undefined});
 }
 // Older timer entries may survive without a recorded work session. Never infer clock-in from a task.
 let legacyTimers=0;
 for(const a of w.activities){
  for(const l of a.logs){
   if(l.note!=='Cronômetro'||(l.ownerId??a.ownerId)!==owner||dateKey(new Date(l.at))!==day)continue;
   if(all.some(d=>d.segments.some(s=>s.activityId===a.id&&s.startedAt<=l.at&&(!s.endedAt||Date.parse(l.at)<=Date.parse(s.endedAt)+1000))))continue;
   legacyTimers++;
   if(a.correction)corrections+=l.minutes;else active+=l.minutes;
   if(l.startedAt&&(!firstTask||l.startedAt<firstTask))firstTask=l.startedAt;
   events.push({id:l.id,kind:'activity',at:l.startedAt??l.at,end:l.at,label:[projects.get(a.projectId),activityLabel(a)].filter(Boolean).join(' · '),
    detail:l.startedAt?'Cronômetro histórico':'Somente o fim do cronômetro foi registrado',actual:l.minutes,correction:!!a.correction});
  }
 }
 const rank=(e:JourneyEvent)=>e.kind==='session'?(e.id.endsWith('-end')?5:0):({completion:1,gap:2,break:3,activity:4})[e.kind];
 events.sort((a,b)=>a.at.localeCompare(b.at)||rank(a)-rank(b));
 const hasTiming=!!first||legacyTimers>0,plan=planStatus(w,owner,day);
 return {closed,returnedAfterClose,events,history,receipt,approval,cycle,changes,allowedAt,firstTask,day,plannedAtStart,reconstructed:first?.plannedAtStart==null&&plannedAtStart!==null,
  startedAt:first?.startedAt,endedAt:sessions.length&&sessions.every(d=>d.endedAt&&!d.incomplete)?last?.endedAt:undefined,
  incomplete:sessions.some(d=>d.incomplete||!d.endedAt&&d.day<dateKey(new Date(now))),
  plan,firstFillAt:history.find(c=>c.startedAt)?.startedAt,
  fillDuration:minutesBetween(cycle?.startedAt,receipt?.at),approvalWait:minutesBetween(receipt?.at,approval?.at),
  startWait:minutesBetween(allowedAt,first?.startedAt),firstTaskWait:minutesBetween(first?.startedAt,firstTask),
  deliveredActual:rows.some(m=>m.delivery.executionMinutes!=null)?rows.reduce((n,m)=>n+(m.delivery.executionMinutes??0),0):null,
  missingDeliveredActual:rows.filter(m=>m.delivery.executionMinutes==null).length,produced:rows.reduce((n,m)=>n+(m.minutes??0),0),ideal:rows.reduce((n,m)=>n+(m.delivery.idealMinutes??m.minutes??0),0),
  unknownCredit:rows.some(m=>m.minutes===null),unknownIdeal:rows.some(m=>m.minutes===null&&m.delivery.idealMinutes==null),
  active:hasTiming?active:null,corrections:hasTiming?corrections:null,pauses:first?pauses:null,gaps:first?gaps:null,completed:rows.length,
  pending:w.activities.filter(a=>!a.correction&&a.ownerId===owner&&a.scheduled===day&&inProduction(a)).length};
}
