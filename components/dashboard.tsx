'use client';
import {minimumWeeklyCapacity} from '../lib/production-goals';
import {productionStartBlock} from '../lib/production-day';
import {ProductionAttentionBanner} from './production-attention';
import {productionWeek,productionWeekRows,type ProductionWeekRow} from '../lib/production-week';
import {executionAverages,executionTotals,monthProduction} from '../lib/performance';
import {dailyWorkedSeconds} from '../lib/daily-time';
import {CollapsibleWorkCard} from './collapsible-work-card';

import { useCallback, useMemo, useEffect, useRef, useState } from 'react';
import { ShoppingBag, FolderClock, LayoutDashboard, CalendarDays, FolderKanban, ChartNoAxesCombined, Users, Settings2, Search, Plus, ChevronLeft, ChevronRight, ArrowUp, ArrowDown, ArrowUpRight, ArrowRight, Clock3, Check, CheckCheck, RotateCcw, X, Send, MoreHorizontal, List, Columns3, CheckCircle2, Flag, LoaderCircle, Menu, HelpCircle, Sparkles, Calendar, Pencil, AlertCircle, ExternalLink, FileText, Paperclip, Inbox, Trash2, ShieldCheck, Crown } from 'lucide-react';
import { safeHref } from '../lib/utils';
import { Avatar, Badge, displayDate, Empty, Modal, PageBadge, shortDate, type DashboardData, type Mutate, type View } from './dashboard-shared';
import { ApprovalPanel, Metrics } from './metrics-view';
import { TaskDetail } from './task-detail';
import {SALES_TEAM,pendingPaymentAlerts,upcomingBirthdays,type BirthdayReminder,type Commercial,type PendingPaymentAlert} from '../lib/commercial';
import {money} from './business-common';
import {CommercialPanel} from './commercial';
import {NewClients} from './new-clients';
import {PaymentAgenda} from './payment-agenda';
import {ClientTransition} from './client-transition';
import {ChangePasswordPanel,UserPermissionsPanel} from './user-permissions';
import {hasPermission} from '../lib/auth';
import {PinCenter} from './pin-center';
import {dailyMotivation,OperationConfirm} from './operation-confirm';
import {needsNoteAcknowledgement} from '../lib/important-notes';
import {ContractEditor} from './project-contract';
import {ActivityTimer} from './activity-timer';
import {TimeAuditPanel} from './time-audit';
import {DailyTime} from './daily-time-summary';
import {BackupPanel} from './backups';
import {activeDay} from '../lib/day-tracking';
import {LeadershipContext,LeadershipDialog,LeadershipGate,useLeadership,type Access} from './leadership';
import {DayControls} from './day-controls';
import {TimeAnalysis} from './time-analysis';
import {CardCorrections} from './task-correction';
import {ServiceSummary,CreateActivityForm,ActivityPlanningForm,CatalogSettingsPanel} from './service-catalog';
import { isLeader,isHolding,PACKAGES, STAGES, STATUS, ACTIVE_STAGES, stageDefaults, activityLabel, isClosed, metricActivities, type Activity, type Workspace, type Command, type Person, type Status, type DeliveryBucket, isProjectFinalized, dateKey, weekStart, shiftDate, businessDate, hours, minutes, initials, revisions, firstPass, pageTone, inProduction, awaitingPlan, activeWorkspace } from '../lib/model';

import {compareActivityPriority,compareDayCards,projectPriority} from '../lib/activity-ordering';
import { BriefingPanel, StageFilesPanel } from './client-files';
import { PackageBadge, PackageSelector, ProjectTextPanel } from './project-details';
import { PerformancePanel } from './performance';
import {MonthlyMetricsArchive} from './monthly-history';
import {HoldingQueue,RemovePerson} from './team-sectors';
import {DesignerSpotlight} from './designer-spotlight';
import type {MonthlySpotlight} from '../lib/performance';
import {JourneyPeriods} from './journey-periods';
import {JourneyReport,WeekdayApproval} from './journey-report';
import {DayPlanning} from './day-planning';
import {leadershipAlerts} from '../lib/leadership-alerts';
import {LeadershipAlerts} from './leadership-alerts';
import {ReassignControl} from './reassign';
import { MoveControl,MoveForm } from './move-card';
import { UrgentBadge, UrgencyControl } from './urgency';
import { TrashView } from './trash';
import {ProjectNameEditor} from './project-name';
import { WorkflowPulse, DeliveryActions, FlowCenter, Intake, ProjectJourney, MaterialResult, MovementMetrics } from './workflow';

const nav = [{id:'alerts',label:'Alertas da liderança',icon:AlertCircle},{id:'commercial',label:'Comercial',icon:ShoppingBag},{id:'new-clients',label:'Clientes novos',icon:Users},{id:'transition',label:'Transição de clientes',icon:FolderClock},{id:'payments',label:'Pagamentos',icon:CalendarDays},{id:'overview',label:'Visão geral',icon:LayoutDashboard},{id:'week',label:'Minha semana',icon:CalendarDays},{id:'intake',label:'Entrada e próximas',icon:Inbox},{id:'deliveries',label:'Central de entregas',icon:Send},{id:'projects',label:'Projetos',icon:FolderKanban},{id:'metrics',label:'Métricas',icon:ChartNoAxesCombined},{id:'journey-report',label:'Relatório de jornada',icon:CalendarDays},{id:'analysis',label:'Planilha e cronograma',icon:Clock3},{id:'team',label:'Equipe',icon:Users},{id:'trash',label:'Lixeira',icon:Trash2},{id:'admin',label:'Painel Admin',icon:Crown},{id:'security',label:'Segurança e backup',icon:ShieldCheck}] as const;

function defaultPersonForUser(d: DashboardData | null): string {
  const user = d?.access?.user;
  if (!d?.workspace || !user || user.role !== 'collaborator' || d.access?.leader) return 'all';
  const userName = user.name.trim().toLowerCase();
  const match =
    d.workspace.people.find((p) => !isHolding(p) && p.authUserId === user.id) ??
    d.workspace.people.find((p) => !isHolding(p) && p.name.trim().toLowerCase() === userName) ??
    d.workspace.people.find((p) => !isHolding(p) && userName.startsWith(p.name.trim().toLowerCase() + ' '));
  return match?.id ?? 'all';
}

