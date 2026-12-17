import {minimumWeeklyCapacity} from './production-goals.ts';
import {currentExecutionMinutes,currentExecutionLogs,type TimeAudit} from './execution-cycle.ts';
import {preventDuplicate} from './client-duplicates.ts';
import {requireNoteAcknowledgement,type NoteAcknowledgement} from './important-notes.ts';
import type {Transition} from './transition';
import type {WorkDay} from './day-tracking';
import type {ProductionAttention} from './production-day';
import type {DailyTimeSummary} from './daily-time';
import {migrateDeliveryServices} from './delivery-migration.ts';
import {migratePreviewEstimates} from './estimate-migration.ts';
import {serviceById,servicePlan,validateCatalog,type CatalogSettings,type ServiceComponent} from './catalog.ts';
// Stable numeric IDs preserve all existing stages, attachments and metrics.
export const STAGES = ['Prévia', 'Paleta', 'Apresentação', 'Artes personalizadas', 'Social media', 'Site', 'Consultoria', 'Finalização', 'Material de apoio', 'Fotos de IA', 'Posts', 'Montagem de prévia', 'Vetores', 'Enviar e-mail', 'Mini site', 'Landing page', 'Institucional', 'E-commerce', 'Cartão de visitas digital', 'Bio personalizada', 'Estrutura da bio', 'Criação de reels de desenvolvimento', 'Processo personalizado'];
export const DEVELOPMENT_REELS_STAGE = 21;
export const CUSTOM_PROCESS_STAGE = 22;
export const manualEstimateStage = (stage: number) => stage === DEVELOPMENT_REELS_STAGE || stage === CUSTOM_PROCESS_STAGE;
export type CustomProcess = {name: string; description: string};

