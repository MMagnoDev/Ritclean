import {selectedArts,serviceById,servicePlan} from './catalog.ts';
import { CUSTOM_PROCESS_STAGE,customProcessFields,holdAssignments,isHolding, STAGES, STATUS, type Activity, type Command, type DecisionDestination, type Workspace, activityLabel, isClosed, isRevision, required, estimateForStage, validDate, stopTimer, revisions, uid, weekStart, dateKey, stageDefaults, snapshotOwners, revisionLabel, productionDelivery, inProduction, awaitingPlan, plannedService } from './model';

export const SUPPORT_COMMANDS = ['moveCard','submit','returnProduction','nextStep','approve','changes'];
export function movementName(value:unknown){
 const name=required(value,'o nome de quem está movendo',80);
 if(name.length<2||/[\u0000-\u001f\u007f]/.test(name))throw new Error('Informe seu nome corretamente.');
 return name;
}
export function parseDestination(value:unknown):{kind:DecisionDestination['kind'];stage?:number;serviceId?:string}{
 if(value==='ready'||value==='review'||value==='finished')return {kind:value};
 if(typeof value!=='string')throw new Error('Escolha o destino do card.');
 if(value.startsWith('service:')){const service=serviceById(value.slice(8));if(!service)throw new Error('Serviço inválido.');return {kind:service.kind,stage:service.stage,serviceId:service.id};}
 const match=/^(stage|revision|resend):(\d+)$/.exec(value);
 if(!match)throw new Error('Destino inválido.');
 const stage=Number(match[2]);
 if(!STAGES[stage]||(match[1]==='resend'&&stage!==13)||(match[1]==='revision'&&stage===13))throw new Error('Destino inválido.');
 return {kind:match[1] as 'stage'|'revision'|'resend',stage};
}
export function destinationLabel(d:{kind:DecisionDestination['kind'];stage?:number;serviceId?:string;taskName?:string}){
 if(d.taskName&&(d.kind==='stage'||d.kind==='revision'))return (d.kind==='revision'?'Alteração de ':'')+d.taskName;
 if(d.serviceId){const service=serviceById(d.serviceId);return (d.kind==='revision'&&service?.kind!=='revision'?'Alteração de ':'')+(service?.label??STAGES[d.stage!]);}
 return d.kind==='ready'?'Material pronto':d.kind==='review'?'Material enviado':d.kind==='finished'?'Projeto finalizado':d.kind==='resend'?'Reenviar e-mail':d.kind==='revision'?revisionLabel(d.stage!):STAGES[d.stage!];
}

// A new custom assignment gets its own deliveries and production credit.
export function moveDestinationActivity(w:Workspace,source:Activity,stage:number,kind:DecisionDestination['kind']){
 const matches=w.activities.filter(a=>!a.correction&&a.projectId===source.projectId&&a.stage===stage);
 if(stage!==CUSTOM_PROCESS_STAGE)return matches[0];
 if(source.stage===stage&&(kind==='revision'||inProduction(source)||awaitingPlan(source)))return source;
 return kind==='revision'?matches.filter(a=>!a.deleted).at(-1):undefined;
}

