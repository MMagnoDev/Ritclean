import {isLeader,isHolding,dateKey,shiftDate,type Workspace} from './model';
import {closedJourneyProduction} from './journey-production';
import {dailyProduction} from './performance';

export type DailyTimeSummary={day:string;asOf:number;workedSeconds:number;runningTimers:number;correctionSeconds?:number;correctionTimers?:number;plannedMinutes:number;producedMinutes:number;targetMinutes:number;closed?:ReturnType<typeof closedJourneyProduction>;unknownDeliveries:number};
const dayStart=(day:string)=>Date.parse(day+'T00:00:00-03:00');
const overlap=(start:number,end:number,from:number,to:number)=>Math.max(0,Math.min(end,to)-Math.max(start,from))/1000;

// Only these current-day aggregates are shared with the team. Full logs and
// historical performance remain behind the leadership PIN.
export function dailyTimeSummaries(w:Workspace,now=Date.now()):Record<string,DailyTimeSummary>{
 if(w.settings.metricsStartAt&&now<Date.parse(w.settings.metricsStartAt))return {};
 const day=dateKey(new Date(now)),from=dayStart(day),to=Math.min(now,dayStart(shiftDate(day,1)));
 return Object.fromEntries(w.people.filter(p=>!isHolding(p)&&!isLeader(p)).map(p=>{
  let workedSeconds=0,runningTimers=0,correctionSeconds=0,correctionTimers=0;
  for(const a of w.activities){
   for(const log of a.logs){
    if((log.ownerId??a.ownerId)!==p.id||log.note!=='Cronômetro')continue;
    const end=Date.parse(log.at);
    const seconds=overlap(end-log.minutes*60000,end,from,to);
    if(a.correction)correctionSeconds+=seconds;else workedSeconds+=seconds;
   }
   if(a.ownerId===p.id&&a.timer&&!a.deleted){
    const seconds=overlap(Date.parse(a.timer.at),now,from,to);
    if(a.correction){correctionSeconds+=seconds;correctionTimers++;}
    else{workedSeconds+=seconds;runningTimers++;}
   }
  }
  const production=dailyProduction(w,p.id,day,'all',day);
  return [p.id,{day,asOf:now,workedSeconds,runningTimers,correctionSeconds,correctionTimers,closed:closedJourneyProduction(w,p.id,day),plannedMinutes:production.planned,producedMinutes:production.produced,targetMinutes:production.target,unknownDeliveries:production.unknown}];
 }));
}
export function dailyWorkedSeconds(summary:DailyTimeSummary,now=Date.now(),correction=false){
 const seconds=correction?(summary.correctionSeconds??0):summary.workedSeconds,timers=correction?(summary.correctionTimers??0):summary.runningTimers;
 return Math.max(0,Math.floor(seconds+Math.max(0,Math.min(now,dayStart(shiftDate(summary.day,1)))-summary.asOf)/1000*timers));
}
