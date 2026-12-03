import {type Workspace, dateKey} from './model';
import {completedMaterials, executionAverages, executionTotals} from './performance';
export const METRICS_START='2026-11-13T00:00:00-03:00';
export function resetTestMetrics(previous:Workspace){
 if(previous.settings.metricsStartAt)return previous;
 const records=completedMaterials(previous.activities).filter(r=>r.ownerId==='rafael'&&r.stage===0&&r.delivery.serviceId==='preview_full');
 const totals=executionTotals(executionAverages(previous,'2026-11','rafael','0'));
 if(records.length!==3||totals.count!==3||Math.round(totals.actualTotal*60)!==6159||totals.idealTotal!==180)throw new Error('Reset não aplicado: as três prévias precisam corresponder a 1h42min39s reais e 3h ideais.');
 const w=structuredClone(previous),keep=new Set(records.map(r=>r.delivery.id));
 w.settings.metricsStartAt=METRICS_START;w.workDays=[];delete w.dailySummaries;
 const leader=w.people.find(p=>p.id==='rafael');if(leader)leader.role='CEO · Líder';
 for(const a of w.activities){
  a.metricsStartAt=METRICS_START;a.timer=null;
  const kept=(a.deliveries??[]).filter(d=>keep.has(d.id));
  const logs=a.logs.filter(l=>kept.some(d=>{const prior=a.deliveries?.filter(x=>!x.returnedAt&&x.readyAt<d.readyAt).sort((x,y)=>x.readyAt.localeCompare(y.readyAt)).at(-1)?.readyAt;return (l.ownerId??a.ownerId)==='rafael'&&l.at<=d.readyAt&&(!prior||l.at>prior);}));
  for(const d of a.deliveries??[]){d.metricsRetained=keep.has(d.id);d.metricsExcluded=!d.metricsRetained;}
  a.logs=logs.map(l=>({...l,metricsRetained:true}));
  for(const d of a.decisions)d.metricsExcluded=true;
 }
 return w;
}
export function resetReport(w:Workspace){const t=executionTotals(executionAverages(w,'2026-11','rafael','0'));return {applied:!!w.settings.metricsStartAt,startsOn:w.settings.metricsStartAt?dateKey(new Date(w.settings.metricsStartAt)):null,retainedCount:t.count,retainedSeconds:Math.round(t.actualTotal*60),idealMinutes:t.idealTotal,projects:w.projects.length,activities:w.activities.length,runningTimers:w.activities.filter(a=>a.timer).length};}