function DashboardContent({initialData=null,openSaleRegistration=false}:{initialData?:DashboardData|null;openSaleRegistration?:boolean}){
 const [openSaleForm,setOpenSaleForm]=useState(openSaleRegistration);
 const [data,setData]=useState<DashboardData|null>(initialData),[error,setError]=useState(''),[busy,setBusy]=useState(false),[view,setView]=useState<View>(openSaleRegistration?'commercial':'week'),[person,setPerson]=useState(()=>defaultPersonForUser(initialData)),[search,setSearch]=useState(''),[stage,setStage]=useState('all'),[week,setWeek]=useState(()=>weekStart(dateKey(),true)),[month,setMonth]=useState(()=>dateKey().slice(0,7)),[task,setTask]=useState<string|null>(null),[create,setCreate]=useState(false),[personModal,setPersonModal]=useState<Person|'new'|null>(null),[toast,setToast]=useState<{text:string;error?:boolean}|null>(null),[mobile,setMobile]=useState(false),[help,setHelp]=useState(false),[boardMode,setBoardMode]=useState<'board'|'list'>('board');
 const [weekReference,setWeekReference]=useState(()=>dateKey());
 const reporting=productionWeek(weekReference);
 const selectBoardWeek=(monday:string)=>{
   const offset=(new Date(weekReference+'T12:00:00Z').getUTCDay()+6)%7;
   setWeek(monday);
   setWeekReference(monday===weekStart(dateKey(),true)?dateKey():shiftDate(monday,offset));
 };
 const [motivation,setMotivation]=useState('');
 const [moveTask,setMoveTask]=useState<string|null>(null);
 const [accessDialog,setAccessDialog]=useState(false);const accessWaiters=useRef<((ok:boolean)=>void)[]>([]);
 const dataRef=useRef(data);
 useEffect(()=>{dataRef.current=data;},[data]);
 const currentUser=data?.access?.user??null;
 const leader=!!data?.access?.leader;
 const canClients=hasPermission(currentUser,'can_manage_clients')||hasPermission(currentUser,'can_edit');
 const canMove=hasPermission(currentUser,'can_move')||hasPermission(currentUser,'can_edit');
 const showBirthdayPopup=leader||canClients||canMove;
 const [birthdayAlerts,setBirthdayAlerts]=useState<BirthdayReminder[]>([]);
 const [paymentAlerts,setPaymentAlerts]=useState<PendingPaymentAlert[]>([]);
 const [birthdayModal,setBirthdayModal]=useState(false);
 useEffect(()=>{
  if(!showBirthdayPopup)return;
  let active=true;
  const today=dateKey(),storageKey='ritclean:birthday-popup:'+today;
  fetch('/api/commercial').then(r=>r.ok?r.json():null).then((body:{data?:Commercial}|null)=>{
   if(!active||!body?.data?.sales)return;
   const pending=pendingPaymentAlerts(body.data.sales,today).filter(p=>p.overdue||(p.daysUntil!==null&&p.daysUntil<=3));
   setPaymentAlerts(pending);
   const items=upcomingBirthdays(body.data.sales,today,7);
   if(!items.length)return;
   const signature=items.map(b=>b.saleId).join(',');
   let dismissed='';try{dismissed=window.localStorage.getItem(storageKey)??'';}catch{}
   if(dismissed===signature)return;
   setBirthdayAlerts(items);setBirthdayModal(true);
  }).catch(()=>{});
  return()=>{active=false;};
 },[showBirthdayPopup]);
 const dismissBirthdayModal=()=>{setBirthdayModal(false);try{window.localStorage.setItem('ritclean:birthday-popup:'+dateKey(),birthdayAlerts.map(b=>b.saleId).join(','));}catch{}};
 const unlock=()=>new Promise<boolean>(resolve=>{accessWaiters.current.push(resolve);setAccessDialog(true);});
 const [taskTab,setTaskTab]=useState('activity');
 const [flowTab,setFlowTab]=useState<DeliveryBucket>('ready');
 const [reportDay,setReportDay]=useState(dateKey()),[reportOwner,setReportOwner]=useState('');
 const [planFocus,setPlanFocus]=useState('');
 const [createDate,setCreateDate]=useState(''),[pageFilter,setPageFilter]=useState('all');
 const openTask=(id:string,tab='activity')=>{if(tab==='move'&&!dataRef.current?.workspace.activities.find(a=>a.id===id)?.correction){setMoveTask(id);return;}setTaskTab(tab);setTask(id);};
 const lock=useRef(false);
 const loadAbort=useRef<AbortController|null>(null);
 const lastLoadAt=useRef(0);
 const autoSelectedPerson=useRef(!!initialData?.access?.user);
 const load=useCallback(async(force=false)=>{
  if(!force&&Date.now()-lastLoadAt.current<4000)return;
  loadAbort.current?.abort();
  const ac=new AbortController();
  loadAbort.current=ac;
  try{
   const cur=dataRef.current;
   const query=!force&&cur?.version?`?v=${cur.version}&r=${encodeURIComponent(cur.access?.user?.role??'')}`:'';
   const r=await fetch('/api/workspace'+query,{cache:'no-store',signal:ac.signal});
   lastLoadAt.current=Date.now();
   if(r.status===401){window.location.href='/login';return;}
   if(r.status===304){setError('');return;}
   const d=await r.json().catch(()=>({})) as DashboardData&{error?:string};
   if(!r.ok)throw new Error(d.error||'Não foi possível carregar.');
   setData(previous=>!previous||d.version>=previous.version?d:previous);
   if(!autoSelectedPerson.current&&d.access?.user){autoSelectedPerson.current=true;const nextPerson=defaultPersonForUser(d);if(nextPerson!=='all')setPerson(nextPerson);}
   setError('');
  }catch(e){
   if(e instanceof DOMException&&e.name==='AbortError')return;
   setError(e instanceof Error?e.message:'Não foi possível carregar.');
  }
 },[]);
 useEffect(()=>{const t=setTimeout(()=>{void load(true);},0);return()=>{clearTimeout(t);loadAbort.current?.abort();};},[load]);
 useEffect(()=>{
  const refresh=()=>{if(!lock.current&&document.visibilityState==='visible')void load();};
  window.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',refresh);
  const timer=setInterval(refresh,30000);
  return()=>{window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);clearInterval(timer);};
 },[load]);
 useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(null),5000);return()=>clearTimeout(t);}},[toast]);
 const [fileRequest,setFileRequest]=useState(0);
 const [pendingOperation,setPendingOperation]=useState<{command:Command;done:(c:Command|null)=>void}|null>(null);
 const needsOperationConfirm=(command:Command)=>{
  const current=dataRef.current?.workspace;
  if(!current)return false;
  const act=command.id?current.activities.find(a=>a.id===command.id&&!a.deleted):undefined;
  const proj=act?current.projects.find(p=>p.id===act.projectId):undefined;
  const ownerId=String(command.ownerId??act?.ownerId??'');
  const starting=command.type==='startActivity'||(command.type==='timer'&&!act?.timer);
  if(command.type==='startDay')return !command.confirmedName;
  if(starting)return !command.confirmedName||(!!act&&needsNoteAcknowledgement(proj,ownerId)&&command.notesRead!==true);
  if(command.type==='pauseActivity'||(command.type==='timer'&&!!act?.timer))return !command.reason;
  if(command.type==='endBreak')return command.returnConfirmed!==true;
  return false;
 };
 const mutate:Mutate=async(command,message='Alterações salvas.')=>{
  if(lock.current||!data)return false;
  const current=dataRef.current?.workspace;
  const act=command.id?current?.activities.find(a=>a.id===command.id&&!a.deleted):undefined;
  const ownerId=String(command.ownerId??act?.ownerId??'');
  const targetPerson=current?.people.find(p=>p.id===ownerId);
  const matchesLoggedUser=!!currentUser&&!!targetPerson&&(
   targetPerson.authUserId===currentUser.id||
   targetPerson.name.trim().toLowerCase()===currentUser.name.trim().toLowerCase()||
   currentUser.name.trim().toLowerCase().startsWith(targetPerson.name.trim().toLowerCase()+' ')
  );
  const isStarting=command.type==='startDay'||command.type==='startActivity'||(command.type==='timer'&&!act?.timer);
  let finalCommand=isStarting&&!command.confirmedName&&matchesLoggedUser?{...command,confirmedName:targetPerson!.name}:command;
  if(needsOperationConfirm(finalCommand)){
   const confirmed=await new Promise<Command|null>(resolve=>{
    setPendingOperation({command:finalCommand,done:c=>{setPendingOperation(null);resolve(c);}});
   });
   if(!confirmed)return false;
   finalCommand=confirmed;
  }
  lock.current=true;setBusy(true);try{const sendOnce=(ver:number|undefined)=>fetch('/api/workspace',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:ver,command:finalCommand})});const autoRetryTypes=new Set(['startDay','startActivity','pauseActivity','startBreak','endBreak','endDay','timer']);let r=await sendOnce(dataRef.current?.version);if(r.status===401){window.location.href='/login';return false;}let d=await r.json() as DashboardData&{error?:string;code?:string;activityId?:string;openedActivityId?:string};if(d.workspace)setData(previous=>!previous||d.version>=previous.version?{workspace:d.workspace,version:d.version,access:d.access,spotlight:d.spotlight}:previous);if(r.status===409&&d.workspace&&autoRetryTypes.has(finalCommand.type)){r=await sendOnce(d.version);if(r.status===401){window.location.href='/login';return false;}d=await r.json() as DashboardData&{error?:string;code?:string;activityId?:string;openedActivityId?:string};if(d.workspace)setData(previous=>!previous||d.version>=previous.version?{workspace:d.workspace,version:d.version,access:d.access,spotlight:d.spotlight}:previous);}if(!r.ok){if(d.code==='attachment_required'&&d.activityId){setTask(d.activityId);setTaskTab('activity');setFileRequest(n=>n+1);}throw new Error(d.error);}if(finalCommand.type==='moveCard'&&d.workspace){const targetId=d.openedActivityId??d.workspace.movements?.at(-1)?.targetId;if(targetId){setTask(targetId);setTaskTab('activity');}}if(leader&&['create','edit','reassign'].includes(finalCommand.type)){if(person!=='all'&&typeof finalCommand.ownerId==='string'&&finalCommand.ownerId!==person)setPerson('all');if(finalCommand.type==='create'&&typeof finalCommand.scheduled==='string'&&finalCommand.scheduled&&(finalCommand.scheduled<week||finalCommand.scheduled>shiftDate(week,6)))selectBoardWeek(weekStart(finalCommand.scheduled));}if(currentUser&&currentUser.role!=='ceo'&&['startDay','startActivity','timer'].includes(finalCommand.type)){const key='motivation:'+currentUser.name+':'+dateKey();if(!sessionStorage.getItem(key)){sessionStorage.setItem(key,'1');setMotivation(dailyMotivation(currentUser.name,dateKey()));}}setToast({text:message});return true;}catch(e){setToast({text:e instanceof Error?e.message:'Não foi possível salvar.',error:true});return false;}finally{lock.current=false;setBusy(false);}};
 const finishAccess=async(ok:boolean)=>{if(ok)await load();setAccessDialog(false);accessWaiters.current.splice(0).forEach(resolve=>resolve(ok));};
 const logout=async()=>{if(busy)return;loadAbort.current?.abort();setBusy(true);try{await fetch('/api/auth/logout',{method:'POST'});window.location.href='/login';}finally{setBusy(false);}};
 const allData=data?.workspace;
 const w=useMemo(()=>allData?activeWorkspace(allData):undefined,[allData]);
 const alertMinute=Math.floor(Date.now()/60000);
 const urgentCount=useMemo(()=>leader&&w?leadershipAlerts(w,weekStart(),shiftDate(weekStart(),6),alertMinute*60000).filter(x=>x.urgent).length:0,[leader,w,alertMinute]);
 const selectedPerson=w?.people.find(p=>p.id===person);
 const activePerson=person==='all'||!w||w.people.some(p=>p.id===person)?person:'all';
 const filtered=w?.activities.filter(a=>(activePerson==='all'||a.ownerId===activePerson)&&(pageFilter==='all'||w.projects.find(p=>p.id===a.projectId)?.agency===pageFilter)&&(stage==='all'||a.stage===Number(stage))&&(!search||(w.projects.find(p=>p.id===a.projectId)?.name+' '+activityLabel(a)).toLowerCase().includes(search.toLowerCase()))).sort(compareActivityPriority)||[];
 const metricsFiltered=w?metricActivities(w.activities.filter(a=>(stage==='all'||a.stage===Number(stage))&&(pageFilter==='all'||w.projects.find(p=>p.id===a.projectId)?.agency===pageFilter)),activePerson):[];
 const production=filtered.filter(inProduction);
 const weekTasks=production.filter(a=>a.scheduled>=week&&a.scheduled<=shiftDate(week,6));
 const weekAll=filtered.filter(a=>a.scheduled>=reporting.from&&a.scheduled<=reporting.to);
 const weeklyRows=useMemo(()=>{
   if(!w||(!leader&&view!=='team')||!['overview','week','team'].includes(view))return [];
   if(view==='team'||(stage==='all'&&pageFilter==='all'&&!search))return productionWeekRows(w,weekReference);
   const activities=w.activities.filter(a=>(stage==='all'||a.stage===Number(stage))&&(pageFilter==='all'||w.projects.find(p=>p.id===a.projectId)?.agency===pageFilter)&&(!search||(w.projects.find(p=>p.id===a.projectId)?.name+' '+activityLabel(a)).toLowerCase().includes(search.toLowerCase())));
   return productionWeekRows({...w,activities,planTotals:undefined},weekReference,Date.now(),new Set(activities.map(a=>a.id)));
 },[w,leader,view,weekReference,stage,pageFilter,search,alertMinute]);
 const metricPicker=<div className="section-toolbar"><strong>Semana de produção · {displayDate(reporting.from)} a {displayDate(reporting.to)}</strong><label className="month-label">Data de referência <input type="date" value={weekReference} onChange={e=>{if(e.target.value){setWeekReference(e.target.value);setWeek(weekStart(e.target.value));}}}/></label></div>;
 const title=view==='admin'?'Painel Admin do CEO.':view==='journey-report'?'Relatório de jornada':view==='alerts'?'Alertas da liderança':view==='new-clients'?'Novos clientes, prontos para avançar.':view==='commercial'?'O dia comercial, completo.':view==='transition'?'Do Trello para o RitClean.':view==='payments'?'Pagamentos sob controle.':view==='analysis'?'Cada dia, uma linha do tempo.':view==='trash'?'Uma segunda chance para seus cards.':view==='security'?'Mais proteção para o seu trabalho.':view==='deliveries'?'Cada entrega, no lugar certo.':view==='intake'?'Da entrada à próxima semana.':view==='overview'?(selectedPerson?`A semana de ${selectedPerson.name.split(' ')[0]}.`:'Tudo no seu ritmo.'):view==='week'?'Uma semana bem planejada.':view==='projects'?'Cada projeto, um próximo passo.':view==='metrics'?'Os números por trás da entrega.':view==='team'?'Pessoas que fazem acontecer.':'Um fluxo que funciona para você.';
 const subtitle=view==='admin'?'Gerencie usuários, eleve colaboradores a Supervisores e controle privilégios do sistema.':view==='journey-report'?'Consulte a liberação da agenda, os horários de cada atividade e a produção entregue.':view==='alerts'?'Acompanhe bloqueios de planejamento, jornadas e atividades que precisam de atenção.':view==='new-clients'?'Vendas recebidas por empresa, conferência do suporte e encaminhamento à produção.':view==='commercial'?'Vendas fechadas, metas e documentos do time comercial.':view==='transition'?'Clientes antigos por empresa, com revisão antes da distribuição.':view==='payments'?'Agenda financeira restrita à liderança.':view==='analysis'?'Inícios, conclusões, pausas e intervalos por colaborador.':view==='trash'?'Recupere cards excluídos e consulte quem realizou cada ação.':view==='security'?'Atualize sua senha e gerencie as cópias de segurança.':view==='deliveries'?'Materiais prontos, envios e projetos finalizados. O retorno do cliente fica no card.':view==='intake'?'Organize novos projetos e as próximas etapas antes de distribuir os dias.':view==='overview'?'Projetos organizados. Time conectado. Espaço para criar.':view==='week'?'Distribua o trabalho e encontre o equilíbrio entre as entregas.':view==='projects'?'Do primeiro traço à próxima conquista. Acompanhe toda a jornada.':view==='metrics'?'Produção entregue, pontualidade e desempenho de cada designer.':view==='team'?'Conheça a capacidade e acompanhe o ritmo de cada colaborador.':'Defina os responsáveis e o tempo previsto de cada etapa.';
 const go=(v:View)=>{setOpenSaleForm(false);setPlanFocus('');setView(v);setMobile(false);setSearch('');setStage('all');setPageFilter('all');};
 const openReport=(id:string,day:string)=>{setReportOwner(id);setReportDay(day);go('journey-report');};
 const showTabs=['overview','week','projects','metrics','analysis','intake','deliveries'].includes(view);
 const isSupervisorTitle=currentUser?.role==='supervisor'||currentUser?.id==='b3ec3030-edb6-4db6-b219-c8bab4e71b8f';
 const roleLabel=isSupervisorTitle?'Supervisora':currentUser?.role==='ceo'?'CEO':'Colaborador';
 return <PinCenter user={currentUser}><LeadershipContext.Provider value={{leader,ceo:currentUser?.role==='ceo',unlock}}><div className={'app-shell '+(leader?'leader-mode':'team-mode')}>
  {mobile&&<div className="sidebar-scrim" onClick={()=>setMobile(false)}/>}
  <aside className={'sidebar'+(mobile?' open':'')}>
   <button className="brand" onClick={()=>go('overview')} aria-label="RitClean início"><span className="brand-mark"><i/><i/><i/><i/></span>RitClean<span className="brand-dot">.</span></button>
   <div className="workspace-label"><span className="workspace-logo">c</span><div><strong>Agência Clean</strong><span>Páginas Clean e Minimum</span></div><span className="workspace-online"/></div>
   <div className="nav-label">SEU ESPAÇO</div>
   <nav aria-label="Setores do RitClean">{nav.filter(n=>n.id!=='admin'||currentUser?.role==='ceo').map(n=><button type="button" key={n.id} aria-current={view===n.id?'page':undefined} onClick={()=>{if(n.id==='journey-report'&&person!=='all')setReportOwner(person);go(n.id)}} className={'nav-item'+(view===n.id?' active':'')}><n.icon size={19}/><span>{n.label}</span>{n.id==='alerts'&&urgentCount>0&&<em aria-label={urgentCount+' alertas prioritários nesta semana'}>{urgentCount}</em>}{n.id==='trash'&&allData&&<em>{allData.activities.filter(a=>a.deleted&&Date.parse(a.deleted.expiresAt)>Date.now()).length}</em>}{n.id==='projects'&&w&&<em>{w.projects.length}</em>}{n.id==='deliveries'&&w&&<em className="support-count">{w.activities.filter(a=>a.status==='ready').length}</em>}{n.id==='intake'&&w&&<em>{w.activities.filter(awaitingPlan).length}</em>}</button>)}</nav>
   <div className="sidebar-bottom"><div className="sidebar-tools"><button type="button" className={'nav-item'+(view==='settings'?' active':'')} onClick={()=>go('settings')}><Settings2 size={16}/>Processos</button><button type="button" className="nav-item" onClick={()=>setHelp(true)}><HelpCircle size={16}/>Ajuda</button></div><div className="user-profile"><span className="profile-avatar">{currentUser?.name?currentUser.name.slice(0,2).toUpperCase():'RC'}</span><div><strong>{currentUser?.name??'Carregando…'}</strong><span>{roleLabel}</span></div><span className="online-dot"/></div></div>
  </aside>
  <div className="app-main">
   <header className="topbar"><div className="breadcrumbs"><button type="button" className="icon-btn mobile-only" onClick={()=>setMobile(true)} aria-label="Abrir menu"><Menu size={21}/></button><span>Workspace</span><ChevronRight size={14}/><strong>{nav.find(n=>n.id===view)?.label||'Processos'}</strong></div><div className="topbar-right"><span className="demo-label"><span/>{roleLabel}</span><span className="divider"/><span className="save-state">{busy?<LoaderCircle size={14} className="spin"/>:error?<AlertCircle size={15}/>:<CheckCheck size={15}/>}<span>{busy?'Salvando…':error?'Sincronização pendente':'Salvo automaticamente'}</span></span><button type="button" disabled={busy} className="btn access-switch" onClick={logout}>Sair</button></div></header>
   <main>
    <div className="page-heading"><div><div className="eyebrow">{view==='overview'?'PAINEL DE CONTROLE':view==='metrics'?'PRODUÇÃO & QUALIDADE':view==='settings'?'DO BRIEFING À ENTREGA':view==='admin'?'ADMINISTRAÇÃO DO CEO':'GESTÃO CRIATIVA'}</div><h1>{title}</h1><p>{subtitle}</p></div>{!['journey-report','alerts','new-clients','commercial','transition','payments','settings','trash','admin','security'].includes(view)&&(view==='team'?leader:leader||canClients)&&<button className="btn primary" onClick={()=>{view==='team'?setPersonModal('new'):setCreate(true);}}><Plus size={18}/>{view==='team'?'Novo colaborador':'Nova atividade'}</button>}</div>
    {error&&!w?<div className="load-error"><AlertCircle/><h3>{error}</h3><button className="btn" onClick={()=>void load(true)}>Tentar novamente</button></div>:!w?<div className="skeleton-wrap"><div className="skeleton tabs-skeleton"/><div className="stats-grid">{[0,1,2,3].map(n=><div className="skeleton metric-skeleton" key={n}/>)}</div><div className="skeleton board-skeleton"/></div>:<>
    {error&&<div className="sync-warning"><AlertCircle size={15}/>Não foi possível atualizar o painel. Os dados abaixo podem estar desatualizados.<button onClick={()=>void load(true)}>Tentar novamente</button></div>}
    {showBirthdayPopup&&paymentAlerts.length>0&&view!=='commercial'&&<div className="sync-warning" role="alert"><AlertCircle size={15}/><span><strong>Pagamentos pendentes ({paymentAlerts.length}):</strong> {paymentAlerts.map(p=>`${p.client} (${money(p.remainingCents)}${p.dueDate?', previsto para '+p.dueDate.slice(8,10)+'/'+p.dueDate.slice(5,7):''}${p.overdue?' · Atrasado':''})`).join(' · ')}</span><button type="button" onClick={()=>go('commercial')}>Abrir Comercial</button></div>}
    {view==='overview'&&<DesignerSpotlight data={data?.spotlight}/>}
    {['overview','week'].includes(view)&&<ProductionAttentionBanner data={w.productionAttention} onPerson={setPerson}/>}
    {showTabs&&<div className="people-tabs"><button className={person==='all'?'selected':''} onClick={()=>setPerson('all')}><Users size={17}/>Todo o time<span className="tab-count">{w.people.filter(p=>!isHolding(p)).length}</span></button>{w.people.map(p=><button key={p.id} className={person===p.id?'selected':''} onClick={()=>setPerson(p.id)}><Avatar person={p} small/>{p.name.split(' ')[0]}<span className="tab-count">{w.activities.filter(a=>a.ownerId===p.id&&!isClosed(a)).length}</span></button>)}<button className="add-person-tab" title="Adicionar colaborador" onClick={async()=>{if(leader||await unlock())setPersonModal('new');}}><Plus size={17}/></button></div>}
    {['overview','week'].includes(view)&&<WorkflowPulse activities={filtered} w={w} open={kind=>{if(kind==='intake'){go('intake');}else{setFlowTab(kind);go('deliveries');}}}/>}
    {view==='alerts'&&(leader?<LeadershipAlerts w={w} busy={busy} mutate={mutate} open={openTask} plan={(id,day)=>{go('week');setPerson(id);setWeek(weekStart(day));setWeekReference(day);setPlanFocus(day);}}/>:<LeadershipGate/>)}
    {['overview','week'].includes(view)&&<DayControls key={person} w={w} person={person} mutate={mutate} busy={busy} open={openTask}/>}
    {!leader&&['journey-report','metrics','analysis','settings','trash','transition','payments'].includes(view)&&<LeadershipGate/>}
    {view==='commercial'&&<CommercialPanel openRegistration={openSaleForm}/>}
    {view==='new-clients'&&<NewClients w={w} refresh={load}/>}
    {view==='payments'&&leader&&<PaymentAgenda/>}
    {view==='transition'&&leader&&<ClientTransition w={w} mutate={mutate} busy={busy} open={openTask}/>}
    {view==='intake'&&<Intake activities={filtered} w={w} open={openTask} mutate={mutate} busy={busy} week={week} setWeek={selectBoardWeek}/>}
    {view==='deliveries'&&<FlowCenter activities={filtered} w={w} selected={flowTab} setSelected={setFlowTab} open={openTask}/>}
    {['overview','week'].includes(view)&&selectedPerson&&isHolding(selectedPerson)&&<HoldingQueue w={w} person={selectedPerson} open={openTask}/>}
    {['week','overview','intake'].includes(view)&&<DayPlanning key={[week,person,leader,planFocus].join('|')} w={w} week={week} person={person} leader={leader} initialDay={planFocus} busy={busy} mutate={mutate}/>}
    {view==='overview'&&!isHolding(selectedPerson)&&<>
      <div className="section-toolbar"><div className="period-title"><span className="online-dot"/>Planejamento diário <span className="muted">/ semana selecionada</span></div><WeekPicker week={week} setWeek={selectBoardWeek}/></div>
      {leader&&<>{metricPicker}<SummaryCards rows={weeklyRows.filter(r=>person==='all'||r.person.id===person)} tasks={weekAll} all={filtered} quality={metricsFiltered} month={weekReference.slice(0,7)}/></>}
      <div className="board-header"><div><h2>Trabalhos da semana <span className="count-light">{weekTasks.length}</span></h2><p>Cada dia organizado. Etapa e status nas etiquetas.</p></div><div className="board-controls"><div className="search-input"><Search size={16}/><input aria-label="Buscar atividade" placeholder="Buscar atividade…" value={search} onChange={e=>setSearch(e.target.value)}/></div><select aria-label="Filtrar etapa" value={stage} onChange={e=>setStage(e.target.value)}><option value="all">Todas as etapas</option>{STAGES.map((s,i)=><option value={i} key={s}>{s}</option>)}</select><select aria-label="Filtrar página" value={pageFilter} onChange={e=>setPageFilter(e.target.value)}><option value="all">Todas as páginas</option><option>Clean</option><option>Minimum</option><option>Interno</option><option>A definir</option></select><div className="view-switch"><button className={boardMode==='board'?'on':''} title="Visualizar quadro" onClick={()=>setBoardMode('board')}><Columns3 size={17}/></button><button className={boardMode==='list'?'on':''} title="Visualizar lista" onClick={()=>setBoardMode('list')}><List size={17}/></button></div></div></div>
      <div className="board-legend"><span>PÁGINAS</span><PageBadge page="Clean"/><PageBadge page="Minimum"/><p>Clique em Reagendar para escolher o novo dia de trabalho.</p></div>
      {boardMode==='board'?<WeeklyBoard canCreate={leader||canClients} canMove={leader||canMove} person={person} openReport={openReport} activities={production} w={w} week={week} setWeek={selectBoardWeek} open={openTask} add={date=>{if(leader||canClients){setCreateDate(date);setCreate(true);}}} mutate={mutate} busy={busy}/>:<ActivityTable activities={weekTasks} w={w} open={openTask}/>}
      {leader&&<div className="insight-grid"><Workload rows={weeklyRows} from={reporting.from} to={reporting.to} onPerson={id=>{setPerson(id);setView('week');}}/><ApprovalPanel activities={metricsFiltered} month={month} go={()=>go('metrics')}/></div>}
    </>}
    {view==='week'&&!isHolding(selectedPerson)&&<><div className="section-toolbar"><div className="period-title"><CalendarDays size={17}/>Planejamento da semana</div><WeekPicker week={week} setWeek={selectBoardWeek}/></div>{leader&&<>{metricPicker}<SummaryCards rows={weeklyRows.filter(r=>person==='all'||r.person.id===person)} tasks={weekAll} all={filtered} quality={metricsFiltered} month={weekReference.slice(0,7)}/></>}<div className="board-legend"><span>PÁGINAS</span><PageBadge page="Clean"/><PageBadge page="Minimum"/><p>Clique em Reagendar para mudar o dia de trabalho. O prazo de entrega permanece o mesmo.</p></div><WeeklyBoard canCreate={leader||canClients} canMove={leader||canMove} person={person} openReport={openReport} activities={production} w={w} week={week} setWeek={selectBoardWeek} open={openTask} add={date=>{if(leader||canClients){setCreateDate(date);setCreate(true);}}} mutate={mutate} busy={busy}/>{leader&&<Workload rows={weeklyRows} from={reporting.from} to={reporting.to} onPerson={setPerson}/>}</>}
    {view==='projects'&&<><div className="section-toolbar"><strong>{w.projects.filter(p=>filtered.some(a=>a.projectId===p.id)).length} projetos no seu espaço</strong><div className="search-input"><Search size={16}/><input placeholder="Buscar cliente…" aria-label="Buscar cliente" value={search} onChange={e=>setSearch(e.target.value)}/></div></div><div className="projects-grid">{w.projects.filter(p=>filtered.some(a=>a.projectId===p.id)).sort((a,b)=>projectPriority(b.id,filtered)-projectPriority(a.id,filtered)).map(p=>{const tasks=w.activities.filter(a=>a.projectId===p.id),a=tasks.find(a=>a.id===p.finished?.activityId)||tasks.find(a=>!isClosed(a))||tasks[tasks.length-1],done=tasks.filter(a=>a.status==='approved').length,driveLink=a.completionLink??a.deliveries?.at(-1)?.deliveryLink??tasks.map(t=>t.completionLink??t.deliveries?.at(-1)?.deliveryLink).find(Boolean)??p.approvedLogo?.url??p.driveFolderUrl;return <CollapsibleWorkCard key={p.id} a={a} p={p}><article className={"project-card project-page-"+pageTone(p.agency)}><PackageBadge name={p.packageName} hasDeposit={p.hasDeposit}/><div className="project-top"><span className="project-symbol" style={{background:p.color}}>{initials(p.name)}</span><PageBadge page={p.agency}/></div><h3>{p.name}</h3><ProjectNameEditor key={p.id} project={p} mutate={mutate} busy={busy}/>{p.clientType&&<span className="business-status">{p.clientType==='legacy'?'Cliente antigo':'Cliente novo'}</span>}<span className="muted">Percurso do cliente</span><div className="project-progress-label"><span>{isProjectFinalized(w,p.id)?'Entregas finalizadas':`${done} de ${p.stages.length} etapas aprovadas`}</span><b>{isProjectFinalized(w,p.id)?100:Math.round(done/p.stages.length*100)}%</b></div><div className="progress-track"><span style={{width:`${isProjectFinalized(w,p.id)?100:done/p.stages.length*100}%`}}/></div><div className="mini-pipeline">{p.stages.map((s,i)=><div key={s} title={STAGES[s]} className={tasks.some(a=>a.stage===s&&a.status==='approved')?'done':a.stage===s?'current':''}>{tasks.some(a=>a.stage===s&&a.status==='approved')?<Check size={12}/>:i+1}</div>)}</div><div className="project-current"><div><small>ETAPA ATUAL</small><strong>{isProjectFinalized(w,p.id)?'Projeto finalizado':isClosed(a)?'Histórico preservado':activityLabel(a)}</strong></div><div className="activity-status-tags"><Badge status={a.status}/><UrgentBadge a={a}/></div></div><div className="project-file-actions"><button onClick={()=>openTask(a.id,'briefing')}><FileText size={15}/>Briefing</button><button onClick={()=>openTask(a.id,'files')}><Paperclip size={15}/>Arquivos</button></div>{driveLink&&<a className="btn full" style={{marginBottom:8}} href={safeHref(driveLink,'#')} target="_blank" rel="noopener noreferrer"><ExternalLink size={15}/>Abrir entrega no Drive</a>}<button className="card-move" title="Mover projeto" onClick={()=>openTask(a.id,'move')}>Mover <ArrowRight size={13}/></button><button className="btn full" onClick={()=>openTask(a.id)}>Acompanhar projeto <ArrowUpRight size={16}/></button></article></CollapsibleWorkCard>;})}</div>{!w.projects.some(p=>filtered.some(a=>a.projectId===p.id))&&<Empty text="Nenhum projeto encontrado." sub="Experimente buscar outro nome ou selecionar todo o time."/>}</>}
    {view==='journey-report'&&leader&&<JourneyReport w={allData!} owner={reportOwner} day={reportDay} setOwner={setReportOwner} setDay={setReportDay}/>}
    {view==='analysis'&&leader&&<TimeAnalysis w={w} person={person} mutate={mutate} busy={busy} open={openTask}/>}
    {view==='metrics'&&leader&&<Metrics openReport={openReport} activities={metricsFiltered} w={w} month={month} setMonth={setMonth} person={person} setStage={setStage} stage={stage} open={openTask} notify={text=>setToast({text})}/>}
    {view==='team'&&(()=>{
      const ownId=defaultPersonForUser(data);
      const visiblePeople=leader?w.people:w.people.filter(p=>!isHolding(p)&&(ownId==='all'||p.id===ownId));
      const groups=executionAverages(w,month,'all','all');
      return <><div className="section-toolbar"><span className="muted">{leader?'Acompanhe a evolução, jornada diária, capacidade e controles de cada colaborador.':'Acompanhe sua evolução mensal, metas, jornada e controles.'}</span>{metricPicker}</div><div className="team-grid">{visiblePeople.map(p=>{
        if(isHolding(p))return <article className={'team-card holding-team-card'} key={p.id}><Avatar person={p}/><h3>{p.name}</h3><p>Setor de espera · sem produção ou metas</p><strong>{w.projects.filter(project=>w.activities.some(a=>a.ownerId===p.id&&a.projectId===project.id)).length} projetos</strong><button className="btn full" onClick={()=>{setPerson(p.id);go('week');}}>Abrir setor <ArrowUpRight size={16}/></button></article>;
        const list=w.activities.filter(a=>a.ownerId===p.id),active=list.filter(a=>!isClosed(a)),weekly=weeklyRows.find(r=>r.person.id===p.id),plan=weekly?.planned??0,capacity=weekly?.capacity??0,fp=firstPass(metricActivities(w.activities,p.id),month);
        const monthly=monthProduction(w,p.id,month,'all'),level=isLeader(p)?null:monthly.level??monthly.partialLevel;
        const exec=executionTotals(groups.filter(g=>g.ownerId===p.id));
        const daySum=w.dailySummaries?.[p.id],openDay=activeDay(w,p.id);
        const running=w.activities.find(a=>a.ownerId===p.id&&a.timer&&!a.deleted);
        const paused=openDay?.segments.at(-1)?.kind==='break'&&!openDay.segments.at(-1)?.endedAt;
        const workedMin=daySum?Math.round(dailyWorkedSeconds(daySum)/60):0;
        const dayState=isLeader(p)?'Liderança':openDay?(paused?'Em pausa':running?'Em execução':'Jornada aberta'):daySum?.closed?'Jornada encerrada':'Não iniciada';
        return <article className="team-card" key={p.id}><div className="team-card-head"><Avatar person={p}/>{leader&&<button className="icon-btn" title={'Editar '+p.name} onClick={()=>setPersonModal(p)}><Pencil size={16}/></button>}</div><h3>{p.name}</h3><p>{p.role} · <strong>{isLeader(p)?'Líder':level?.label??'Sem graduação'}</strong></p><div className="team-numbers"><div><b>{active.length}</b><span>atividades abertas</span></div><div><b>{fp.rate===null?'—':fp.rate+'%'}</b><span>aprovação de primeira</span></div><div><b>{hours(monthly.produced)}</b><span>produzido no mês</span></div><div><b>{exec.efficiency===null?'—':Math.round(exec.efficiency)+'%'}</b><span>eficiência</span></div></div><div className="workload-caption"><span>Hoje: {dayState}{!isLeader(p)&&daySum?` · ${hours(workedMin)} trab. · ${hours(daySum.producedMinutes)}/${daySum.targetMinutes?hours(daySum.targetMinutes):'sem meta'}`:''}</span></div><div className="workload-caption"><span>Planejado / capacidade na semana</span><strong>{hours(plan)} / {hours(capacity)}</strong></div><div className="progress-track"><span style={{width:Math.min(100,capacity?plan/capacity*100:0)+'%',background:p.color}}/></div><div className="project-file-actions"><button className="btn" onClick={()=>{setPerson(p.id);go('week');}}>Ver semana <ArrowUpRight size={15}/></button>{leader&&!isLeader(p)&&<button className="btn" onClick={()=>openReport(p.id,dateKey())}>Jornada</button>}{leader&&<button className="btn" onClick={()=>{setPerson(p.id);go('metrics');}}>Métricas</button>}</div>{leader&&<RemovePerson p={p} w={w} mutate={mutate} busy={busy}/>}</article>;
      })}</div></>;
    })()}
    {view==='admin'&&currentUser?.role==='ceo'&&<UserPermissionsPanel currentUser={currentUser}/>}
    {view==='security'&&<><ChangePasswordPanel currentUser={currentUser}/><BackupPanel/></>}
    {view==='trash'&&leader&&allData&&<TrashView w={allData} mutate={mutate} busy={busy}/>}
    {view==='settings'&&leader&&<Settings w={w} mutate={mutate} busy={busy}/>}
    <footer className="page-footer"><span><span className="footer-mark">✳︎</span> RitClean <span className="muted">Um bom processo deixa a criatividade fluir.</span></span><span>Feito para o seu time</span></footer>
    </>}
   </main>
  </div>
  {w&&moveTask&&w.activities.find(a=>a.id===moveTask)&&<Modal title="Mover projeto" onClose={()=>setMoveTask(null)}><MoveForm a={w.activities.find(a=>a.id===moveTask)!} w={w} mutate={mutate} busy={busy} configure={()=>go('security')} open={openTask} done={()=>setMoveTask(null)}/></Modal>}
  {motivation&&<Modal title="Seu próximo passo começa agora." onClose={()=>setMotivation('')}><div className="modal-form"><p>{motivation}</p><button className="btn primary" onClick={()=>setMotivation('')}>Vamos começar</button></div></Modal>}
  {w&&task&&w.activities.find(a=>a.id===task)&&<TaskDetail fileRequest={fileRequest} configureSecurity={()=>{setTask(null);go('security');}} initialTab={taskTab} a={w.activities.find(a=>a.id===task)!} w={w} mutate={mutate} busy={busy} close={()=>setTask(null)} open={openTask}/>}
  {w&&create&&<CreateModal queuedByDefault={view==='intake'} w={w} selectedPerson={person} week={createDate||week} close={()=>{setCreate(false);setCreateDate('');}} mutate={mutate} busy={busy}/>}
  {w&&personModal&&<PersonModal person={personModal} close={()=>setPersonModal(null)} mutate={mutate} busy={busy}/>}
  {birthdayModal&&birthdayAlerts.length>0&&<Modal title="Aniversários de clientes" subtitle="Lembrete para o time comercial e suporte (hoje e próximos 7 dias)." onClose={dismissBirthdayModal}><div style={{display:'grid',gap:10}}>{birthdayAlerts.map(b=><div key={b.saleId} style={{display:'flex',flexWrap:'wrap',gap:10,alignItems:'center',justifyContent:'space-between',padding:'10px 12px',borderRadius:8,background:b.daysUntil===0?'#fff4e9':'#f5f6f9',border:'1px solid var(--border)'}}><div><strong>{b.client}</strong> <small>({b.agency})</small><div style={{fontSize:12,color:'var(--muted)'}}>Tel.: {b.phone} · Vendedor: {SALES_TEAM.find(p=>p.id===b.sellerId)?.name??b.sellerId}</div></div><span className={'badge '+(b.daysUntil===0?'doing':'todo')}>{b.daysUntil===0?'Hoje! '+b.nextBirthday.slice(8,10)+'/'+b.nextBirthday.slice(5,7):b.daysUntil===1?'Amanhã · '+b.nextBirthday.slice(8,10)+'/'+b.nextBirthday.slice(5,7):`Em ${b.daysUntil} dias · ${b.nextBirthday.slice(8,10)}/${b.nextBirthday.slice(5,7)}`}</span></div>)}<div className="form-footer"><button type="button" className="btn" onClick={()=>{dismissBirthdayModal();go('commercial');}}>Abrir Comercial</button><button type="button" className="btn primary" onClick={dismissBirthdayModal}>Entendi</button></div></div></Modal>}
  {help&&<Modal title="Seu time, no mesmo ritmo." subtitle="Um roteiro simples para explorar o espaço." onClose={()=>setHelp(false)}><div className="help-content">{[['1','Monte seu time','Na aba Equipe, ajuste os nomes, funções e horas disponíveis por semana.'],['2','Distribua as atividades','Crie o projeto e escolha página, etapa, responsável e datas. Distribua os cartões de segunda a sexta; as etiquetas mostram o status. Mudar o dia de trabalho preserva o prazo e o histórico.'],['3','Acompanhe a entrega','O colaborador usa Concluir trabalho. O material sai da produção e entra em Material pronto. Supervisores ou colaboradores autorizados usam Mover para registrar o envio ou escolher outro destino.'],['4','Aprove ou peça ajustes','No card, clique em Mover para escolher qualquer etapa ou setor, pular etapas e registrar o resultado do cliente. Apenas mover não conta como avaliação. Projeto finalizado encerra as entregas contratadas.'],['5','Aprenda com os números','As métricas separam aprovação na primeira entrega, rodadas de alteração e tempo de execução. A espera pelo cliente não entra no cronômetro.']].map(([n,t,d])=><div className="help-step" key={n}><span>{n}</span><div><h3>{t}</h3><p>{d}</p></div></div>)}<div className="info-box"><Sparkles size={19}/><span>O acesso usa contas individuais (CEO, Supervisor e Colaborador). Supervisores possuem permissão total de edição e remoção operacionais; somente o CEO acessa o Painel Admin para elevar cargos e conceder privilégios.</span></div></div></Modal>}
  {accessDialog&&<LeadershipDialog done={finishAccess}/>}
  {w&&pendingOperation&&<OperationConfirm command={pendingOperation.command} w={w} currentUserName={currentUser?.name} done={pendingOperation.done}/>}
  {toast&&<div role="status" className={'toast'+(toast.error?' error':'')}><span>{toast.error?<AlertCircle size={19}/>:<CheckCircle2 size={19}/>}</span>{toast.text}<button onClick={()=>setToast(null)} aria-label="Fechar aviso"><X size={15}/></button></div>}
 </div></LeadershipContext.Provider></PinCenter>;
}