export function customProcessFields(stage: number, values: Record<string,unknown>, previous?: CustomProcess) {
  if (stage !== CUSTOM_PROCESS_STAGE) return {};
  const name = required(values.taskName === undefined ? previous?.name : values.taskName, 'o nome da tarefa', 160);
  const description = values.taskDescription === undefined ? previous?.description ?? '' : values.taskDescription;
  if (typeof description !== 'string' || description.length > 2000) throw new Error('Use até 2.000 caracteres na descrição da tarefa.');
  return {customProcess: {name, description: description.trim()}};
}
export const ACTIVE_STAGES = [0,11,1,12,2,13,3,18,20,19,10,14,16,6,7,8,9,5,15,17,DEVELOPMENT_REELS_STAGE,CUSTOM_PROCESS_STAGE];
export const LEGACY_STAGES = [4];
export const PACKAGES = ['Basic','Vip','Nicho','Diamond','Branding','Branding com Rafael','Outros'] as const;
export type PackageName = typeof PACKAGES[number];
export function validPackage(value:unknown):PackageName|undefined {
  if(value===undefined||value===null||value==='')return undefined;
  if(typeof value!=='string'||!(PACKAGES as readonly string[]).includes(value))throw new Error('Selecione um pacote válido.');
  return value as PackageName;
}
export function revisionLabel(stage:number){return stage===13?'Reenviar e-mail':'Alteração de '+STAGES[stage][0].toLocaleLowerCase('pt-BR')+STAGES[stage].slice(1);}
export function stageDefaults(w:Workspace,stage:number){return {ownerId:w.settings.owners[stage]??w.people[0]?.id??'rafael',estimate:w.settings.estimates[stage]??240,leadDays:w.settings.leadDays?.[stage]??2};}
export function isClosed(a:Activity){return a.status==='approved'||a.status==='archived';}
export function isRevision(a:Activity){return a.workKind?a.workKind==='revision':revisions(a)>0;}
export function activityLabel(a:Activity){if(a.correction)return 'Corrigir tarefa · '+a.correction.item;if(a.customProcess)return (isRevision(a)?'Alteração de ':'')+a.customProcess.name;if(a.serviceId){const service=serviceById(a.serviceId);return (a.workKind==='revision'&&service?.kind!=='revision'?'Alteração de ':'')+(service?.label??STAGES[a.stage]);}return a.workKind==='resend'?'Reenviar e-mail':(a.workKind==='revision'||(!a.workKind&&a.status==='changes'))?revisionLabel(a.stage):STAGES[a.stage];}
export type Movement = {id:string;at:string;by:string;actorId?:string;projectId:string;sourceId:string;targetId:string;from:{stage:number;status:Status;ownerId:string};destination:DecisionDestination;result:'none'|'approved'|'changes';note:string};
export const STATUS = { queued: 'Na fila de entrada', todo: 'A fazer', doing: 'Em execução', ready: 'Material pronto', review: 'Material enviado', changes: 'Em alteração', approved: 'Material aprovado', archived: 'Etapa encerrada' };
export function pageTone(page: string) { return page.trim().toLowerCase() === 'clean' ? 'clean' : page.trim().toLowerCase() === 'minimum' ? 'minimum' : 'neutral'; }
export type Status = keyof typeof STATUS;
export type Person = { id: string; authUserId?: string; name: string; role: string; color: string; capacity: number; kind?:'holding'; agency?:'Clean'|'Minimum' };
export const HOLDING_PEOPLE:Person[]=[{id:'holding-clean',name:'Clean',role:'Projetos em espera',color:'#c7a186',capacity:0,kind:'holding',agency:'Clean'},{id:'holding-minimum',name:'Minimum',role:'Projetos em espera',color:'#f0c29d',capacity:0,kind:'holding',agency:'Minimum'}];
export const isLeader=(p?:Person)=>p?.id==='rafael';
export const isHolding=(p?:Person)=>p?.kind==='holding';
export const personName=(w:Workspace,id:string)=>[...w.people,...(w.archivedPeople??[])].find(p=>p.id===id)?.name??id;
export type DecisionDestination = { taskName?:string; serviceId?:string; kind: 'stage' | 'revision' | 'resend' | 'ready' | 'review' | 'finished'; stage: number; ownerId: string; due: string; scheduled: string };
export type Decision = { metricsExcluded?:boolean; type: 'approved' | 'changes'; at: string; feedback: string; ownerId?:string; destination?: DecisionDestination };
export type Log = {startedAt?:string; metricsRetained?:boolean; id: string; minutes: number; at: string; kind: 'initial' | 'revision'; note: string; ownerId?:string };
export type Delivery = {executionExcluded?:boolean; metricsRetained?:boolean;metricsExcluded?:boolean; idealMinutes?:number; dueAt?:string;executionMinutes?:number; serviceId?:string;serviceLabel?:string;serviceComponents?:ServiceComponent[]; attachmentIds?:string[]; deliveryLink?:string; deliveryLinkNotApplicable?:boolean; productionMinutes?:number; productionKey?:string; countsAsProduction?:boolean; workKind?:'initial'|'revision'|'resend'; id: string; round: number; readyAt: string; readyBy: string; scheduled?: string; due?: string; sentAt?: string; returnedAt?: string; sentBy?: string; note?: string };
export type Deletion = { id: string; deletedAt: string; expiresAt: string; deletedBy: string };
export type DeletionRecord = Deletion & { activityId: string; projectId: string; projectName: string; agency: string; stage: number; actorId?: string; restoredAt?: string; restoredBy?: string; restoredActorId?: string; purgedAt?: string };
export type Urgency = { at: string; by: string; actorId?: string };
export type Activity = {dayOrder?:number;customProcess?:CustomProcess;correction?:import('./corrections').Correction;executionCycleStartedAt?:string;timeAudit?:TimeAudit[];metricsStartAt?:string;dueAt?:string; recordedMinutes?:number; revisionCount?:number; serviceId?:string;artItems?:string[];serviceComponents?:ServiceComponent[]; resendCount?:number; workKind?: 'initial'|'revision'|'resend'; urgent?: Urgency; deleted?: Deletion; completionLink?:string; completionLinkNotApplicable?:boolean; id: string; projectId: string; stage: number; ownerId: string; status: Status; estimate: number; due: string; scheduled: string; priority: 'normal' | 'high'; decisions: Decision[]; logs: Log[]; timer: { at: string; kind: 'initial' | 'revision' } | null; createdAt: string; approvedAt?: string; targetWeek?: string; leadDays?: number; deliveries?: Delivery[] };
export type Project = { driveFolderId?:string; driveFolderUrl?:string; hasDeposit?:boolean; approvedLogo?:import('./approved-logo').ApprovedLogo; nameChanges?:import('./project-name').NameChange[]; noteAcknowledgements?:NoteAcknowledgement[]; clientType?:'legacy'|'new';phone?:string;transition?:Transition; agreedDeadlines?:string;firstDelivery?:string;deliverables?:string;hasPromises?:boolean; packageName?:PackageName; packageUpdatedAt?:string; importantNotes?:string; importantNotesUpdatedAt?:string; specialConditions?:string; specialConditionsUpdatedAt?:string; originalStages?:number[]; workflowMode?:'flexible'; finished?:{at:string;by:string;activityId:string}; id: string; name: string; agency: string; description: string; briefing?: string; briefingUpdatedAt?: string; color: string; stages: number[]; createdAt: string };
export type Event = { attachments?:{id:string;name:string}[]; actorId?: string; id: string; activityId: string; at: string; text: string };
export type Workspace = { decemberProductionRepaired?:boolean; transferRequests?:import("./day-transfers").TransferRequest[]; transferNotices?:import("./day-transfers").TransferNotice[]; planChanges?:Record<string,import("./day-plan").PlanChange[]>; fillHistory?:Record<string,import("./day-plan").FillCycle[]>; dayReleases?:Record<string,import("./day-plan").DayRelease>; planTotals?:Record<string,number>; productionAttention?:ProductionAttention[];deliveryServiceVersion?:number; dailySummaries?:Record<string,DailyTimeSummary>; activityPlanVersion?:number; weeklyCapacityVersion?:number; holdingVersion?:number; archivedPeople?:(Person&{removedAt:string;removedBy:string})[]; workDays?:WorkDay[]; movements?:Movement[]; deletionHistory?: DeletionRecord[]; people: Person[]; projects: Project[]; activities: Activity[]; events: Event[]; settings: { executionResetAt?:string;metricsStartAt?:string; catalog?:CatalogSettings; estimates: number[]; owners: string[]; leadDays?: number[] }; demo: boolean; setupVersion?: number };
export type Command = { type: string; id?: string; [key: string]: unknown };
export function uid() { return crypto.randomUUID(); }
const localDayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });
export function dateKey(d = new Date()) { return Number.isNaN(d.getTime()) ? localDayFormat.format(new Date()) : localDayFormat.format(d); }
export function shiftDate(key: string, days: number) { const base = /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : dateKey(); const d = new Date(base + 'T12:00:00Z'); if (Number.isNaN(d.getTime())) return dateKey(); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); }
export function weekStart(key = dateKey(), upcoming = false) { const base = /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : dateKey(); const d = new Date(base + 'T12:00:00Z').getUTCDay(); return shiftDate(base, d === 0 ? (upcoming ? 1 : -6) : 1 - d); }
export function businessDate(key: string, days = 1) { let k = key; for (let i = 0; i < days;) { k = shiftDate(k, 1); if (![0,6].includes(new Date(k + 'T12:00:00Z').getUTCDay())) i++; } return k; }
export function inProduction(a: Activity) { return !a.deleted && ['todo','doing','changes'].includes(a.status) && !!a.scheduled; }
export function awaitingPlan(a: Activity) { return !a.deleted && (a.status === 'queued' || (a.status === 'changes' && !a.scheduled)); }
export function minutes(a: Activity) { return currentExecutionMinutes(a); }
export function hours(n: number) { const rounded = Math.round(n); if (rounded < 60) return `${rounded}min`; const h = Math.floor(rounded / 60), m = rounded % 60; return `${h}h${m ? ` ${m}min` : ''}`; }
export function initials(n: string) { return n.split(' ').slice(0, 2).map(x => x[0]).join(''); }
export function revisions(a: Activity) { return a.revisionCount??a.decisions.filter(d => d.type === 'changes').length; }
export function firstPass(list: Activity[], month?: string) { const decided = list.filter(a => !a.deleted && firstEvaluation(a) && (!month || dateKey(new Date(firstEvaluation(a)!.at)).startsWith(month))); const approved = decided.filter(a => firstEvaluation(a)!.type === 'approved').length; return { total: decided.length, approved, rate: decided.length ? Math.round(approved / decided.length * 100) : null }; }

