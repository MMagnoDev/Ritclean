import type {Activity,Command,Workspace} from './model';
export type TimeAudit={id:string;at:string;action:'start'|'pause'|'complete'|'reset'|'cycle';by:string;ownerId:string;label:string;reason:string;cycle:string;elapsedMinutes?:number};
export function currentExecutionLogs(a:Activity){
 const boundary=a.executionCycleStartedAt??a.deliveries?.at(-1)?.readyAt;
 return a.logs.filter(l=>(l.ownerId??a.ownerId)===a.ownerId&&(!boundary||l.at>boundary));
}
export function currentExecutionMinutes(a:Activity,now=Date.now()){
 if(!['todo','doing','changes','queued'].includes(a.status))return 0;
 return (a.recordedMinutes??currentExecutionLogs(a).reduce((n,l)=>n+l.minutes,0))+(a.timer?Math.max(0,(now-Date.parse(a.timer.at))/60000):0);
}
export function periodExecutionMinutes(activities:Activity[],start:string,end:string,now=Date.now()){
 const from=Date.parse(start+'T00:00:00-03:00'),to=Math.min(now,Date.parse(end+'T23:59:59.999-03:00')+1);
 const overlap=(s:number,e:number)=>Math.max(0,Math.min(e,to)-Math.max(s,from))/60000;
 return activities.reduce((total,a)=>total+a.logs.reduce((n,l)=>n+(l.note==='Cronômetro'?overlap(Date.parse(l.startedAt??l.at)-(l.startedAt?0:l.minutes*60000),Date.parse(l.at)):l.metricsRetained&&Date.parse(l.at)>=from&&Date.parse(l.at)<to?l.minutes:0),0)+(a.timer?overlap(Date.parse(a.timer.at),now):0),0);
}
export function resetExecutionMetrics(previous:Workspace,at=new Date().toISOString()){
 if(previous.settings.executionResetAt)return previous;
 const w=structuredClone(previous);w.settings.executionResetAt=at;
 w.workDays=(w.workDays??[]).filter(d=>d.ownerId==='rafael');delete w.dailySummaries;
 for(const a of w.activities){
  a.logs=a.logs.filter(l=>(l.ownerId??a.ownerId)==='rafael');
  for(const d of a.deliveries??[])if(d.readyBy!=='rafael'){delete d.executionMinutes;d.executionExcluded=true;}
  if(a.ownerId!=='rafael'){
   a.timer=null;a.executionCycleStartedAt=at;delete a.recordedMinutes;
   if(a.status==='doing')a.status=a.workKind==='revision'?'changes':'todo';
   a.timeAudit??=[];a.timeAudit.push({id:crypto.randomUUID(),at,action:'reset',by:'Proprietário',ownerId:a.ownerId,label:'Reset das métricas de execução',reason:'Reset autorizado em 24/11/2026. Reinicie o dia e a atividade com seu PIN.',cycle:at});
  }
 }
 return w;
}
export function recordTimeAudit(before:Workspace,w:Workspace,c:Command,by:string,at:string){
 for(const a of w.activities){
  const old=before.activities.find(x=>x.id===a.id);if(!old)continue;
  const newStart=!!a.timer&&(!old.timer||old.timer.at!==a.timer.at);
  const stopped=!!old.timer&&(!a.timer||old.timer.at!==a.timer.at);
  const completed=c.type==='ready'&&c.id===a.id;
  const cycle=a.executionCycleStartedAt!==old.executionCycleStartedAt;
  if(!newStart&&!stopped&&!completed&&!cycle)continue;
  a.timeAudit??=[];
  const add=(action:TimeAudit['action'],label:string,ownerId=old.ownerId)=>a.timeAudit!.push({id:crypto.randomUUID(),at,action,by,ownerId,label,reason:typeof c.reason==='string'?c.reason:typeof c.note==='string'?c.note:'',cycle:old.executionCycleStartedAt??old.createdAt,...(action==='complete'?{elapsedMinutes:a.deliveries?.at(-1)?.executionMinutes??0}:{})});
  if(stopped&&!completed)add('pause','Execução pausada · '+c.type);
  if(completed)add('complete','Execução concluída; tempo salvo no histórico');
  if(cycle&&!completed)add('cycle','Novo ciclo de execução · contador zerado',a.ownerId);
  if(newStart)add('start','Atividade iniciada com PIN do responsável',a.ownerId);
 }
}
