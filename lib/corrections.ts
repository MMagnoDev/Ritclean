import {activityLabel, dateKey, isClosed, isHolding, required, uid, validDate, type Activity, type Command, type Workspace} from './model.ts';

export type Correction = {assignedTo?:string; sourceId:string; item:string; instructions:string; requestedBy:string};

export function scheduleCorrection(previous:Workspace,c:Command,by:string,at:string,actorId?:string) {
  const source=previous.activities.find(a=>a.id===c.id&&!a.deleted&&!a.correction);
  if(!source)throw new Error('Selecione a tarefa original a corrigir.');
  const owner=previous.people.find(p=>p.id===c.ownerId&&!isHolding(p));
  if(!owner)throw new Error('Selecione o designer responsável pela correção.');
  const scheduled=validDate(c.scheduled),instructions=required(c.instructions,'o item e o ajuste necessário',2000);
  if(scheduled<dateKey(new Date(at))||(owner.id!=='magno'&&[0,6].includes(new Date(scheduled+'T12:00Z').getUTCDay())))throw new Error('Escolha hoje ou um dia útil futuro para a correção.');
  if(previous.activities.some(a=>!a.deleted&&!isClosed(a)&&a.correction?.sourceId===source.id&&a.correction.instructions===instructions&&a.ownerId===owner.id&&a.scheduled===scheduled))throw new Error('Esta correção já está na agenda do designer.');
  const w=structuredClone(previous);
  const correction={assignedTo:owner.id,sourceId:source.id,item:activityLabel(source),instructions,requestedBy:by};
  const activity:Activity={id:uid(),projectId:source.projectId,stage:source.stage,correction,ownerId:owner.id,
    scheduled,due:scheduled,estimate:0,status:'todo',priority:source.priority,createdAt:at,decisions:[],logs:[],timer:null};
  w.activities.push(activity);
  for(const activityId of [source.id,activity.id])w.events.push({id:uid(),activityId,at,
    text:'Correção de '+correction.item+' agendada por '+by+' para '+owner.name+' em '+scheduled.split('-').reverse().join('/')+'. '+instructions,...(actorId?{actorId}:{})});
  return w;
}