export function seedWorkspace(): Workspace {
  const now = new Date().toISOString(), scheduled = businessDate(dateKey());
  const people: Person[] = [
    { id: 'rafael', name: 'Rafael', role: 'Gestão e consultoria', color: '#d4dff6', capacity: 40 },
    { id: 'magno', name: 'Magno', role: 'Colaborador', color: '#dfd3fc', capacity: minimumWeeklyCapacity('magno') },
    { id: 'robson', name: 'Robson', role: 'Colaborador', color: '#ffdcc7', capacity: 40 },
    { id: 'gabriel', name: 'Gabriel', role: 'Colaborador', color: '#cce6dd', capacity: 40 },
    { id: 'murillo', name: 'Murillo', role: 'Colaborador', color: '#e6ddc4', capacity: 40 },
    ...structuredClone(HOLDING_PEOPLE),
  ];
  const project: Project = { id: 'cliente-texte', name: 'texte', agency: 'Interno', description: '', briefing: '', color: '#e8d9f5', stages: [0,1,2,3,4,5,6], createdAt: now };
  const plan=servicePlan(undefined,'preview_full');
  const activity: Activity = { id: 'atividade-texte-previa', projectId: project.id, stage: 0, ownerId: 'rafael', status: 'todo', estimate: plan.estimate, ...plannedService(plan), due: businessDate(scheduled,plan.leadDays), scheduled, priority: 'normal', decisions: [], logs: [], timer: null, createdAt: now };
  return { people, projects: [project], activities: [activity], events: [{ id: 'initial-texte', activityId: activity.id, at: now, text: 'Cliente texte adicionado ao planejamento do Rafael.' }], settings: { estimates: [60,240,360,480,360,960,120], owners: Array(7).fill('rafael') }, demo: false, setupVersion: 2, activityPlanVersion:1, deliveryServiceVersion:1, weeklyCapacityVersion:3, holdingVersion:1 };
}

export function upgradeWorkspace(previous: Workspace): Workspace {
  if ((previous.setupVersion ?? 0) >= 2) {
    const planned=migrateDeliveryServices(migratePreviewEstimates(previous));
    if((planned.weeklyCapacityVersion??0)>=3&&(planned.holdingVersion??0)>=1)return planned;
    const w=structuredClone(planned);
    if((w.weeklyCapacityVersion??0)<2)for(const p of w.people)if(!isLeader(p)&&!isHolding(p))p.capacity=Math.max(40,p.capacity);
    if((w.weeklyCapacityVersion??0)<3){
      const magno=w.people.find(p=>p.id==='magno');
      if(magno)magno.capacity=minimumWeeklyCapacity(magno.id);
      w.weeklyCapacityVersion=3;
    }
    if((w.holdingVersion??0)<1){for(const sector of HOLDING_PEOPLE)if(!w.people.some(p=>p.id===sector.id))w.people.push({...sector});w.holdingVersion=1;}
    return w;
  }
  // One-time configuration explicitly requested by the owner on 2026-11-08.
  // The repository layer archives the entire old snapshot before applying it.
  return seedWorkspace();
}

export function required(value: unknown, label: string, max = 160) { if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new Error(`Preencha ${label} corretamente.`); return value.trim(); }
export function numeric(value: unknown, min: number, max: number) { const n = Number(value); if (!Number.isFinite(n) || n < min || n > max) throw new Error('Informe um valor válido.'); return n; }
export function estimateForStage(stage:number,value:unknown){
  if(manualEstimateStage(stage)&&((typeof value!=='number'&&typeof value!=='string')||!Number.isSafeInteger(Number(value))||Number(value)<1||Number(value)>60000))
    throw new Error('Informe a produção prevista em minutos inteiros, de 1 a 60.000.');
  return numeric(value,1,60000);
}
export function validDate(value: unknown) { const s = required(value, 'a data'); if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s)) || new Date(s + 'T12:00:00Z').toISOString().slice(0,10) !== s) throw new Error('Informe uma data válida.'); return s; }
export function stopTimer(a: Activity, at: string) { if (a.timer) { const n = Math.max(0, (Date.parse(at) - Date.parse(a.timer.at)) / 60000); if (n > 0) a.logs.push({ id: uid(), minutes: n, at, kind: a.timer.kind, note: 'Cronômetro',startedAt:a.timer.at,ownerId:a.ownerId }); a.timer = null; } }

