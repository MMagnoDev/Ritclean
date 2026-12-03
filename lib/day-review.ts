import {dateKey, hours, shiftDate, type Workspace} from './model';
import {dayTotals, type WorkDay, type TimelineRow} from './day-tracking';
import {completedMaterials} from './performance';
import {plannedDay} from './production-day';

export const REVIEW_LIMITS = {pause:90, gap:20, repeatedGap:10, repeatCount:3};
type Switch = {from:string; to:string; start:string; end:string; gap:number; pause:number};

export function taskTransitions(rows: TimelineRow[], d: WorkDay) {
  const list: Switch[] = [];
  let previous: TimelineRow | undefined, gap=0, pause=0;
  for (const row of rows) {
    if (row.kind === 'break') { pause+=row.minutes; continue; }
    if (row.kind === 'gap') { gap+=row.minutes; continue; }
    if (previous && (previous.activityId !== row.activityId || d.completions?.some(c=>c.activityId===previous!.activityId && c.at>=previous!.end && c.at<=row.start))) {
      list.push({from:previous.label,to:row.label,start:previous.end,end:row.start,gap,pause});
    }
    previous=row; gap=0; pause=0;
  }
  return list;
}
export function dayReview(w: Workspace, owner: string, day: string, now = new Date().toISOString(), records=completedMaterials(w.activities), calendar=false) {
  const allSessions=(w.workDays??[]).filter(d=>d.ownerId===owner);
  const start=new Date(day+'T00:00:00-03:00').toISOString(),end=new Date(shiftDate(day,1)+'T00:00:00-03:00').toISOString();
  const sessions=allSessions.filter(d=>calendar
    ? (d.startedAt>=start&&d.startedAt<end)||(d.endedAt&&d.endedAt>=start&&d.endedAt<end)||
      d.segments.some(s=>s.startedAt<end&&(s.endedAt??(d.day<dateKey(new Date(now))?s.startedAt:now))>=start)
    : plannedDay(d)===day);
  const totals=sessions.map(d=>{
    const total=dayTotals(d,now);
    if(!calendar)return total;
    const rows=total.rows.filter(r=>r.start<end&&r.end>start).map(r=>{
      const from=r.start>start?r.start:start,to=r.end<end?r.end:end;
      return {...r,start:from,end:to,minutes:(Date.parse(to)-Date.parse(from))/60000};
    });
    const sum=(kind:TimelineRow['kind'])=>rows.filter(r=>r.kind===kind).reduce((n,r)=>n+r.minutes,0);
    return {...total,rows,active:sum('activity'),breaks:sum('break'),correction:rows.reduce((n,r)=>n+(r.correction?r.minutes:0),0)};
  });
  const transitions=sessions.flatMap((s,i)=>taskTransitions(totals[i].rows,s));
  const materials=records.filter(m=>{
    if (m.ownerId!==owner) return false;
    if(calendar)return m.day===day;
    const source=allSessions.find(d=>d.completions?.some(c=>c.activityId===m.activityId&&Math.abs(Date.parse(c.at)-Date.parse(m.at))<1000))
      ?? allSessions.find(d=>d.startedAt<=m.at && (d.endedAt??now)>=m.at);
    return (source ? plannedDay(source) : m.day)===day;
  });
  const breaks=totals.reduce((n,t)=>n+t.breaks,0),gap=transitions.reduce((n,t)=>n+t.gap,0);
  const active=totals.reduce((n,t)=>n+t.active,0), closed=sessions.length>0&&sessions.every(d=>!!d.endedAt&&(!calendar||d.endedAt<end));
  const unknown=materials.filter(m=>m.minutes===null).length;
  const missingTime=materials.filter(m=>m.delivery.executionMinutes==null&&!sessions.some(d=>d.segments.some(s=>s.kind==='activity'&&s.activityId===m.activityId))).length;
  const produced=materials.reduce((n,m)=>n+(m.minutes??0),0);
  const ideal=materials.reduce((n,m)=>n+(m.delivery.idealMinutes??m.minutes??0),0);
  const alerts:{source:'Colaborador'|'Atividade';text:string}[]=[];
  if(breaks>REVIEW_LIMITS.pause)alerts.push({source:'Colaborador',text:'Conferir os motivos das pausas registradas ('+hours(breaks)+').'});
  if(transitions.some(t=>t.gap>=REVIEW_LIMITS.gap))alerts.push({source:'Colaborador',text:'Revisar a preparação do próximo trabalho nas transições de 20 min ou mais.'});
  if(transitions.filter(t=>t.gap>=REVIEW_LIMITS.repeatedGap).length>=REVIEW_LIMITS.repeatCount)alerts.push({source:'Colaborador',text:'Verificar o fluxo da fila. Houve pelo menos três transições de 10 min ou mais.'});
  if(totals.some(t=>t.incomplete))alerts.push({source:'Colaborador',text:'Conferir a jornada que ficou sem encerramento.'});
  if(missingTime)alerts.push({source:'Atividade',text:missingTime+' entrega(s) sem registro de execução. Conferir o uso do cronômetro.'});
  if(unknown)alerts.push({source:'Atividade',text:unknown+' entrega(s) sem tempo de produção cadastrado. Conferir o planejamento.'});
  const transfers=(w.transferRequests??[]).filter(r=>r.owner===owner&&r.day===day).map(({id,label,reason,minutes,state,by,at,replacements})=>({id,label,reason,minutes,state,by,at,replaced:replacements?.reduce((sum,a)=>sum+a.minutes,0)}));
  return {day,transfers,closed,startedAt:sessions.map(s=>s.startedAt).sort()[0]??null,endedAt:closed?sessions.map(s=>s.endedAt!).sort().at(-1)??null:null,tracked:sessions.length>0,completed:materials.length,produced,ideal,unknown,missingTime,
    correction:totals.reduce((n,t)=>n+t.correction,0),active:sessions.length?active:null,breaks,gap,transitions,alerts,
    breaksCount:totals.reduce((n,t)=>n+t.rows.filter(r=>r.kind==='break').length,0),
    open:sessions.some(s=>!s.endedAt&&s.day===dateKey(new Date(now)))};
}
export type DayReview=ReturnType<typeof dayReview>;