// Invoked only after authorizePin in the server route. No secrets from the
// submitted command are copied into the workspace, audit or response.
export function applyMoveCommand(previous:Workspace,c:Command,actorId?:string):Workspace{
 if(c.type!=='moveCard')throw new Error('Movimentação inválida.');
 const s=structuredClone(previous),source=s.activities.find(a=>a.id===c.id);
 if(!source||source.deleted)throw new Error('Card indisponível. Restaure-o antes de mover.');
 if(source.correction)throw new Error('Abra a tarefa original para mover o projeto.');
 const p=s.projects.find(p=>p.id===source.projectId)!;
 if(isHolding(s.people.find(p=>p.id===source.ownerId))&&['ready','review'].includes(String(c.destination)))throw new Error('Designe um colaborador antes de registrar produção ou envio.');
 const by=movementName(c.performedBy),destination=parseDestination(c.destination);
 const result=c.result??'none';if(!['none','approved','changes'].includes(String(result)))throw new Error('Resultado inválido.');
 if(isHolding(s.people.find(p=>p.id===source.ownerId))&&result!=='none')throw new Error('Designe um colaborador antes de registrar uma avaliação da produção.');
 const note=typeof c.note==='string'?c.note.trim():'';
 if(note.length>2000)throw new Error('Use até 2.000 caracteres na observação.');
 if(destination.kind==='finished'&&!note)throw new Error('Registre o motivo da finalização ou as entregas concluídas.');
 if(result==='changes'&&destination.kind!=='revision')throw new Error('Para registrar reprovação, escolha um destino de alteração.');
 if(result==='approved'&&destination.kind==='revision')throw new Error('Aprovação e pedido de alteração são resultados diferentes.');
 if(result==='approved'&&source.status==='approved')throw new Error('Esta aprovação já foi registrada. Use apenas mover.');
 if(result==='changes'&&!note)throw new Error('Descreva o pedido de alteração do cliente.');
 const at=new Date().toISOString(),from={stage:source.stage,status:source.status,ownerId:source.ownerId},production=destination.stage!==undefined;
 let target=source;
 if(production){
  const stage=destination.stage!;
  const existing=moveDestinationActivity(s,source,stage,destination.kind);
  const fields=customProcessFields(stage,c,existing?.customProcess);
  if(existing?.deleted)throw new Error('A etapa de destino está na lixeira. Restaure-a antes de mover.');
  if(!['queue','schedule'].includes(String(c.plan)))throw new Error('Escolha como programar a etapa.');
  const defaults=stageDefaults(s,stage);let ownerId=required(c.ownerId,'o responsável');
  if(isHolding(s.people.find(p=>p.id===ownerId))){const sector=s.people.find(p=>isHolding(p)&&p.agency===s.projects.find(p=>p.id===source.projectId)?.agency);if(!sector)throw new Error('Defina Clean ou Minimum como empresa antes de encaminhar ao setor.');ownerId=sector.id;}
  if(!s.people.some(p=>p.id===ownerId))throw new Error('Selecione um colaborador.');
  const serviceId=destination.serviceId??(stage===18?'digital_card':stage===3&&destination.kind==='stage'?'custom_arts':undefined);
  const service=serviceId?servicePlan(s.settings.catalog,serviceId,c.artItems):null;
  const estimate=service?.estimate??estimateForStage(stage,c.estimate),due=validDate(c.due),scheduled=!isHolding(s.people.find(p=>p.id===ownerId))&&c.plan==='schedule'?validDate(c.scheduled):'';
  if(scheduled&&scheduled>due)throw new Error('O dia de produção deve ser anterior ou igual ao prazo.');
  if(scheduled&&ownerId!=='magno'&&[0,6].includes(new Date(scheduled+'T12:00:00Z').getUTCDay()))throw new Error('Escolha um dia de produção de segunda a sexta.');
  if(scheduled&&scheduled<dateKey())throw new Error('Escolha hoje ou um dia futuro para a produção.');
  if(result==='changes'&&existing&&isRevision(existing)&&['changes','queued','todo','doing'].includes(existing.status))throw new Error('Esta alteração já está em produção. Escolha Apenas mover para reorganizar sem contar outra rodada.');
  const workKind=destination.kind==='revision'?'revision':destination.kind==='resend'?'resend':'initial';
  if(existing===source&&source.customProcess?.name===fields.customProcess?.name&&source.customProcess?.description===fields.customProcess?.description&&source.workKind===workKind&&source.serviceId===service?.serviceId&&JSON.stringify(selectedArts(source))===JSON.stringify(selectedArts({artItems:service?.artItems,serviceComponents:service?.components}))&&result==='none'&&source.ownerId===ownerId&&source.estimate===estimate&&source.due===due&&source.scheduled===scheduled&&!isClosed(source)&&!['ready','review'].includes(source.status))throw new Error('O card já está nesse destino e planejamento.');
  target=existing??{id:uid(),projectId:p.id,stage,ownerId:defaults.ownerId,status:'queued',estimate:defaults.estimate,due,scheduled:'',priority:source.priority,decisions:[],logs:[],timer:null,createdAt:at};
  if(!existing)s.activities.push(target);
  Object.assign(target,fields);
  // Decisions are recorded before an assignment changes, so quality attribution
  // remains with the person who produced the material being evaluated.
  if(result==='changes'){delete target.completionLink;delete target.completionLinkNotApplicable;target.decisions.push({type:'changes',at,feedback:note,ownerId:existing?.ownerId??ownerId,destination:{kind:'revision',stage,ownerId,due,scheduled,...(target.customProcess?{taskName:target.customProcess.name}:{}),...(service?{serviceId:service.serviceId}:{})}});}
  stopTimer(target,at);snapshotOwners(target);
  if(destination.kind==='resend'&&(!existing||existing.workKind!=='resend'||['ready','review','approved','archived'].includes(existing.status)))target.resendCount=(target.resendCount??0)+1;
  if(existing&&existing.status==='ready'&&result==='none'&&destination.kind!=='resend'){const returned=existing.deliveries?.at(-1);if(returned&&!returned.sentAt)returned.returnedAt=at;}
  if(service){Object.assign(target,plannedService(service));}else{delete target.serviceId;delete target.artItems;delete target.serviceComponents;delete target.leadDays;}
  if(existing!==source||previous.activities.find(a=>a.id===source.id)?.serviceId!==service?.serviceId||previous.activities.find(a=>a.id===source.id)?.workKind!==workKind||previous.activities.find(a=>a.id===source.id)?.ownerId!==ownerId||!inProduction(previous.activities.find(a=>a.id===source.id)!)||result!=='none')target.executionCycleStartedAt=at;
  target.ownerId=ownerId;target.estimate=estimate;target.due=due;if(service?.deadlineHours){target.dueAt=new Date(Date.parse(at)+service.deadlineHours*3600000).toISOString();target.due=dateKey(new Date(target.dueAt));}else delete target.dueAt;target.scheduled=scheduled;target.targetWeek=weekStart(scheduled||due);target.workKind=workKind;
 }else if(result==='none'&&((destination.kind==='ready'&&source.status==='ready')||(destination.kind==='review'&&source.status==='review')||(destination.kind==='finished'&&p.finished))){
  throw new Error('O card já está nesse setor.');
 }
 const destinationOwner=production?target.ownerId:(c.targetOwnerId===undefined?target.ownerId:required(c.targetOwnerId,'o responsável'));
 if(!s.people.some(p=>p.id===destinationOwner))throw new Error('Selecione um colaborador.');
 const dest:DecisionDestination={...(production&&target.customProcess?{taskName:target.customProcess.name}:{}),...(production&&target.serviceId?{serviceId:target.serviceId}:{}),kind:destination.kind,stage:target.stage,ownerId:destinationOwner,due:target.due,scheduled:production?target.scheduled:''};
 if(result==='approved'){
  source.decisions.push({type:'approved',at,feedback:note,ownerId:previous.activities.find(a=>a.id===source.id)!.ownerId,destination:dest});source.approvedAt=at;
 }
 // Keep one current destination for this client while retaining every stage's
 // ID, files, time entries and client decisions for the journey and reports.
 for(const a of s.activities.filter(a=>!a.correction&&a.projectId===p.id&&!a.deleted)){
  stopTimer(a,at);
  if(a!==target&&!isClosed(a)){
   const status=a===source&&result==='approved'?'approved':'archived';
   a.status=status;
   if(a!==source)s.events.push({id:uid(),activityId:a.id,at,text:`Etapa preservada no histórico após movimentação do projeto por ${by}.`,...(actorId?{actorId}:{})});
  }
 }
 if(target===source&&result==='approved')source.status='approved';
 if(production){target.status=destination.kind==='revision'?'changes':target.scheduled?'todo':'queued';}
 else if(destination.kind==='finished'){
  target.status=result==='approved'||source.status==='approved'?'approved':'archived';
 }else{
  target.deliveries??=[];
  let delivery=target.deliveries.at(-1);
  if(target.status!=='ready'||!delivery||delivery.sentAt||delivery.returnedAt){
   delivery=productionDelivery(target,at,inProduction(target)||awaitingPlan(target));target.deliveries.push(delivery);
  }
  if(destination.kind==='review'){delivery.sentAt=at;delivery.sentBy=by;delivery.note=note;}
  target.status=destination.kind==='ready'?'ready':'review';
 }
 if(!production&&target.ownerId!==destinationOwner){snapshotOwners(target);target.ownerId=destinationOwner;}
 p.originalStages??=[...p.stages];p.workflowMode='flexible';
 p.stages=[...new Set(s.activities.filter(a=>!a.correction&&a.projectId===p.id).map(a=>a.stage))];
 if(destination.kind==='finished')p.finished={at,by,activityId:target.id};else delete p.finished;
 const movement={id:uid(),at,by,projectId:p.id,sourceId:source.id,targetId:target.id,from,destination:dest,result:result as 'none'|'approved'|'changes',note,...(actorId?{actorId}:{})};
 s.movements??=[];s.movements.push(movement);
 const text=`Movido por ${by}: ${activityLabel(previous.activities.find(a=>a.id===source.id)!)} · ${STATUS[from.status]} → ${destinationLabel(dest)}.${' Responsável: '+s.people.find(p=>p.id===target.ownerId)!.name+'.'}${production?(target.scheduled?'Produção: '+target.scheduled+'.':'Na fila de entrada.')+' Prazo: '+target.due+'.':''} ${result==='approved'?'Material aprovado.':result==='changes'?'Material reprovado; rodada de alteração registrada.':'Movimentação interna, sem nova avaliação do cliente.'}${note?' '+note:''}`;
 for(const activityId of new Set([source.id,target.id]))s.events.push({id:uid(),activityId,at,text,...(actorId?{actorId}:{})});
 return holdAssignments(s);
}