export function holdAssignments(w:Workspace):Workspace {
  for(const a of w.activities){
    if(!isHolding(w.people.find(p=>p.id===a.ownerId)))continue;
    const project=w.projects.find(p=>p.id===a.projectId),sector=w.people.find(p=>isHolding(p)&&p.agency===project?.agency);
    if(!sector)throw new Error('Defina Clean ou Minimum como empresa do projeto antes de enviá-lo ao setor de espera.');
    a.ownerId=sector.id;
    if(['todo','doing','changes','queued'].includes(a.status)){if(a.timer)throw new Error('Pause a atividade antes de encaminhar ao setor de espera.');a.status='queued';a.scheduled='';}
  }
  return w;
}
export function applyCommand(previous: Workspace, c: Command): Workspace {return holdAssignments(applyCommandCore(previous,c));}
function applyCommandCore(previous: Workspace, c: Command): Workspace {
  if(c.type==='nextStep'){
    if(c.result!=='approved' && c.result!=='changes')throw new Error('Selecione material aprovado ou material reprovado.');
    return applyCommand(previous,{...c,type:c.result==='approved'?'approve':'changes'});
  }
  if ('urgent' in c) throw new Error('Use a ação protegida por PIN para alterar a etiqueta Urgente.');
  const s = structuredClone(previous), now = new Date().toISOString();
  const owner = (id: unknown) => { if (typeof id !== 'string' || !s.people.some(p => p.id === id)) throw new Error('Selecione um colaborador.'); return id; };
  const event = (id: string, text: string) => s.events.push({ id: uid(), activityId: id, at: now, text });
  if(c.type==='projectContract'){const p=s.projects.find(p=>p.id===c.id);if(!p)throw new Error('Cliente não encontrado.');Object.assign(p,contractFields(c));return s;}
  if(c.type==='projectPackage'){
    const p=s.projects.find(p=>p.id===c.id);if(!p)throw new Error('Cliente não encontrado.');
    p.packageName=validPackage(c.packageName);p.packageUpdatedAt=now;return s;
  }
  if(c.type==='projectNotes'){
    const p=s.projects.find(p=>p.id===c.id);if(!p)throw new Error('Cliente não encontrado.');
    if(c.section!=='important'&&c.section!=='promises')throw new Error('Selecione uma seção válida do projeto.');
    if(typeof c.text!=='string'||c.text.length>30000)throw new Error('Use até 30.000 caracteres nas anotações.');
    if(c.section==='important'){if(p.importantNotes!==c.text){p.importantNotes=c.text;p.importantNotesUpdatedAt=now;}}
    else{p.specialConditions=c.text;p.specialConditionsUpdatedAt=now;}
    return s;
  }
  if (c.type === 'projectPage') {
    const p = s.projects.find(p => p.id === c.id); if (!p) throw new Error('Cliente não encontrado.');
    if (typeof c.agency !== 'string' || !['Clean','Minimum','Interno','A definir'].includes(c.agency)) throw new Error('Selecione a página do cliente.');
    p.agency = c.agency; return s;
  }
  if (c.type === 'briefing') {
    const p = s.projects.find(p => p.id === c.id); if (!p) throw new Error('Cliente não encontrado.');
    if (typeof c.text !== 'string' || c.text.length > 30000) throw new Error('O briefing deve ter até 30.000 caracteres.');
    p.briefing = c.text; p.briefingUpdatedAt = now; return s;
  }
  if (c.type === 'addPerson') {
    if(HOLDING_PEOPLE.some(p=>p.name.toLowerCase()===String(c.name).trim().toLowerCase()))throw new Error('Clean e Minimum já existem como setores de espera.');
    s.people.push({ id: uid(), name: required(c.name, 'o nome', 70), role: required(c.role, 'a função', 90), capacity: numeric(c.capacity, 40, 80), color: ['#dfd3fc','#ffdcc7','#cce6dd','#d4dff6'][s.people.length % 4] }); return s;
  }
  if (c.type === 'editPerson') { const p = s.people.find(p => p.id === c.id); if (!p) throw new Error('Colaborador não encontrado.'); if(isHolding(p))throw new Error('Os setores Clean e Minimum são permanentes e não têm metas.'); if(HOLDING_PEOPLE.some(p=>p.name.toLowerCase()===String(c.name).trim().toLowerCase()))throw new Error('Esse nome está reservado ao setor de espera.'); p.name = required(c.name, 'o nome',70); p.role = required(c.role,'a função',90); p.capacity = numeric(c.capacity,isLeader(p)?1:minimumWeeklyCapacity(p.id),80); return s; }
  if(c.type==='catalogSettings'){s.settings.catalog=validateCatalog(c.catalog);if(c.owners!==undefined){if(!Array.isArray(c.owners)||![21,22,STAGES.length].includes(c.owners.length))throw new Error('Responsáveis inválidos.');s.settings.owners=[...c.owners.map(owner),...s.settings.owners.slice(c.owners.length)];}return s;}
  if (c.type === 'settings') { if (!Array.isArray(c.estimates) || ![7,21,22,STAGES.length].includes(c.estimates.length) || !Array.isArray(c.owners) || c.owners.length !== c.estimates.length) throw new Error('Configuração inválida.'); if (c.leadDays !== undefined && (!Array.isArray(c.leadDays) || c.leadDays.length !== c.estimates.length)) throw new Error('Prazos inválidos.'); const leadDays = Array.isArray(c.leadDays) ? c.leadDays.map(n=>{const d=numeric(n,1,90);if(!Number.isInteger(d))throw new Error('Informe dias úteis inteiros.');return d;}) : s.settings.leadDays; s.settings = { ...s.settings, estimates: [...c.estimates.map(n => numeric(n,1,60000)),...s.settings.estimates.slice(c.estimates.length)], owners: [...c.owners.map(owner),...s.settings.owners.slice(c.owners.length)], ...(leadDays ? {leadDays:[...leadDays,...(s.settings.leadDays??[]).slice(leadDays.length)]} : {}) }; return s; }
  if (c.type === 'create') {
    preventDuplicate(s.projects,required(c.name,'o cliente / projeto',90));
    const serviceId=c.serviceId??(Number(c.stage)===18?'digital_card':Number(c.stage)===3?'custom_arts':undefined);
    const plan=serviceId!==undefined?servicePlan(s.settings.catalog,serviceId,c.artItems):null;
    const stage = plan?.stage??numeric(c.stage,0,STAGES.length-1); if (!Number.isInteger(stage)) throw new Error('Etapa inválida.');
    const projectId = uid(), id = uid(), date = validDate(c.due), packageName=validPackage(c.packageName);
    const p: Project = { clientType:'new', id: projectId, name: required(c.name,'o cliente / projeto',90), agency: required(c.agency,'a agência',60), description: typeof c.description === 'string' ? c.description.slice(0,2000) : '', color: ['#e8d9f5','#dbe5cf','#f4d8ca','#d8e2ed'][s.projects.length % 4], stages: [stage], workflowMode:'flexible', createdAt: now };
    Object.assign(p,contractFields(c));
    s.projects.push(p);
    s.activities.push({ id, projectId, stage, ...customProcessFields(stage,c), ownerId: owner(c.ownerId), status: plan?.kind==='revision'?'changes':c.queued === true ? 'queued' : 'todo', estimate: plan?.estimate??estimateForStage(stage,c.estimate), ...(plan?plannedService(plan):{}), ...(plan?.deadlineHours?{dueAt:new Date(Date.parse(now)+plan.deadlineHours*3600000).toISOString()}:{}), due: plan?.deadlineHours?dateKey(new Date(Date.parse(now)+plan.deadlineHours*3600000)):date, scheduled: c.queued === true ? '' : validDate(c.scheduled || date), ...(c.queued === true ? {targetWeek:weekStart(validDate(c.targetWeek || date))} : {}), priority: c.priority === 'high' ? 'high' : 'normal', decisions: [], logs: [], timer: null, createdAt: now });
    event(id, c.queued === true ? 'Projeto recebido na fila de entrada, aguardando programação.' : 'Projeto criado e primeira atividade distribuída.'); return s;
  }
  if (c.type === 'reorderDay') {
    if (!Array.isArray(c.ids) || c.ids.length < 2 || c.ids.length > 200) throw new Error('Lista de ordenação inválida.');
    const items = c.ids.map(id => s.activities.find(a => a.id === id && !a.deleted)).filter((a): a is Activity => !!a);
    if (items.length !== c.ids.length) throw new Error('Atividade não encontrada para reordenar.');
    const day = items[0].scheduled;
    const sameWeekend = !['1','2','3','4','5'].includes(String(new Date(day+'T12:00:00Z').getUTCDay())) && items.every(a => [0,6].includes(new Date(a.scheduled+'T12:00:00Z').getUTCDay()) && weekStart(a.scheduled) === weekStart(day));
    if (!day || (!sameWeekend && items.some(a => a.scheduled !== day))) throw new Error('A reordenação só pode ser feita dentro do mesmo dia.');
    items.forEach((a, index) => { a.dayOrder = index; });
    return s;
  }
  const a = s.activities.find(a => a.id === c.id); if (!a) throw new Error('Atividade não encontrada.');
  if(isHolding(s.people.find(p=>p.id===a.ownerId))&&['timer','log','ready','approve','changes'].includes(c.type))throw new Error('Designe um colaborador antes de iniciar, concluir ou avaliar a produção.');
  if (a.deleted) throw new Error('Este card está na lixeira. Restaure-o antes de alterar.');
  if (isClosed(a)) throw new Error('Esta etapa já foi aprovada. O histórico está preservado.');
  if(a.correction&&!['ready','timer','reschedule','reassign'].includes(c.type))throw new Error('Use o card original para movimentar a etapa do projeto.');
  switch (c.type) {
    case 'reschedule': {
      if (!['queued','todo','doing','changes'].includes(a.status)) throw new Error('Esta entrega está fora da produção.');
      const scheduled = validDate(c.scheduled);
      if (a.status === 'queued') a.status = 'todo';
      if (scheduled !== a.scheduled) { a.scheduled = scheduled; delete a.dayOrder; event(a.id, `Dia de trabalho alterado para ${scheduled.split('-').reverse().join('/')}. Prazo de entrega mantido.`); }
      break;
    }
    case 'reassign': {
      const nextOwner=owner(c.ownerId);if(nextOwner===a.ownerId)throw new Error('Escolha outro responsável.');
      if(manualEstimateStage(a.stage)&&!a.correction&&(inProduction(a)||awaitingPlan(a))){
        a.estimate=estimateForStage(a.stage,c.estimate??a.estimate);
        Object.assign(a,customProcessFields(a.stage,c,a.customProcess));
      }
      const oldName=s.people.find(p=>p.id===a.ownerId)?.name??a.ownerId;
      stopTimer(a,now);snapshotOwners(a);a.executionCycleStartedAt=now;a.ownerId=nextOwner;
      if(a.status==='doing')a.status='todo';
      event(a.id,`Responsável alterado de ${oldName} para ${s.people.find(p=>p.id===nextOwner)?.name} por ${required(c.performedBy,'o líder')}. Etapa, prazos, arquivos e autoria das entregas preservados.`);break;
    }
    case 'edit': {
      const serviceId=c.serviceId??(!a.serviceId&&a.stage===18&&!isRevision(a)?'digital_card':undefined);
      const plan=serviceId!==undefined?servicePlan(s.settings.catalog,serviceId,c.artItems):null;
      if(plan&&!inProduction(a)&&!awaitingPlan(a))throw new Error('Altere o serviço enquanto o material está em produção ou na fila de entrada.');
      if(plan&&(plan.stage!==a.stage||(plan.kind==='revision')!==isRevision(a)))throw new Error('Use Mover com PIN para trocar a etapa ou encaminhar para alteração.');
      const nextOwner = owner(c.ownerId); if (nextOwner !== a.ownerId||plan&&plan.serviceId!==a.serviceId) {stopTimer(a,now);snapshotOwners(a);a.executionCycleStartedAt=now;}
      Object.assign(a,customProcessFields(a.stage,c,a.customProcess));
      a.ownerId = nextOwner; if(plan){Object.assign(a,plannedService(plan));a.estimate=plan.estimate;}else if(!a.serviceId){a.estimate=estimateForStage(a.stage,c.estimate);} a.due = validDate(c.due); if(plan?.deadlineHours){a.dueAt=new Date(Date.parse(now)+plan.deadlineHours*3600000).toISOString();a.due=dateKey(new Date(a.dueAt));}else if(plan||c.due!==previous.activities.find(t=>t.id===a.id)?.due)delete a.dueAt; a.scheduled = c.scheduled ? validDate(c.scheduled) : (awaitingPlan(a) ? '' : validDate(c.scheduled)); if(a.status==='queued'&&a.scheduled)a.status='todo'; if(c.targetWeek)a.targetWeek=weekStart(validDate(c.targetWeek)); a.priority = c.priority === 'high' ? 'high' : 'normal'; event(a.id,'Planejamento da atividade atualizado.'); break;
    }
    case 'timer': {
      if (!inProduction(a)) throw new Error('Programe a atividade em produção antes de iniciar o cronômetro.');
      if (a.timer) { stopTimer(a,now); event(a.id,'Cronômetro pausado.'); }
      else { requireNoteAcknowledgement(s,a); for (const other of s.activities.filter(x => x.ownerId === a.ownerId && x.timer)) { stopTimer(other,now); event(other.id,'Cronômetro pausado ao iniciar outra atividade.'); } a.timer = { at: now, kind: isRevision(a) ? 'revision' : 'initial' }; if (a.status === 'todo') a.status = 'doing'; event(a.id,'Cronômetro iniciado.'); } break;
    }
    case 'log': {
      throw new Error('Tempo de execução só pode ser registrado pelo cronômetro iniciado com o PIN do responsável.');
    }
    case 'ready': {
      if (!inProduction(a)) throw new Error('Somente uma atividade em produção pode ser concluída.');
      stopTimer(a,now); a.status=a.correction?'archived':'ready';
      a.deliveries ??= []; a.deliveries.push(productionDelivery(a,now));a.executionCycleStartedAt=now;
      if(a.correction){
        event(a.id,'Correção concluída e registrada no histórico.');
        event(a.correction.sourceId,'Correção de '+a.correction.item+' concluída por '+personName(s,a.ownerId)+'.');
        break;
      }
      event(a.id,`Entrega de ${s.people.find(p=>p.id===a.ownerId)!.name} pronta. Aviso disponível na fila do suporte.`); break;
    }
    case 'returnProduction': {
      if(a.status!=='ready')throw new Error('Só entregas ainda não enviadas podem voltar para produção.');
      const delivery=a.deliveries?.at(-1);if(delivery)delivery.returnedAt=now;
      a.status=isRevision(a)?'changes':'todo'; event(a.id,'Entrega devolvida à produção antes do envio, sem reprovação do cliente.'); break;
    }
    case 'submit': {
      if(a.status!=='ready')throw new Error('Marque o trabalho como pronto antes de registrar o envio.');
      const sentBy=required(c.sentBy,'quem realizou o envio',80),delivery=a.deliveries?.at(-1);
      if(!delivery || delivery.sentAt)throw new Error('Entrega pronta não encontrada.');
      delivery.sentAt=now; delivery.sentBy=sentBy; delivery.note=typeof c.note==='string'?c.note.slice(0,1000):'';
      a.status='review'; event(a.id,`Envio ao cliente registrado por ${sentBy}. Aguardando feedback.${delivery.note?' '+delivery.note:''}`); break;
    }
    case 'changes': {
      if (a.status !== 'review') throw new Error('Registre o envio ao cliente primeiro.');
      if(a.serviceId)throw new Error('Use Mover com PIN para selecionar o serviço e o planejamento da próxima etapa.');
      const feedback=required(c.feedback,'o pedido de alteração',2000);
      if(c.revisionMode!==undefined&&!['queue','schedule'].includes(String(c.revisionMode)))throw new Error('Defina o destino da alteração.');
      const scheduled=c.revisionMode==='queue'?'':c.scheduled?validDate(c.scheduled):'';
      if(c.revisionMode==='schedule'&&!scheduled)throw new Error('Escolha o dia de produção da alteração.');
      const due=c.due?validDate(c.due):a.due;
      stopTimer(a,now);
      a.decisions.push({type:'changes',at:now,feedback,destination:{kind:'revision',stage:a.stage,ownerId:a.ownerId,due,scheduled}});
      a.status='changes';a.workKind='revision';a.scheduled=scheduled;a.due=due;
      delete a.completionLink;delete a.completionLinkNotApplicable;
      a.targetWeek=weekStart(scheduled||dateKey());
      event(a.id,`Material reprovado. Destino: alteração de ${STAGES[a.stage]} (rodada ${revisions(a)}). Pedido: ${feedback}. ${scheduled?'Produção em '+scheduled.split('-').reverse().join('/'):'Na fila de entrada, aguardando programação.'}`); break;
    }
    case 'approve': {
      if (a.status !== 'review') throw new Error('Registre o envio ao cliente primeiro.');
      if(a.serviceId)throw new Error('Use Mover com PIN para selecionar o serviço e o planejamento da próxima etapa.');
      const p=s.projects.find(p=>p.id===a.projectId)!,nextStage=p.stages.find(x=>x>a.stage);
      if(nextStage===undefined&&!p.stages.filter(stage=>stage!==a.stage).every(stage=>s.activities.some(t=>t.projectId===p.id&&t.stage===stage&&t.status==='approved'&&!t.deleted)))throw new Error('Conclua ou restaure as etapas anteriores antes de finalizar o projeto.');
      stopTimer(a,now);
      const decision:Decision={type:'approved',at:now,feedback:''};
      a.decisions.push(decision);a.status='approved';a.approvedAt=now;
      if(nextStage!==undefined){
        if(s.activities.some(x=>!x.correction&&x.projectId===p.id&&x.stage===nextStage))throw new Error('A próxima etapa já existe.');
        if(!['queue','schedule'].includes(String(c.nextMode)))throw new Error('Defina o planejamento da próxima etapa.');
        const leadDays=numeric(c.nextLeadDays,1,90); if(!Number.isInteger(leadDays))throw new Error('Informe dias úteis inteiros.');
        const nextOwner=owner(c.nextOwnerId),estimate=estimateForStage(nextStage,c.nextEstimate),due=businessDate(dateKey(),leadDays);
        const scheduled=c.nextMode==='schedule'?validDate(c.nextScheduled):'';
        if(scheduled&&(scheduled<dateKey()||scheduled>due))throw new Error('O dia de produção deve ficar entre hoje e o prazo de entrega.');
        const id=uid();
        decision.destination={kind:'stage',stage:nextStage,ownerId:nextOwner,due,scheduled};
        event(a.id,`Material aprovado. Destino: ${STAGES[nextStage]}, com ${s.people.find(p=>p.id===nextOwner)!.name}. ${scheduled?'Produção em '+scheduled.split('-').reverse().join('/'):'Na fila de entrada para programação.'}`);
        s.activities.push({id,projectId:p.id,stage:nextStage,...customProcessFields(nextStage,c),ownerId:nextOwner,status:scheduled?'todo':'queued',estimate,due,scheduled,targetWeek:weekStart(scheduled||due),leadDays,priority:a.priority,decisions:[],logs:[],timer:null,createdAt:now});
        event(id,`Etapa liberada após aprovação de ${STAGES[a.stage]}. Prazo: ${leadDays} dias úteis, até ${due.split('-').reverse().join('/')}. ${scheduled?'Produção programada.':'Na fila de entrada para programação.'}`);
      }else{
        decision.destination={kind:'finished',stage:a.stage,ownerId:a.ownerId,due:a.due,scheduled:a.scheduled};
        event(a.id,'Material aprovado. Todas as etapas concluídas. Destino: Projeto finalizado.');
      }
      break;
    }
    default: throw new Error('Ação não reconhecida.');
  }
  return s;
}

