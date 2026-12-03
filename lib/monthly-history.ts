import {dateKey,shiftDate,isLeader,metricLogs,isHolding,metricActivities,firstPass,type Workspace} from './model';
import {monthProduction,dailyProduction,executionAverages,executionTotals,completedMaterials,monthlySpotlight,productionTarget} from './performance';

export const MONTHLY_RULE_VERSION=3;
export const MONTHLY_RULE='Líderes não recebem graduação nem disputam o destaque. Medição real dos colaboradores a partir de 13/11/2026. Maior graduação da média diária mensal de produção; na mesma graduação, maior proporção à referência individual. Empates compartilham o destaque. A avaliação começa no primeiro trabalho ou entrega registrada de cada pessoa. Entram dias úteis com execução, entrega ou demanda já decorrida. Pesos ausentes geram ressalva. Eficiência compara a soma dos tempos ideais com a soma dos tempos realizados.';
export function validMonth(month:string){return /^\d{4}-(0[1-9]|1[0-2])$/.test(month);}
export function nextMonth(month:string){if(!validMonth(month))throw new Error('Mês inválido.');return shiftDate(month+'-28',4).slice(0,7);}
export function lastDay(month:string){return shiftDate(nextMonth(month)+'-01',-1);}
export function isClosedMonth(month:string,now=new Date()){return validMonth(month)&&month<dateKey(now).slice(0,7);}
export function createMonthlySnapshot(w:Workspace,version:number,month:string,now=new Date()){
 if(!isClosedMonth(month,now))throw new Error('O mês só pode ser fechado depois das 23h59 do último dia, no horário de Brasília.');
 const end=lastDay(month),after=nextMonth(month)+'-01',records=completedMaterials(w.activities).filter(r=>r.day.startsWith(month));
 const people=[...w.people,...(w.archivedPeople??[]).filter(p=>records.some(r=>r.ownerId===p.id)||w.activities.some(a=>a.logs.some(l=>(l.ownerId??a.ownerId)===p.id&&dateKey(new Date(l.at)).startsWith(month))))].filter((p,i,list)=>!isHolding(p)&&list.findIndex(x=>x.id===p.id)===i);
 const evaluated={...w,people},groups=executionAverages(evaluated,month).filter(g=>people.some(p=>p.id===g.ownerId));
 const designers=people.map(p=>{
  const production=monthProduction(evaluated,p.id,month,'all',after),services=groups.filter(g=>g.ownerId===p.id);
  const days=[];for(let day=month+'-01';day<=end;day=shiftDate(day,1)){
   const d=dailyProduction(evaluated,p.id,day,'all',after);
   if(d.hasWork)days.push({day,state:d.state,produced:d.produced,completed:d.completed,unknown:d.unknown,planned:d.planned,target:d.target,level:{key:d.level.key,label:d.level.label}});
  }
  const own=records.filter(r=>r.ownerId===p.id),timed=own.filter(r=>r.onTime!==null);
  const logs=w.activities.filter(a=>!a.deleted&&!a.correction).flatMap(a=>metricLogs(a).filter(l=>(l.ownerId??a.ownerId)===p.id&&dateKey(new Date(l.at)).startsWith(month)));
  const quality=firstPass(metricActivities(w.activities,p.id),month);
  return {id:p.id,name:p.name,color:p.color,isLeader:isLeader(p),target:isLeader(p)?0:productionTarget(p.id,end),production,services,execution:executionTotals(services),days,
   deadlines:{onTime:own.filter(r=>r.onTime===true).length,late:own.filter(r=>r.onTime===false).length,unknown:own.length-timed.length},
   quality,registeredMinutes:logs.reduce((n,l)=>n+l.minutes,0),revisionMinutes:logs.filter(l=>l.kind==='revision').reduce((n,l)=>n+l.minutes,0)};
 });
 const spotlight=monthlySpotlight(evaluated,end);
 return {schemaVersion:1,ruleVersion:MONTHLY_RULE_VERSION,rule:MONTHLY_RULE,month,period:{from:month+'-01',through:end,timezone:'America/Sao_Paulo'},closedAt:now.toISOString(),sourceVersion:version,
  status:spotlight.winners.length?(spotlight.comparisonIncomplete?'closed_with_gaps':'closed'):'closed_without_winner',
  spotlight,designers,execution:executionTotals(groups)};
}
export type MonthlySnapshot=ReturnType<typeof createMonthlySnapshot>;
export type MonthSummary={month:string;closedAt:string;status:string;winners:{id:string;name:string}[];sha256:string;sourceVersion:number};
export type MonthlyHistoryPage={firstMonth:string|null;months:MonthSummary[];nextCursor:string|null};
