import {PLAN_START,releaseBlock} from './day-plan.ts';
import {dateKey,inProduction,isHolding,isLeader,type Workspace} from './model';
export const plannedDay=(d:{day:string;productionDay?:string})=>d.productionDay??d.day;
export function pendingProduction(w:Workspace,ownerId:string,day:string){return w.activities.filter(a=>a.ownerId===ownerId&&inProduction(a)&&a.scheduled<=day);}
export function nextProductionDay(w:Workspace,ownerId:string){return w.activities.filter(a=>a.ownerId===ownerId&&inProduction(a)).map(a=>a.scheduled).sort()[0]??null;}
export function productionStartBlock(w:Workspace,id:string,today=dateKey(),starting=true){
 const a=w.activities.find(a=>a.id===id);if(!a||(!w.settings.executionResetAt&&today<PLAN_START)||isLeader(w.people.find(p=>p.id===a.ownerId)))return '';
 const d=w.workDays?.find(d=>d.ownerId===a.ownerId&&!d.endedAt);
 if(starting&&today>=PLAN_START){const blocked=releaseBlock(w,a.ownerId,d?plannedDay(d):a.scheduled);if(blocked)return blocked;}
 if(!d)return 'Inicie as atividades do dia na sua aba antes de dar start.';
 const day=plannedDay(d);
 if(a.scheduled!==day)return 'Conclua e encerre o dia de produção '+day.split('-').reverse().join('/')+' antes de iniciar outro dia.';
 const older=pendingProduction(w,a.ownerId,day).filter(t=>t.scheduled<day);
 if(older.length){
  const list=older.slice(0,3).map(t=>`${w.projects.find(p=>p.id===t.projectId)?.name??'Atividade'} (${t.scheduled.split('-').reverse().join('/')})`).join(', ');
  return `Há ${older.length} atividade(s) pendente(s) de dia anterior (${list}${older.length>3?'…':''}). O suporte deve reagendar ou mover antes deste início.`;
 }
 return '';
}
export type ProductionAttention={ownerId:string;name:string;productionDay:string;lastCompletedAt:string;minutes:number;pending:number;incomplete:boolean;reason:string};
export function productionAttention(w:Workspace,now=Date.now()):ProductionAttention[]{
 if(!w.settings.executionResetAt)return [];
 return w.people.filter(p=>!isHolding(p)&&!isLeader(p)).flatMap(p=>{
  const d=w.workDays?.find(d=>d.ownerId===p.id&&!d.endedAt);if(!d)return [];
  const pending=pendingProduction(w,p.id,plannedDay(d));if(!pending.length)return [];
  const last=d.completions?.at(-1);if(!last||w.activities.some(a=>a.ownerId===p.id&&a.timer))return [];
  if(d.segments.some(s=>s.kind==='activity'&&s.startedAt>=last.at))return [];
  const minutes=(now-Date.parse(last.at))/60000;if(minutes<=60)return [];
  const segment=d.segments.at(-1);
  return [{ownerId:p.id,name:p.name,productionDay:plannedDay(d),lastCompletedAt:last.at,minutes:Math.floor(minutes),pending:pending.length,incomplete:plannedDay(d)<dateKey(new Date(now)),reason:segment?.kind==='break'&&!segment.endedAt?segment.reason??segment.label:''}];
 }).sort((a,b)=>b.minutes-a.minutes);
}