export const TRASH_RETENTION_MS = 15 * 24 * 60 * 60 * 1000;
export function activeWorkspace(w: Workspace): Workspace {
  const activities = w.activities.filter(a => !a.deleted);
  return {...w, activities, projects:w.projects.filter(p => activities.some(a=>a.projectId===p.id))};
}
// Called only by the API after server-side PIN authorization for deletion.
// Never dispatch these commands from applyCommand, which handles ordinary edits.
export function applyTrashCommand(previous: Workspace, c: Command, actorId?: string, nowMs = Date.now()): Workspace {
  const s=structuredClone(previous), a=s.activities.find(a=>a.id===c.id), now=new Date(nowMs).toISOString();
  if(!a) throw new Error('Card não encontrado. Atualize o painel.');
  const name=required(c.performedBy,'o nome de quem está realizando a ação',80);
  if(name.length<2 || /[\u0000-\u001f\u007f]/.test(name)) throw new Error('Informe seu nome corretamente.');
  if(c.type==='deleteCard') {
    if(a.deleted) throw new Error('Este card já está na lixeira.');
    const p=s.projects.find(p=>p.id===a.projectId)!;
    stopTimer(a,now);
    a.deleted={id:uid(),deletedAt:now,expiresAt:new Date(nowMs+TRASH_RETENTION_MS).toISOString(),deletedBy:name};
    s.deletionHistory ??= [];
    s.deletionHistory.push({...a.deleted,activityId:a.id,projectId:p.id,projectName:p.name,agency:p.agency,stage:a.stage,...(actorId?{actorId}:{})});
    s.events.push({id:uid(),activityId:a.id,at:now,text:`Card enviado à lixeira por ${name}. Recuperação disponível por 15 dias corridos.`});
  } else if(c.type==='restoreCard') {
    if(!a.deleted) throw new Error('Este card não está na lixeira.');
    if(nowMs>=Date.parse(a.deleted.expiresAt)) throw new Error('O prazo de recuperação de 15 dias terminou.');
    const record=s.deletionHistory?.find(r=>r.id===a.deleted!.id);
    if(!record) throw new Error('Registro de exclusão não encontrado.');
    record.restoredAt=now;record.restoredBy=name;if(actorId)record.restoredActorId=actorId;
    delete a.deleted; a.timer=null;
    s.events.push({id:uid(),activityId:a.id,at:now,text:`Card restaurado por ${name}. Planejamento, arquivos e histórico preservados; cronômetro pausado.`});
  } else throw new Error('Ação de lixeira inválida.');
  return s;
}
export function expireTrash(previous: Workspace, nowMs=Date.now()): {workspace:Workspace;expiredIds:string[]} {
  const expiredIds=previous.activities.filter(a=>a.deleted && nowMs>=Date.parse(a.deleted.expiresAt)).map(a=>a.id);
  if(!expiredIds.length) return {workspace:previous,expiredIds};
  const workspace=structuredClone(previous), now=new Date(nowMs).toISOString();
  for(const a of workspace.activities.filter(a=>expiredIds.includes(a.id))) {
    const record=workspace.deletionHistory?.find(r=>r.id===a.deleted!.id);
    if(record)record.purgedAt=now;
  }
  workspace.activities=workspace.activities.filter(a=>!expiredIds.includes(a.id));
  workspace.events=workspace.events.filter(e=>!expiredIds.includes(e.activityId));
  if(workspace.movements)workspace.movements=workspace.movements.filter(m=>!expiredIds.includes(m.sourceId)&&!expiredIds.includes(m.targetId));
  // The client and its briefing are separate records. Other stages are unaffected.
  return {workspace,expiredIds};
}

