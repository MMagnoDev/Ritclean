import {activityLabel, inProduction, isHolding, shiftDate, type Workspace} from './model';
import {plannedMinutesByDay, dayPlanKey} from './day-plan';
import {completedMaterials} from './performance';
import {journeyEvidence} from './journey-evidence';
import {isWeekday, weekdayProductionTarget} from './production-goals';

export function productionWeek(day:string){
  const month=day.slice(0,7);
  const start=1+7*Math.floor((Number(day.slice(8))-1)/7);
  const last=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate();
  const key=(n:number)=>month+'-'+String(n).padStart(2,'0');
  return {from:key(start),to:key(Math.min(start+6,last))};
}

export function productionWeekRows(w:Workspace,day:string,now=Date.now(),activityIds?:Set<string>){
  const {from,to}=productionWeek(day);
  const inside=(date:string)=>date>=from&&date<=to;
  const days:string[]=[];
  for(let date=from;date<=to;date=shiftDate(date,1))days.push(date);
  const workdays=days.filter(isWeekday).length;
  const planned=w.planTotals??plannedMinutesByDay(w);
  const deliveries=completedMaterials(w.activities).filter(d=>inside(d.day)&&Date.parse(d.at)<=now);
  return w.people.filter(p=>!isHolding(p)).map(p=>{
    const pending=w.activities.filter(a=>a.ownerId===p.id&&inside(a.scheduled)&&inProduction(a)&&!a.correction);
    const credits=deliveries.filter(d=>d.ownerId===p.id);
    const evidence=journeyEvidence(w,p.id,'all',now,activityIds);
    return {person:p,planned:days.reduce((sum,d)=>sum+(planned[dayPlanKey(p.id,d)]??0),0),
      pending:pending.reduce((sum,a)=>sum+a.estimate,0),produced:credits.reduce((sum,d)=>sum+(d.minutes??0),0),
      unknown:credits.filter(d=>d.minutes===null).length,actual:days.reduce((sum,d)=>sum+(evidence.elapsed.get(d)??0),0),
      capacity:workdays*p.capacity*60/5,
      longTasks:pending.filter(a=>a.estimate>weekdayProductionTarget(p.id,a.scheduled)).map(a=>({id:a.id,day:a.scheduled,label:activityLabel(a),minutes:a.estimate}))};
  });
}
export type ProductionWeekRow=ReturnType<typeof productionWeekRows>[number];
