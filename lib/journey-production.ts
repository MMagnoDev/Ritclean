import type {Workspace} from './model';
import {completedMaterials,type CompletedMaterial} from './performance';
import {plannedDay} from './production-day';

export type ClosedProduction={minutes:number;count:number;unknown:number};

export function journeyMaterials(w:Workspace,owner:string,day:string,rows:CompletedMaterial[],now:string):CompletedMaterial[]{
 const sessions=(w.workDays??[]).filter(d=>d.ownerId===owner);
 return rows.filter(m=>{
   if(m.ownerId!==owner)return false;
   const session=sessions.find(d=>d.completions?.some(c=>c.activityId===m.activityId&&Math.abs(Date.parse(c.at)-Date.parse(m.at))<1000))
     ??sessions.find(d=>d.startedAt<=m.at&&(d.endedAt??now)>=m.at&&d.segments.some(s=>s.activityId===m.activityId));
   return (session?plannedDay(session):m.scheduled||m.day)===day;
 });
}

export function closeProduction(w:Workspace,owner:string,day:string,at:string):ClosedProduction{
 const materials=journeyMaterials(w,owner,day,completedMaterials(w.activities,at),at);
 return {minutes:materials.reduce((sum,m)=>sum+(m.minutes??0),0),count:materials.length,unknown:materials.filter(m=>m.minutes===null).length};
}

export function closedJourneyProduction(w:Workspace,owner:string,day:string){
 const sessions=(w.workDays??[]).filter(d=>d.ownerId===owner&&plannedDay(d)===day);
 if(!sessions.length||sessions.some(d=>!d.endedAt||d.incomplete))return null;
 const last=sessions.sort((a,b)=>a.endedAt!.localeCompare(b.endedAt!)).at(-1)!;
 return last.closedProduction??closeProduction(w,owner,day,last.endedAt!);
}