// Dispatched only after shared PIN authorization in the API. The label is local
// to this activity; it never changes deadlines, time logs or approval metrics.
export function applyUrgencyCommand(previous: Workspace, c: Command, actorId?: string): Workspace {
  if(c.type!=='setUrgency' || typeof c.urgent!=='boolean')throw new Error('Informe se a etiqueta Urgente deve ser aplicada ou removida.');
  const s=structuredClone(previous),a=s.activities.find(a=>a.id===c.id);
  if(!a)throw new Error('Card não encontrado.');
  if(a.deleted)throw new Error('Este card está na lixeira. Restaure-o antes de alterar.');
  const name=required(c.performedBy,'o nome de quem está alterando a urgência',80);
  if(name.length<2 || /[\u0000-\u001f\u007f]/.test(name))throw new Error('Informe seu nome corretamente.');
  if(Boolean(a.urgent)===c.urgent)throw new Error(c.urgent?'Este card já está marcado como urgente.':'Este card já está sem a etiqueta Urgente.');
  const at=new Date().toISOString();
  if(c.urgent)a.urgent={at,by:name,...(actorId?{actorId}:{})};else delete a.urgent;
  s.events.push({id:uid(),activityId:a.id,at,text:`Etiqueta Urgente ${c.urgent?'aplicada':'removida'} por ${name}.`,...(actorId?{actorId}:{})});
  return s;
}

