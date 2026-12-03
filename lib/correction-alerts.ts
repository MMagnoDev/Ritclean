import {dateKey,isClosed,isHolding,isLeader,personName,type Workspace} from './model.ts';

export function correctionRecords(w:Workspace){
  const people=[...w.people,...(w.archivedPeople??[])];
  const projects=new Map(w.projects.map(p=>[p.id,p.name]));
  // The original assignment was stored in the scheduling event before assignedTo was added.
  const legacyEvents=new Map<string,string>();
  const legacyIds=new Set(w.activities.filter(a=>a.correction&&!a.correction.assignedTo&&!a.deleted).map(a=>a.id));
  if(legacyIds.size)for(const e of w.events){
    if(legacyIds.has(e.activityId)&&!legacyEvents.has(e.activityId)&&e.text.startsWith('Correção de '))legacyEvents.set(e.activityId,e.text);
  }
  return w.activities.flatMap(a=>{
    const c=a.correction;
    if(!c||a.deleted)return [];
    const event=legacyEvents.get(a.id);
    const assigned=c.assignedTo??(event&&people.find(p=>event.startsWith('Correção de '+c.item+' agendada por '+c.requestedBy+' para '+p.name+' em '))?.id)??a.deliveries?.at(-1)?.readyBy??a.ownerId;
    const worked=new Map<string,number>();
    for(const l of a.logs){
      if(l.note!=='Cronômetro')continue;
      const owner=l.ownerId??a.ownerId;
      worked.set(owner,(worked.get(owner)??0)+l.minutes);
    }
    const delivery=a.deliveries?.at(-1);
    if(delivery?.executionMinutes!=null&&!worked.has(delivery.readyBy))worked.set(delivery.readyBy,delivery.executionMinutes);
    if(a.timer&&!worked.has(a.ownerId))worked.set(a.ownerId,0);
    const state=isClosed(a)?'Concluída':a.timer?'Em execução':worked.size?'Pausada':a.scheduled?'Agendada':'Aguardando programação';
    return [{id:a.id,assigned,name:personName(w,assigned),day:dateKey(new Date(a.createdAt)),createdAt:a.createdAt,
      project:projects.get(a.projectId)??'Projeto',task:c.item,instructions:c.instructions,state,
      currentOwner:a.ownerId,currentName:personName(w,a.ownerId),timer:a.timer?.at,
      work:[...worked].map(([id,minutes])=>({id,name:personName(w,id),minutes}))}];
  });
}
export type CorrectionRecord=ReturnType<typeof correctionRecords>[number];

export function correctionTime(row:CorrectionRecord,now:number){
  const open=row.timer?Math.max(0,(now-Date.parse(row.timer))/60000):0;
  const people=row.work.map(p=>({...p,minutes:p.minutes+(p.id===row.currentOwner?open:0)}));
  return {people,total:people.reduce((n,p)=>n+p.minutes,0)};
}

export function monthlyCorrectionCounts(w:Workspace,records:CorrectionRecord[],month:string){
  const counts=new Map(w.people.filter(p=>!isHolding(p)&&!isLeader(p)).map(p=>[p.id,{id:p.id,name:p.name,total:0,completed:0}]));
  for(const row of records){
    if(row.day.slice(0,7)!==month)continue;
    const count=counts.get(row.assigned)??{id:row.assigned,name:row.name,total:0,completed:0};
    count.total++;
    if(row.state==='Concluída')count.completed++;
    counts.set(row.assigned,count);
  }
  return [...counts.values()].sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name,'pt-BR'));
}
