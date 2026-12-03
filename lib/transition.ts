import {preventDuplicate} from './client-duplicates';
import {CUSTOM_PROCESS_STAGE,customProcessFields,estimateForStage,STAGES,required,validDate,validPackage,uid,stopTimer,isClosed,type Activity,type Workspace,type Command,type Project} from './model';
export const REVIEW_TOPICS={package:'Pacote contratado',deliverables:'Entregas contratadas',current:'Etapa e situação atuais',completed:'Percurso anterior',remaining:'Pendências',deadlines:'Prazos',conditions:'Condições especiais'} as const;
export type ReviewKey=keyof typeof REVIEW_TOPICS;
export type ReviewAnswer={status:'described'|'none'|'unknown';note:string};
export type ReviewAnswers=Record<ReviewKey,ReviewAnswer>;
export type Transition={originDemand?:string;reviewAnswers?:ReviewAnswers;reviewedAt?:string;reviewedBy?:string;trelloUrl:string;completedStages:number[];remainingStages:number[];completedWork:string;remainingWork:string;conditions:'yes'|'no'|'unknown'};
export function transitionGuard(w:Workspace,c:Command){const a=w.activities.find(a=>a.id===c.id),p=w.projects.find(p=>p.id===(a?.projectId??c.id));if(p?.transition&&!p.transition.reviewedAt&&['edit','log','moveCard','scheduleCorrection','reassign','reschedule','startActivity','timer','ready','submit','approve','changes','nextStep','returnProduction'].includes(c.type))throw new Error('Revise pacote, prazos, etapa atual, etapas percorridas e pendências em Transição de clientes antes de remanejar.');}
const list=(v:unknown)=>{if(!Array.isArray(v)||v.some(n=>!Number.isInteger(n)||n<0||n>=STAGES.length))throw new Error('Selecione etapas válidas.');return [...new Set(v as number[])];};
const kind=(v:unknown)=>{if(v!=='legacy'&&v!=='new')throw new Error('Selecione cliente antigo ou novo.');return v;};
function link(v:unknown){if(!v)return '';const s=required(v,'o link do card no Trello',500),u=new URL(s);if(u.protocol!=='https:'||u.hostname!=='trello.com'||!u.pathname.startsWith('/c/'))throw new Error('Use o link https://trello.com/c/ do card.');return s;}
function planCustomTransition(a:Activity,c:Command){
 if(a.stage!==CUSTOM_PROCESS_STAGE)return;
 const estimate=estimateForStage(a.stage,c.estimate??(a.customProcess?a.estimate:undefined));
 Object.assign(a,customProcessFields(a.stage,c,a.customProcess),{estimate});
}
export function transitionCommand(previous:Workspace,c:Command,by:string,at=new Date().toISOString()):Workspace{
 const w=structuredClone(previous);
 if(c.type==='transitionEnroll'){
  const clientType=kind(c.clientType);let p:Project|undefined;
  if(c.id){p=w.projects.find(p=>p.id===c.id);if(!p)throw new Error('Projeto não encontrado.');if(p.transition)throw new Error('Este cliente já está no núcleo de transição.');}
  else{
   const agency=required(c.agency,'a agência');if(!['Clean','Minimum'].includes(agency))throw new Error('Selecione Clean ou Minimum.');
   const name=required(c.name,'o cliente',90);preventDuplicate(w.projects,name,typeof c.trelloUrl==='string'?c.trelloUrl:'');
   const id=uid();p={id,name,agency,color:agency==='Clean'?'#c7a186':'#f0c29d',description:'',createdAt:at,stages:[0],workflowMode:'flexible'};w.projects.push(p);
   const holding=w.people.find(p=>p.kind==='holding'&&p.agency===agency);if(!holding)throw new Error('Setor de espera indisponível.');
   w.activities.push({id:uid(),projectId:id,stage:0,ownerId:holding.id,status:'queued',estimate:0,due:dateKeyAt(at),scheduled:'',priority:'normal',decisions:[],logs:[],timer:null,createdAt:at,metricsStartAt:w.settings.metricsStartAt});
  }
  p.clientType=clientType;p.color=p.agency==='Clean'?'#c7a186':'#f0c29d';p.transition={originDemand:typeof c.originDemand==='string'?c.originDemand.trim().slice(0,3000):'',trelloUrl:link(c.trelloUrl),completedStages:[],remainingStages:[],completedWork:'',remainingWork:'',conditions:'unknown'};return w;
 }
 if(c.type!=='transitionReview')throw new Error('Ação de transição inválida.');
 const p=w.projects.find(p=>p.id===c.id);if(!p?.transition)throw new Error('Cadastre o cliente na transição primeiro.');
 if(c.reviewAnswers!==undefined)return reviewByTopic(w,p,c,by,at);
 const packageName=validPackage(c.packageName);if(!packageName)throw new Error('Informe o pacote ideal contratado.');
 const stage=Number(c.stage);if(!Number.isInteger(stage)||stage<0||stage>=STAGES.length)throw new Error('Selecione a etapa atual.');
 const completedStages=list(c.completedStages),remainingStages=list(c.remainingStages);if(completedStages.includes(stage)||completedStages.some(s=>remainingStages.includes(s)))throw new Error('Uma etapa não pode estar concluída e pendente ao mesmo tempo.');
 if(c.journeyConfirmed!==true)throw new Error('Confirme as etapas percorridas e o que falta.');
 if(!['yes','no','unknown'].includes(String(c.conditions))||p.clientType==='new'&&c.conditions==='unknown')throw new Error('Clientes novos precisam declarar se houve condições especiais.');
 const conditions=c.conditions as Transition['conditions'],special=conditions==='yes'?required(c.specialConditions,'as condições especiais',10000):conditions==='unknown'?'Cliente antigo: condições não localizadas no Trello. Exceções podem ser avaliadas pela liderança.':'Nenhuma condição especial declarada.';
 const due=validDate(c.due),status=String(c.currentStatus);if(!['queued','ready','review'].includes(status))throw new Error('Selecione o momento atual do cliente.');
 p.packageName=packageName;p.agreedDeadlines=required(c.agreedDeadlines,'os prazos combinados',3000);p.deliverables=required(c.deliverables,'as entregas contratadas',10000);p.firstDelivery=validDate(c.firstDelivery);p.hasPromises=conditions==='yes';p.specialConditions=special;p.specialConditionsUpdatedAt=at;
 p.transition={...p.transition,completedStages,remainingStages,completedWork:required(c.completedWork,'o que já foi feito (ou Nenhuma entrega)',10000),remainingWork:required(c.remainingWork,'o que falta (ou Nenhuma entrega)',10000),conditions,reviewedAt:at,reviewedBy:by};
 p.originalStages??=[...p.stages];p.stages=[...new Set([...completedStages,stage,...remainingStages])];
 let current=w.activities.find(a=>!a.correction&&a.projectId===p.id&&a.stage===stage&&!a.deleted);
 const activities=w.activities.filter(a=>!a.correction&&a.projectId===p.id&&!a.deleted);if(activities.some(a=>a.timer))throw new Error('Pause a atividade antes de revisar a transição.');
 for(const a of activities)if(a!==current&&!isClosed(a)){stopTimer(a,at);a.status='archived';}
 if(!current){const holding=w.people.find(x=>x.kind==='holding'&&x.agency===p.agency);if(!holding)throw new Error('Defina a agência do projeto primeiro.');current={id:uid(),projectId:p.id,stage,ownerId:holding.id,status:'queued',estimate:w.settings.estimates[stage]??240,due,scheduled:'',priority:'normal',decisions:[],logs:[],timer:null,createdAt:at,metricsStartAt:w.settings.metricsStartAt};w.activities.push(current);}
 planCustomTransition(current,c);
 current.status=status as 'queued'|'ready'|'review';current.due=due;current.scheduled='';if(current.estimate===0)current.estimate=w.settings.estimates[stage]??240;delete p.finished;
 w.events.push({id:uid(),activityId:current.id,at,text:`Transição revisada por ${by}. Percurso anterior declarado, sem criar produção ou métricas históricas.`});return w;
}
function dateKeyAt(at:string){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo'}).format(new Date(at));}

function reviewByTopic(w:Workspace,p:Project,c:Command,by:string,at:string){
 const raw=c.reviewAnswers as Record<string,ReviewAnswer>;
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('Preencha a revisão.');
 const answers={} as ReviewAnswers;
 for(const key of Object.keys(REVIEW_TOPICS) as ReviewKey[]){
  const a=raw[key];if(!a||!['described','none','unknown'].includes(a.status))throw new Error(`Analise: ${REVIEW_TOPICS[key]}.`);
  answers[key]={status:a.status,note:required(a.note,`${REVIEW_TOPICS[key]}: descrição ou justificativa`,10000)};
 }
 if(p.clientType==='new'&&answers.conditions.status==='unknown')throw new Error('Clientes novos precisam declarar se houve condições especiais.');
 const activities=w.activities.filter(a=>!a.correction&&a.projectId===p.id&&!a.deleted);
 if(activities.some(a=>a.timer))throw new Error('Pause a atividade antes de revisar a transição.');
 const completedStages=list(c.completedStages??[]),remainingStages=list(c.remainingStages??[]);
 const stage=c.stage===''||c.stage==null?undefined:Number(c.stage);
 if(stage!==undefined&&(!Number.isInteger(stage)||stage<0||stage>=STAGES.length))throw new Error('Selecione uma etapa válida.');
 if(completedStages.some(s=>remainingStages.includes(s))||stage!==undefined&&completedStages.includes(stage))throw new Error('Uma etapa não pode estar concluída e pendente ao mesmo tempo.');
 const packageName=validPackage(c.packageName);if(packageName)p.packageName=packageName;
 const render=(key:ReviewKey)=>`${answers[key].status==='none'?'Não houve / não se aplica: ':answers[key].status==='unknown'?'Não localizado: ':''}${answers[key].note}`;
 p.deliverables=render('deliverables');p.agreedDeadlines=render('deadlines');
 if(c.firstDelivery)p.firstDelivery=validDate(c.firstDelivery);
 p.specialConditions=render('conditions');p.specialConditionsUpdatedAt=at;
 if(answers.conditions.status==='unknown')delete p.hasPromises;else p.hasPromises=answers.conditions.status==='described';
 const due=c.due?validDate(c.due):undefined;
 let current=activities.find(a=>!isClosed(a));
 if(stage!==undefined){
  const status=String(c.currentStatus);if(!['queued','ready','review'].includes(status))throw new Error('Selecione a situação atual.');
  current=activities.find(a=>a.stage===stage&&!isClosed(a));
  if(!current){const holding=w.people.find(x=>x.kind==='holding'&&x.agency===p.agency);if(!holding)throw new Error('Setor de espera indisponível.');
   current={id:uid(),projectId:p.id,stage,ownerId:holding.id,status:'queued',estimate:w.settings.estimates[stage]??240,due:due??'',scheduled:'',priority:'normal',decisions:[],logs:[],timer:null,createdAt:at,metricsStartAt:w.settings.metricsStartAt};w.activities.push(current);}
  for(const a of activities)if(a!==current&&!isClosed(a))a.status='archived';
  planCustomTransition(current,c);
  current.status=status as 'queued'|'ready'|'review';current.scheduled='';if(current.estimate===0)current.estimate=w.settings.estimates[stage]??240;
 }
 if(current&&due)current.due=due;
 p.transition={...p.transition!,reviewAnswers:answers,completedStages,remainingStages,completedWork:render('completed'),remainingWork:render('remaining'),conditions:answers.conditions.status==='unknown'?'unknown':answers.conditions.status==='none'?'no':'yes',reviewedAt:at,reviewedBy:by};
 p.originalStages??=[...p.stages];p.stages=[...new Set([...completedStages,...(stage!==undefined?[stage]:p.stages),...remainingStages])];
 if(current)w.events.push({id:uid(),activityId:current.id,at,text:`Transição revisada por ${by}. Sete tópicos analisados, sem produção histórica.`});
 return w;
}