export type DeliveryBucket = 'ready' | 'review' | 'finished';
export function isProjectFinalized(w: Workspace, projectId: string): boolean {
  const p=w.projects.find(p=>p.id===projectId);
  if(p?.finished)return w.activities.some(a=>a.id===p.finished!.activityId&&!a.deleted);
  return !!p?.stages.length && p.stages.every(stage=>w.activities.some(a=>a.projectId===projectId&&a.stage===stage&&a.status==='approved'&&!a.deleted));
}
// A finished project is counted once, even when several stages match a person
// filter. Completion is checked against the entire project, not the filtered UI.
export function deliveryBuckets(w:Workspace,scope=w.activities):Record<DeliveryBucket,Activity[]> {
  const active=scope.filter(a=>!a.deleted),ids=new Set(active.map(a=>a.projectId));
  return {
    ready:active.filter(a=>a.status==='ready'),
    review:active.filter(a=>a.status==='review'),
    finished:w.projects.filter(p=>ids.has(p.id)&&isProjectFinalized(w,p.id)).map(p=>w.activities.find(a=>a.projectId===p.id&&(p.finished?a.id===p.finished.activityId:a.stage===p.stages.at(-1)&&a.status==='approved')&&!a.deleted)!),
  };
}
export function movementSummary(activities:Activity[],month:string,movements:Movement[]=[]){
  const rows=[...STAGES.map((label,stage)=>({key:String(stage),label,approved:0,changes:0,moved:0})),...(['ready','review','finished'] as const).map(key=>({key,label:key==='ready'?'Material pronto':key==='review'?'Material enviado':'Projeto finalizado',approved:0,changes:0,moved:0})),{key:'unrecorded',label:'Destino não registrado',approved:0,changes:0,moved:0}];
  const rowFor=(d?:DecisionDestination)=>rows.find(r=>r.key===(d?(['ready','review','finished'].includes(d.kind)?d.kind:String(d.stage)):'unrecorded'))??rows.at(-1)!;
  const active=activities.filter(a=>!a.deleted),ids=new Set(active.map(a=>a.id));
  for(const a of active)for(const d of a.decisions){
    if(!d.metricsExcluded&&(!a.metricsStartAt||Date.parse(d.at)>=Date.parse(a.metricsStartAt))&&dateKey(new Date(d.at)).startsWith(month))rowFor(d.destination)[d.type]++;
  }
  for(const m of movements)if(m.result==='none'&&ids.has(m.sourceId)&&(!active.find(a=>a.id===m.sourceId)?.metricsStartAt||Date.parse(m.at)>=Date.parse(active.find(a=>a.id===m.sourceId)!.metricsStartAt!))&&dateKey(new Date(m.at)).startsWith(month))rowFor(m.destination).moved++;
  return rows.filter(r=>r.approved+r.changes+r.moved>0);
}