function WeekPicker({week,setWeek}:{week:string;setWeek:(v:string)=>void}){return <div className="week-picker"><button title="Semana anterior" onClick={()=>setWeek(shiftDate(week,-7))}><ChevronLeft size={16}/></button><CalendarDays size={15}/><strong>{shortDate(week)} — {shortDate(shiftDate(week,4))}</strong><button title="Próxima semana" onClick={()=>setWeek(shiftDate(week,7))}><ChevronRight size={16}/></button><button className="today-btn" onClick={()=>setWeek(weekStart(dateKey(),true))}>Hoje</button></div>;}
function SummaryCards({tasks,all,month,quality,rows}:{tasks:Activity[];all:Activity[];month:string;quality:Activity[];rows:ProductionWeekRow[]}){
 const fp=firstPass(quality,month),review=all.filter(a=>a.status==='review').length;
 const sums=rows.reduce((s,r)=>({planned:s.planned+r.planned,actual:s.actual+r.actual,produced:s.produced+r.produced,unknown:s.unknown+r.unknown}),{planned:0,actual:0,produced:0,unknown:0});
 return <div className="stats-grid"><div className="stat-card"><div className="stat-label">Atividades da semana <span className="stat-icon lavender"><FolderKanban size={17}/></span></div><div className="stat-value">{String(tasks.length).padStart(2,'0')}<span className="stat-chip">{tasks.filter(inProduction).length} em produção</span></div><div className="stat-foot"><span className="tiny-dot purple"/>{tasks.filter(a=>a.status==='ready'||a.status==='review'||a.status==='approved').length} entregas fora da produção</div></div><div className="stat-card"><div className="stat-label">Aguardando aprovação <span className="stat-icon peach"><Send size={16}/></span></div><div className="stat-value">{String(review).padStart(2,'0')}<span className="mini-spark"><i/><i/><i/><i/></span></div><div className="stat-foot">Retorno pendente do cliente <ArrowUpRight size={13}/></div></div><div className="stat-card"><div className="stat-label">Aprovação de primeira <span className="stat-icon green"><CheckCheck size={18}/></span></div><div className="stat-value">{fp.rate===null?'—':fp.rate}<span className="percent">{fp.rate===null?'':'%'}</span><span className="stat-chip green">No mês</span></div><div className="stat-foot">{fp.approved} de {fp.total} primeiras avaliações</div></div><div className="stat-card"><div className="stat-label">Produção válida na semana <span className="stat-icon gray"><Clock3 size={17}/></span></div><div className="stat-value time-value">{hours(sums.produced)}{sums.unknown?' · parcial':''}</div><div className="stat-foot">{hours(sums.planned)} planejadas na agenda</div><div className="stat-foot">{hours(sums.actual)} de execução registrada</div></div></div>;}

