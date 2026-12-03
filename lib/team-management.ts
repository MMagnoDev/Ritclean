import {isHolding,stopTimer,snapshotOwners,uid,type Workspace,type Command} from './model';

// Called only after a fresh PIN check. One version-guarded workspace write
// removes the active person and transfers every assignment together.
export function removePerson(previous:Workspace,c:Command,by:string,actorId?:string,at=new Date().toISOString()):Workspace{
 const person=previous.people.find(p=>p.id===c.id);
 if(!person||isHolding(person))throw new Error('Selecione um colaborador ativo. Os setores de espera não podem ser excluídos.');
 if(c.confirmedName!==person.name)throw new Error('Digite o nome do colaborador para confirmar a exclusão.');
 const assigned=previous.activities.filter(a=>a.ownerId===person.id);
 const unresolved=assigned.find(a=>!previous.people.some(p=>isHolding(p)&&p.agency===previous.projects.find(p=>p.id===a.projectId)?.agency));
 if(unresolved)throw new Error('Defina Clean ou Minimum na empresa do projeto '+(previous.projects.find(p=>p.id===unresolved.projectId)?.name??'sem empresa')+' antes de excluir o colaborador.');
 const w=structuredClone(previous);
 for(const a of w.activities.filter(a=>a.ownerId===person.id)){
  const sector=w.people.find(p=>isHolding(p)&&p.agency===w.projects.find(p=>p.id===a.projectId)?.agency)!;
  stopTimer(a,at);snapshotOwners(a);
  a.ownerId=sector.id;
  if(['todo','doing','changes','queued'].includes(a.status)){a.status='queued';a.scheduled='';}
  w.events.push({id:uid(),activityId:a.id,at,text:`Colaborador ${person.name} excluído da equipe por ${by}. Responsabilidade encaminhada para ${sector.name}, aguardando nova designação. Histórico e arquivos preservados.`,...(actorId?{actorId}:{})});
 }
 for(const d of w.workDays??[])if(d.ownerId===person.id&&!d.endedAt){for(const segment of d.segments)if(!segment.endedAt){segment.endedAt=at;segment.endReason='Colaborador removido da equipe';}d.endedAt=at;}
 w.settings.owners=w.settings.owners.map(id=>id===person.id?'holding-clean':id);
 w.archivedPeople??=[];w.archivedPeople.push({...person,removedAt:at,removedBy:by});
 w.people=w.people.filter(p=>p.id!==person.id);
 return w;
}