export function metricLogs(a:Activity){return a.logs.filter(l=>l.metricsRetained||!a.metricsStartAt||Date.parse(l.at)>=Date.parse(a.metricsStartAt)).map(l=>{if(!l.metricsRetained&&a.metricsStartAt&&l.note==='Cronômetro')return {...l,minutes:Math.min(l.minutes,Math.max(0,(Date.parse(l.at)-Date.parse(a.metricsStartAt))/60000))};return l;});}
export function snapshotOwners(a:Activity){for(const d of a.decisions)d.ownerId??=a.ownerId;for(const l of a.logs)l.ownerId??=a.ownerId;}
type MetricActivity=Activity&{metricFirstDecision?:Decision|null};
function firstEvaluation(a:MetricActivity){return a.metricFirstDecision===undefined?a.decisions[0]:a.metricFirstDecision;}
export function metricActivities(list:Activity[],person:string):MetricActivity[]{
 list=list.map(a=>({...a,decisions:a.decisions.filter(d=>!d.metricsExcluded&&(!a.metricsStartAt||Date.parse(d.at)>=Date.parse(a.metricsStartAt))),logs:metricLogs(a),approvedAt:a.approvedAt&&(!a.metricsStartAt||Date.parse(a.approvedAt)>=Date.parse(a.metricsStartAt))?a.approvedAt:undefined}));
 if(person==='all')return list;
 return list.map(a=>{const first=firstEvaluation(a);return {...a,metricFirstDecision:first&&(first.ownerId??a.ownerId)===person?first:null,decisions:a.decisions.filter(d=>(d.ownerId??a.ownerId)===person),logs:a.logs.filter(l=>(l.ownerId??a.ownerId)===person),timer:a.ownerId===person?a.timer:null,approvedAt:a.decisions.some(d=>d.type==='approved'&&(d.ownerId??a.ownerId)===person)?a.approvedAt:undefined};}).filter(a=>a.ownerId===person||a.decisions.length>0||a.logs.length>0);
}

// Generate a production key that blocks same-round double counting on the same
// un-sent execution while keeping distinct keys for reused, reassigned, or post-send work.
export function nextProductionKey(a:Activity){
 const workKind=a.workKind??(isRevision(a)?'revision':'initial');
 const baseKey=workKind==='resend'?`${a.id}:resend:${a.resendCount??1}`:`${a.id}:round:${revisions(a)}`;
 const active=a.deliveries?.filter(d=>!d.returnedAt&&!d.metricsExcluded)??[];
 const collides=active.some(d=>(d.productionKey??`${a.id}:round:${d.round}`)===baseKey&&(d.readyBy!==a.ownerId||d.scheduled!==a.scheduled));
 if(!collides)return baseKey;
 const scoped=`${baseKey}:${a.ownerId}:${a.scheduled}`;
 const sameScoped=active.filter(d=>d.productionKey===scoped||d.productionKey?.startsWith(scoped+'#'));
 if(!sameScoped.length||sameScoped.some(d=>!d.sentAt))return sameScoped.at(-1)?.productionKey??scoped;
 return `${scoped}#${sameScoped.length+1}`;
}

// Freeze the production weight, designer, scheduled day and deadline at completion.
// A repeat submission of the same round cannot manufacture extra production.
export function productionDelivery(a:Activity,at:string,countsAsProduction=true):Delivery{
 countsAsProduction=countsAsProduction&&!a.correction;
 const workKind=a.workKind??(isRevision(a)?'revision':'initial');
 const productionKey=nextProductionKey(a);
 const earlier=a.deliveries?.find(d=>d.productionKey===productionKey&&d.productionMinutes!==undefined&&!d.returnedAt);
 const previousAt=a.deliveries?.filter(d=>!d.returnedAt).at(-1)?.readyAt;
 const execution=currentExecutionLogs({...a,logs:metricLogs(a)}).filter(l=>(!previousAt||l.at>previousAt));
 return {idealMinutes:earlier?.idealMinutes??earlier?.productionMinutes??a.estimate,...(execution.length?{executionMinutes:execution.reduce((n,l)=>n+l.minutes,0)}:{}),...(a.customProcess?{serviceLabel:earlier?.serviceLabel??activityLabel(a)}:{}),...(a.serviceId?{serviceId:earlier?.serviceId??a.serviceId,serviceLabel:earlier?.serviceLabel??activityLabel(a),serviceComponents:structuredClone(earlier?.serviceComponents??a.serviceComponents??[])}:{}),id:uid(),round:revisions(a),readyAt:at,readyBy:a.ownerId,scheduled:a.scheduled,due:a.due,dueAt:a.dueAt,workKind,productionKey,countsAsProduction,...(countsAsProduction?{productionMinutes:earlier?.productionMinutes??a.estimate}:{})};
}

export function plannedService(plan:ReturnType<typeof servicePlan>){return {serviceId:plan.serviceId,artItems:plan.artItems,serviceComponents:plan.components,leadDays:plan.leadDays,workKind:plan.kind==='revision'?'revision' as const:'initial' as const};}

export function contractFields(c:Command){const packageName=validPackage(c.packageName);if(!packageName)throw new Error('Informe o pacote contratado.');if(!['yes','no',true,false].includes(c.hasPromises as string|boolean))throw new Error('Informe se houve promessas, brindes ou acordos.');const hasPromises=c.hasPromises==='yes'||c.hasPromises===true;return {packageName,firstDelivery:validDate(c.firstDelivery),agreedDeadlines:required(c.agreedDeadlines,'os prazos combinados',3000),deliverables:required(c.deliverables,'o que será entregue no pacote',10000),hasPromises,specialConditions:hasPromises?required(c.specialConditions,'as promessas, brindes ou acordos',10000):'Nenhuma promessa, brinde ou acordo fora do pacote.'};}