function TaskCard({a,w,open,compact=false}:{a:Activity;w:Workspace;open:()=>void;compact?:boolean}){const {leader}=useLeadership();const p=w.projects.find(p=>p.id===a.projectId),person=w.people.find(p=>p.id===a.ownerId);if(!p||!person)return null;const count=revisions(a),late=a.due<dateKey()&&!isClosed(a),time=minutes(a);return <CollapsibleWorkCard a={a} p={p}><button type="button" className={'task-card page-card-'+pageTone(p.agency)+(compact?' compact':'')+(a.timer?' running':'')} onClick={open}><PackageBadge name={p.packageName} hasDeposit={p.hasDeposit}/><div className="task-top"><span className={'stage-label stage-'+a.stage}>{activityLabel(a)}</span><MoreHorizontal size={16}/></div><h3>{p.name}</h3><div className="task-meta"><PageBadge page={p.agency}/>{!a.urgent&&<><i/>{a.priority==='high'?<span className="priority"><Flag size={11}/>Alta prioridade</span>:<span>Prioridade normal</span>}</>}</div><div className="task-status"><Badge status={a.status}/><UrgentBadge a={a}/></div>{count>0&&<div className="revision-tag"><RotateCcw size={11}/>Alteração {count}</div>}{a.status==='approved'&&<div className="approved-label"><Check size={13}/>Etapa aprovada</div>}<div className="task-time"><span>{a.timer?<span className="live-dot"/>:<Clock3 size={13}/>} {leader?<>{hours(time)} <span className="muted">/ {hours(a.estimate)}</span></>:<>Produção: {hours(a.estimate)}</>}</span>{leader&&<span>{Math.round(time/a.estimate*100)}%</span>}</div>{leader&&<div className="task-progress"><span style={{width:Math.min(100,time/a.estimate*100)+'%',background:a.status==='changes'?'#e49566':a.status==='approved'?'#6e9c80':undefined}}/></div>}<div className="task-bottom"><div className="task-owner"><Avatar person={person} small/><span>{person.name.split(' ')[0]}</span></div><span className={'due-date'+(late?' late':'')}><Calendar size={12}/>{displayDate(a.due)}{late?' · atrasada':''}</span></div></button></CollapsibleWorkCard>;}
function ActivityTable({activities,w,open}:{activities:Activity[];w:Workspace;open:(id:string,tab?:string)=>void}){const {leader}=useLeadership();return <div className="table-wrap"><table><thead><tr><th>Cliente / atividade</th><th>Responsável</th><th>Status</th><th>Tempo</th><th>Prazo</th><th/></tr></thead><tbody>{activities.map(a=>{const p=w.projects.find(pr=>pr.id===a.projectId),owner=w.people.find(pe=>pe.id===a.ownerId);if(!p||!owner)return null;return <tr key={a.id} onClick={()=>open(a.id)}><td><strong>{p.name}</strong><span className="table-sub">{activityLabel(a)}</span><PackageBadge name={p.packageName} compact/><PageBadge page={p.agency||'A definir'}/></td><td><span className="inline-person"><Avatar person={owner} small/>{owner.name.split(' ')[0]}</span></td><td><div className="activity-status-tags"><Badge status={a.status}/><UrgentBadge a={a}/></div></td><td>{leader?<>{hours(minutes(a))} / </>:null}{hours(a.estimate)}{!leader?' previstas':''}</td><td>{displayDate(a.due)}</td><td><button type="button" className="card-move" title="Mover projeto" onClick={e=>{e.stopPropagation();open(a.id,'move');}}>Mover</button><button type="button" className="icon-btn" onClick={e=>{e.stopPropagation();open(a.id);}} aria-label={'Abrir '+p.name}><ArrowUpRight size={16}/></button></td></tr>;})}</tbody></table>{!activities.length&&<Empty/>}</div>;}
function WeeklyBoard({canCreate=false,canMove=false,activities,w,week,setWeek,open,add,mutate,busy,person,openReport}:{canCreate?:boolean;canMove?:boolean;person:string;openReport:(id:string,day:string)=>void;activities:Activity[];w:Workspace;week:string;setWeek:(week:string)=>void;open:(id:string,tab?:string)=>void;add:(date:string)=>void;mutate:Mutate;busy:boolean}) {
 const [rescheduling,setRescheduling]=useState<string|null>(null);
 const [dragState,setDragState]=useState<{id:string;date:string;fromIndex:number;overIndex:number}|null>(null);
 const dragStartRef=useRef<{id:string;date:string;startY:number;dayList:Activity[];index:number}|null>(null);
 const dragStateRef=useRef<{id:string;date:string;fromIndex:number;overIndex:number}|null>(null);
 const suppressClickRef=useRef(false);
 const rescheduleActivity=activities.find(a=>a.id===rescheduling);
 const showWeekend=person==='magno'||activities.some(a=>!isClosed(a)&&(a.scheduled===shiftDate(week,5)||a.scheduled===shiftDate(week,6)));
 const weekdayNames=['Segunda','Terça','Quarta','Quinta','Sexta'];
 const columns=[...weekdayNames.map((label,n)=>({key:shiftDate(week,n),label,dates:[shiftDate(week,n)],weekend:false})),...(showWeekend?[{key:'weekend:'+week,label:'Final de semana',dates:[shiftDate(week,5),shiftDate(week,6)],weekend:true}]:[])];
 const end=shiftDate(week,showWeekend?6:4),outside=activities.filter(a=>!isClosed(a)&&(a.scheduled<week||a.scheduled>end)).sort((a,b)=>compareActivityPriority(a,b)||a.scheduled.localeCompare(b.scheduled));
 const moveInDay=useCallback((dayList:Activity[],id:string,targetIndex:number)=>{
  const ids=dayList.map(x=>x.id),from=ids.indexOf(id);
  if(from<0||targetIndex<0||targetIndex>=ids.length||from===targetIndex)return;
  ids.splice(from,1);ids.splice(targetIndex,0,id);
  void mutate({type:'reorderDay',ids},'Ordem de prioridade atualizada.');
 },[mutate]);
 useEffect(()=>{
  const onMove=(ev:PointerEvent)=>{
   const start=dragStartRef.current;if(!start)return;
   if(!dragStateRef.current&&Math.abs(ev.clientY-start.startY)<=8)return;
   suppressClickRef.current=true;
   const nodes=Array.from(document.querySelectorAll<HTMLElement>(`.scheduled-task[data-day="${start.date}"]`));
   let overIndex=start.index;
   for(let i=0;i<nodes.length;i++){
    const r=nodes[i].getBoundingClientRect();
    if(ev.clientY<=r.top+r.height/2){overIndex=i;break;}
    overIndex=i;
   }
   const next={id:start.id,date:start.date,fromIndex:start.index,overIndex};
   dragStateRef.current=next;
   setDragState(prev=>prev&&prev.overIndex===overIndex&&prev.id===start.id?prev:next);
  };
  const onUp=()=>{
   const start=dragStartRef.current,active=dragStateRef.current;
   if(start&&active&&active.overIndex!==active.fromIndex){
    moveInDay(start.dayList,active.id,active.overIndex);
   }
   dragStartRef.current=null;dragStateRef.current=null;setDragState(null);
   if(suppressClickRef.current)setTimeout(()=>{suppressClickRef.current=false;},80);
  };
  window.addEventListener('pointermove',onMove);
  window.addEventListener('pointerup',onUp);
  window.addEventListener('pointercancel',onUp);
  return()=>{window.removeEventListener('pointermove',onMove);window.removeEventListener('pointerup',onUp);window.removeEventListener('pointercancel',onUp);};
 },[moveInDay]);
 const card=(a:Activity,index?:number,dayList?:Activity[],colKey?:string)=>{const proj=w.projects.find(p=>p.id===a.projectId);if(!proj)return null;const driveLink=a.completionLink??a.deliveries?.at(-1)?.deliveryLink??proj.driveFolderUrl;const canReorder=canMove&&!!dayList&&dayList.length>1&&index!==undefined&&!!colKey;const isDragging=dragState?.id===a.id;const isDropTarget=!!dragState&&dragState.date===colKey&&dragState.overIndex===index&&dragState.id!==a.id;return <article key={a.id} data-day={canReorder?colKey:undefined} onPointerDown={e=>{if(!canReorder||busy||e.button!==0)return;if((e.target as HTMLElement).closest('a,input,select,textarea,.card-move,.reschedule-launcher,.collapse-toggle'))return;dragStartRef.current={id:a.id,date:colKey!,startY:e.clientY,dayList:dayList!,index:index!};}} onClickCapture={e=>{if(suppressClickRef.current){e.preventDefault();e.stopPropagation();}}} style={{...(canReorder?{cursor:isDragging?'grabbing':'grab',userSelect:dragState?'none':undefined}:{}),...(isDragging?{opacity:0.65,outline:'2px dashed var(--orange)'}:{}),...(isDropTarget?{boxShadow:dragState.overIndex<dragState.fromIndex?'0 -3px 0 0 var(--orange)':'0 3px 0 0 var(--orange)'}:{})}} className={'scheduled-task project-page-'+pageTone(proj.agency)}><TaskCard a={a} w={w} open={()=>open(a.id)} compact/>{canReorder&&<div className="reschedule-control" style={{justifyContent:'space-between',gap:6}}><span style={{fontSize:11}}>Prioridade no dia</span><div style={{display:'flex',gap:4}}><button type="button" className="card-move" style={{padding:'4px 7px'}} disabled={busy||index===0} title="Subir prioridade" aria-label={'Subir prioridade de '+proj.name} onClick={()=>moveInDay(dayList!,a.id,index!-1)}><ArrowUp size={13}/></button><button type="button" className="card-move" style={{padding:'4px 7px'}} disabled={busy||index===dayList!.length-1} title="Descer prioridade" aria-label={'Descer prioridade de '+proj.name} onClick={()=>moveInDay(dayList!,a.id,index!+1)}><ArrowDown size={13}/></button></div></div>}{driveLink&&<a className="card-move" href={safeHref(driveLink,'#')} target="_blank" rel="noopener noreferrer"><ExternalLink size={13}/> Drive</a>}{canMove&&<button type="button" className="card-move" title="Mover projeto" onClick={()=>open(a.id,'move')}>Mover <ArrowRight size={13}/></button>}{canMove&&!isClosed(a)&&<div className="reschedule-control reschedule-launcher"><span><CalendarDays size={13}/>Dia de trabalho</span><div><strong>{displayDate(a.scheduled)}</strong><button type="button" disabled={busy} aria-label={'Reagendar atividade de '+proj.name} onClick={()=>setRescheduling(a.id)}>Reagendar<CalendarDays size={12}/></button></div></div>}</article>;};
 return <><div className={'calendar-grid weekly-board'+(showWeekend?' has-weekend':'')}>{columns.map(col=>{const list=activities.filter(a=>col.dates.includes(a.scheduled)).sort((a,b)=>compareDayCards(a,b)||Number(a.status==='approved')-Number(b.status==='approved')||a.due.localeCompare(b.due));const isToday=col.dates.includes(dateKey());const dateLabel=col.weekend?`${displayDate(col.dates[0])} · ${displayDate(col.dates[1])}`:displayDate(col.dates[0]);return <section key={col.key} aria-label={col.label+' '+dateLabel} className={'day-column'+(isToday?' today':'')}><div className="day-heading"><div className="day-title"><span>{col.label}</span><b>{list.length}</b>{canCreate&&<button aria-label={'Adicionar atividade em '+col.label.toLowerCase()} onClick={()=>add(col.dates[0])}><Plus size={17}/></button>}</div><strong>{dateLabel} {isToday&&<small>HOJE</small>}</strong><em>{hours(list.reduce((sum,a)=>sum+a.estimate,0))} previstas · {list.length} em produção</em></div>{col.weekend?<div className="journey-approval"><small>Sem meta mínima · 8h não obrigatórias</small></div>:<WeekdayApproval w={w} person={person} day={col.dates[0]} busy={busy} mutate={mutate} openReport={openReport}/>}<div className="day-cards">{list.map((a,idx)=>card(a,idx,list,col.key))}{!list.length&&(canCreate?<button className="day-empty add-day" onClick={()=>add(col.dates[0])}><Plus size={20}/><span>Planejar atividade</span></button>:<div className="day-empty"><span>Nenhuma atividade</span></div>)}</div></section>;})}</div>{outside.length>0&&<details className="outside-week"><summary><CalendarDays size={16}/>Pendentes fora dos dias exibidos <b>{outside.length}</b><span>Abra para reagendar</span></summary><p>Trabalhos de outras semanas ou do fim de semana. Escolha o dia de trabalho para incluí-los no quadro.</p><div className="outside-week-grid">{outside.map(a=>card(a))}</div></details>}{rescheduleActivity&&<RescheduleModal key={rescheduleActivity.id} a={rescheduleActivity} w={w} busy={busy} mutate={mutate} close={()=>setRescheduling(null)} moved={date=>{setRescheduling(null);setWeek(weekStart(date));}}/>}</>;
}
function RescheduleModal({a,w,busy,mutate,close,moved}:{a:Activity;w:Workspace;busy:boolean;mutate:Mutate;close:()=>void;moved:(date:string)=>void}){
 const [date,setDate]=useState(a.scheduled),[error,setError]=useState('');
 const p=w.projects.find(p=>p.id===a.projectId),owner=w.people.find(p=>p.id===a.ownerId);
 if(!p||!owner)return null;
 const fullDate=(key:string)=>new Date(key+'T12:00:00Z').toLocaleDateString('pt-BR',{timeZone:'UTC',weekday:'long',day:'2-digit',month:'2-digit',year:'numeric'});
 return <Modal title="Reagendar atividade" subtitle={p.name+' · '+activityLabel(a)} onClose={close}><form className="modal-form reschedule-modal" onSubmit={async e=>{
  e.preventDefault();setError('');
  if(date===a.scheduled){setError('Escolha uma data diferente do dia de trabalho atual.');return;}
  if(owner.id!=='magno'&&[0,6].includes(new Date(date+'T12:00:00Z').getUTCDay())){setError('Escolha um dia de segunda a sexta para aparecer no quadro semanal.');return;}
  if(await mutate({type:'reschedule',id:a.id,scheduled:date},'Atividade reagendada para '+fullDate(date)+'. Prazo de entrega mantido.'))moved(date);
 }}><div className="reschedule-summary"><div><small>RESPONSÁVEL</small><strong>{owner.name}</strong></div><div><small>DIA ATUAL</small><strong>{fullDate(a.scheduled)}</strong></div><div><small>PRAZO DE ENTREGA</small><strong>{displayDate(a.due)}</strong></div></div><label>Nova data de trabalho<input name="scheduled" type="date" value={date} required disabled={busy} onChange={e=>{setDate(e.target.value);setError('');}}/></label><p className="field-help">A atividade aparecerá no novo dia da agenda de {owner.name}. O prazo de entrega permanece em {displayDate(a.due)}.</p>{date&&date>a.due&&<p className="reschedule-note">O novo dia está depois do prazo de entrega. Se precisar ajustar o prazo também, abra o planejamento dentro do card.</p>}{error&&<p className="reschedule-error" role="alert">{error}</p>}<div className="form-footer"><button type="button" className="btn" disabled={busy} onClick={close}>Cancelar</button><button className="btn primary" disabled={busy||!date}><CalendarDays size={16}/>{busy?'Reagendando…':'Confirmar reagendamento'}</button></div></form></Modal>;
}
function Workload({rows,from,to,onPerson}:{rows:ProductionWeekRow[];from:string;to:string;onPerson:(id:string)=>void}){
 return <section className="panel workload-panel"><div className="panel-heading"><div><h2>O ritmo do time</h2><p>{displayDate(from)} a {displayDate(to)} · Carga pelo dia agendado e produção pela data da entrega.</p></div><Users size={19}/></div>
 <div className="table-wrap"><table><thead><tr><th>Designer</th><th>Planejado</th><th>Entregue e válido</th><th>Em aberto</th><th>Capacidade</th></tr></thead><tbody>{rows.map(r=><tr key={r.person.id}><td><button className="text-btn" onClick={()=>onPerson(r.person.id)}>{r.person.name}</button></td><td>{hours(r.planned)}</td><td>{hours(r.produced)}{r.unknown?' · parcial':''}</td><td>{hours(r.pending)}</td><td>{hours(r.capacity)}</td></tr>)}</tbody></table></div>
 {rows.some(r=>r.longTasks.length>0)&&<details><summary>Atividades em aberto com estimativa acima da meta diária</summary>{rows.flatMap(r=>r.longTasks.map(a=><p key={a.id}><strong>{r.person.name}</strong> · {a.label} · {hours(a.minutes)} agendadas em {displayDate(a.day)}</p>))}</details>}</section>;
}
function CreateModal(props:{queuedByDefault?:boolean;w:Workspace;selectedPerson:string;week:string;close:()=>void;mutate:Mutate;busy:boolean}){return <Modal title="Uma nova ideia começa aqui." subtitle="Escolha o serviço, confira a produção e distribua a atividade." onClose={props.close}><CreateActivityForm {...props}/></Modal>;}
function PersonModal({person,close,mutate,busy}:{person:Person|'new';close:()=>void;mutate:Mutate;busy:boolean}){const p=person==='new'?null:person;return <Modal title={p?'Editar colaborador':'Mais uma pessoa no time.'} subtitle="Organize nomes, funções e disponibilidade." onClose={close}><form className="modal-form" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);if(await mutate({type:p?'editPerson':'addPerson',...(p?{id:p.id}:{}),...Object.fromEntries(f)},p?'Colaborador atualizado.':'Colaborador adicionado ao time.'))close();}}><label>Nome<input name="name" required maxLength={70} defaultValue={p?.name} placeholder="Nome do colaborador"/></label><label>Função<input name="role" list="ritclean-role-suggestions" required maxLength={90} defaultValue={p?.role} placeholder="Ex.: Designer de identidade visual"/><datalist id="ritclean-role-suggestions"><option value="Designer"/><option value="Designer de identidade visual"/><option value="Social Media"/><option value="Web Designer"/><option value="Videomaker"/><option value="Redator(a)"/><option value="Suporte / Produção"/></datalist></label><label>Capacidade semanal (horas)<input name="capacity" type="number" min={p&&isLeader(p)?1:minimumWeeklyCapacity(p?.id)} max="80" step=".5" required defaultValue={p?.capacity||40}/></label><p className="muted form-note">O cadastro cria a aba de trabalho do colaborador e libera a seleção em Clientes novos e Tarefas.</p><div className="form-footer"><button type="button" className="btn" onClick={close}>Cancelar</button><button className="btn primary" disabled={busy}>{busy?'Salvando…':p?'Salvar alterações':'Adicionar colaborador'}</button></div></form></Modal>;}
function Settings(props:{w:Workspace;mutate:Mutate;busy:boolean}){return <CatalogSettingsPanel {...props}/>;}

export default function Dashboard(props:{initialData?:DashboardData|null;openSaleRegistration?:boolean}){return <DashboardContent {...props}/>;}
