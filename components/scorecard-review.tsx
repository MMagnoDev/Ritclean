'use client';
import {useState} from 'react';
import {ChevronDown} from 'lucide-react';
import {minimumPlanMinutes} from '../lib/production-goals';
import {hours,type Workspace} from '../lib/model';
import {scorecardReview} from '../lib/scorecard-review';
import {executionDuration} from './execution-cards';

const stamp=(at:string|undefined|null)=>at?new Date(at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'Sem registro';
const actions:Record<string,string>={confirmDayPlan:'Dia preenchido',applyTransfer:'Remanejamento com reposição',moveCard:'Movimentação de card',edit:'Planejamento editado',deleteCard:'Card excluído',restoreCard:'Card restaurado',reassign:'Mudança de responsável',create:'Atividade criada',ready:'Material concluído',handoffSale:'Envio do comercial',removePerson:'Redistribuição de atividades'};

export function ScorecardDetails({w,owner,day,filtered}:{w:Workspace;owner:string;day:string;filtered:boolean}){
 const [open,setOpen]=useState(false);
 return <details className="scorecard-details" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary><ChevronDown size={17} aria-hidden="true"/>Ver mais sobre o dia</summary>
  {open&&<Report w={w} owner={owner} day={day} filtered={filtered}/>}
 </details>;
}
function Report({w,owner,day,filtered}:{w:Workspace;owner:string;day:string;filtered:boolean}){
 const minimum=minimumPlanMinutes(owner,day);
 const {review:r,plan,superseded,history,changes,receipt,pendingAtClose,estimatedPendingAtClose,pending,alerts}=scorecardReview(w,owner,day);
 return <div className="rc-review scorecard-report">
  <h4>Jornada de {day.split('-').reverse().join('/')}</h4>
  <small>Horário de Brasília{filtered?' · Relatório completo de todas as etapas':''}</small>
  <dl>{[
   ['Início da jornada',stamp(r.startedAt)],['Encerramento registrado',stamp(r.endedAt)],
   ['Materiais concluídos na data',r.completed],['Produção creditada',hours(r.produced)],
   ['Tempo ideal dos concluídos',hours(r.ideal)],['Tempo real de produção',r.tracked?executionDuration(r.active!-r.correction):'Sem registro'],
   ['Tempo em correções',r.tracked?executionDuration(r.correction):'Sem registro'],['Pausas registradas',r.tracked?executionDuration(r.breaks):'Sem registro'],
   ['Gaps entre trabalhos',r.tracked?executionDuration(r.gap)+' · '+r.transitions.filter(t=>t.gap>0).length+' intervalo(s)':'Sem registro'],
   ['Pendentes ao fim da data',pendingAtClose??(estimatedPendingAtClose===null?'Dia em andamento':estimatedPendingAtClose+' na reconstrução')],['Ainda pendentes dessa agenda',pending]
  ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  {estimatedPendingAtClose!==null&&<p>A contagem histórica usa as tarefas ainda vinculadas à data e as entregas concluídas depois. Remanejamentos antigos podem alterar essa estimativa.</p>}
  {r.transitions.length>0&&<details><summary>Horários das trocas de trabalho</summary><ul>{r.transitions.map((t,i)=><li key={i}>{t.from} → {t.to}<br/>{stamp(t.start)} → {stamp(t.end)} · gap {executionDuration(t.gap)} · pausa {executionDuration(t.pause)}</li>)}</ul></details>}
  <h4>Liberação pelo suporte</h4>
  <p>{receipt?'Dia preenchido em '+stamp(receipt.at)+(receipt.by?' por '+receipt.by:'')+' · '+(receipt.minutes!=null?hours(receipt.minutes)+' programadas':'agenda confirmada. Total exato sem registro')+'.':plan.exempt?'Dia com liberação excepcional.':'Sem confirmação de liberação registrada.'} Agenda atual de {hours(plan.minutes)}.</p>
  {superseded.returned>0&&<p>Entregas devolvidas com programação antiga somam {hours(superseded.returned)} fora do saldo atual.</p>}
  {superseded.reassigned>0&&<p>Rodadas transferidas de data ou responsável somam {hours(superseded.reassigned)} fora do saldo atual.</p>}
  {history.map((h,i)=><p key={i}>Preenchimento iniciado em {stamp(h.startedAt)} {minimum>0&&<>· {hours(minimum)} atingidas em {stamp(h.fullAt)} </>}· confirmação {stamp(h.releasedAt)}.</p>)}
  {changes.length>0&&<details><summary>Alterações na agenda</summary><ol>{changes.map((c,i)=>{
   const a=w.activities.find(a=>a.id===c.activityId),name=a&&w.projects.find(p=>p.id===a.projectId)?.name;
   return <li key={i}>{stamp(c.at)} · {actions[c.action]??'Atualização da agenda'}{c.by?' · '+c.by:''}{name?' · '+name:''}<br/>{hours(c.before)} → {hours(c.after)} · pendências {c.pendingBefore} → {c.pendingAfter}</li>;
  })}</ol></details>}
  <h4>Pontos de melhoria</h4>
  {alerts.length?<ul>{alerts.map((a,i)=><li key={i}><b>{a.source}</b> · {a.text}</li>)}</ul>:<p>{r.tracked?'Nenhuma ocorrência pelos critérios do fechamento.':'Registros de execução insuficientes para avaliar o dia.'}</p>}
 </div>;
}
