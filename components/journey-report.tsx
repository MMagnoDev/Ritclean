'use client';
import {useMemo} from 'react';
import {CalendarCheck,CheckCircle2} from 'lucide-react';
import {hours,isLeader,isHolding,type Workspace,type Command} from '../lib/model';
import {needsLeaderApproval,dayPlanKey,planStatus} from '../lib/day-plan';
import {minimumPlanMinutes} from '../lib/production-goals';
import {journeyReport} from '../lib/journey-report';
import {executionDuration as duration} from './execution-cards';

const stamp=(s?:string)=>s?new Date(s).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'America/Sao_Paulo'}):'Sem registro';
const short=(s:string)=>s.split('-').reverse().join('/');
type Mutate=(c:Command,message?:string)=>Promise<boolean>;
type OpenReport=(owner:string,day:string)=>void;

export function WeekdayApproval({w,person,day,mutate,busy,openReport}:{w:Workspace;person:string;day:string;mutate:Mutate;busy:boolean;openReport:OpenReport}){
 const people=w.people.filter(p=>!isHolding(p)&&!isLeader(p)&&(person==='all'||person===p.id));
 if(!people.length)return null;
 const controls=people.map(p=>{
  const s=planStatus(w,p.id,day),receipt=w.dayReleases?.[dayPlanKey(p.id,day)];
  const started=w.workDays?.some(d=>d.ownerId===p.id&&(d.productionDay??d.day)===day);
  const approved=receipt?.leaderApproval;
  const applies=needsLeaderApproval(day);
  const state=started?'Jornada iniciada':approved?'Início autorizado':s.exempt?'Liberação excepcional':s.remaining?'Faltam '+hours(s.remaining):!receipt?'Aguardando o suporte':applies?'Aguardando a liderança':'Agenda liberada';
  return <div key={p.id} className="journey-approval"><strong>{p.name}</strong><small>{hours(s.minutes)} / {hours(minimumPlanMinutes(p.id,day))} · {state}</small>
   {applies&&!started&&!approved&&<button className="btn" disabled={busy||!s.released} onClick={()=>mutate({type:'approveDayStart',ownerId:p.id,day},'Início autorizado para '+p.name+' em '+short(day)+'.')}><CalendarCheck size={14}/>Autorizar início</button>}
   {approved&&<small><CheckCircle2 size={13}/> {approved.by} · {stamp(approved.at)}</small>}
   <button className="text-btn" onClick={()=>openReport(p.id,day)}>Ver jornada</button>
  </div>;
 });
 return person==='all'?<details className="journey-week-control"><summary>Liberação por colaborador</summary>{controls}</details>:<div className="journey-week-control">{controls}</div>;
}

export function JourneyReport({w,owner,day,setOwner,setDay}:{w:Workspace;owner:string;day:string;setOwner:(v:string)=>void;setDay:(v:string)=>void}){
 const people=[...w.people,...(w.archivedPeople??[])].filter(p=>!isHolding(p)&&!isLeader(p));
 const person=people.find(p=>p.id===owner)??people[0];
 const r=useMemo(()=>person?journeyReport(w,person.id,day):null,[w,person,day]);
 if(!person||!r)return <p>Nenhum colaborador de produção cadastrado.</p>;
 const labels={session:'Jornada',activity:'Execução',break:'Pausa',gap:'Intervalo',completion:'Conclusão'};
 const timelineValue=(n:number|undefined)=>n===undefined?'—':duration(n);
 const milestone=(name:string,value:string,detail?:string)=><div key={name}><dt>{name}</dt><dd>{value}{detail&&<small>{detail}</small>}</dd></div>;
 return <section className="panel journey-report"><div className="journey-filters"><label>Colaborador<select value={person.id} onChange={e=>setOwner(e.target.value)}>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>Dia de produção<input type="date" value={day} onChange={e=>{if(e.target.value)setDay(e.target.value)}}/></label></div>
 <h2>{person.name} · {short(day)}</h2><p>Agenda de produção selecionada. Os horários de Brasília incluem a data real de cada registro.</p>
 <h3>Do planejamento à primeira atividade</h3><dl className="journey-stats">
 {milestone('Suporte começou a preencher',stamp(r.firstFillAt))}
 {milestone('Agenda atingiu '+hours(minimumPlanMinutes(person.id,day)),stamp(r.cycle?.fullAt))}
 {milestone('Suporte confirmou o preenchimento',stamp(r.receipt?.at),r.receipt?[r.receipt.by,r.receipt.minutes!=null?hours(r.receipt.minutes)+' planejadas':''].filter(Boolean).join(' · '):undefined)}
 {milestone('Liderança autorizou o início',r.approval?stamp(r.approval.at):needsLeaderApproval(day)?'Sem registro':'Anterior à regra ou dia sem autorização obrigatória',r.approval?r.approval.by+' · '+hours(r.approval.minutes)+' planejadas':undefined)}
 {milestone('Colaborador iniciou a jornada',stamp(r.startedAt))}
 {milestone('Primeira atividade iniciada',stamp(r.firstTask))}
 {milestone('Encerramento da jornada',stamp(r.endedAt),r.incomplete?'Registro de jornada incompleto':undefined)}
 </dl>
 <dl className="journey-stats journey-waits">{[
 ['Preenchimento até confirmação do suporte',r.fillDuration],['Suporte até autorização da liderança',r.approvalWait],
 ['Liberação até início da jornada',r.startWait],['Início da jornada até primeira atividade',r.firstTaskWait]
 ].map(([label,n])=>milestone(String(label),typeof n==='number'?duration(n):'Sem registro'))}</dl>
 <h3>Produção do dia</h3><dl className="journey-stats">
 {milestone('Planejado ao iniciar a jornada',r.plannedAtStart===null?'Sem registro':duration(r.plannedAtStart),r.reconstructed?'Reconstituído pelo histórico da agenda':undefined)}
 {r.closed&&milestone('Produção no encerramento',duration(r.closed.minutes)+(r.closed.unknown?' · parcial':''),r.closed.count+' materiais no encerramento')}
 {milestone('Produção válida agora',duration(r.produced)+(r.unknownCredit?' · parcial':''),r.completed+' material(is) concluído(s)')}
 {milestone('Tempo estimado dos concluídos',duration(r.ideal)+(r.unknownIdeal?' · parcial':''))}
 {milestone('Tempo real dos concluídos',duration(r.deliveredActual),r.missingDeliveredActual?r.missingDeliveredActual+' entrega(s) sem tempo total registrado':undefined)}
 {milestone('Tempo real em produção',duration(r.active),'Tempo cronometrado nas atividades')}
 {milestone('Pausas registradas',duration(r.pauses))}{milestone('Intervalos entre trabalhos',duration(r.gaps))}
 {milestone('Tempo em correções',duration(r.corrections))}{milestone('Pendentes na agenda agora',String(r.pending))}
 </dl>
 {r.returnedAfterClose.map(m=><p key={m.id}><strong>{m.label}</strong> · {duration(m.minutes)} · voltou para produção em {stamp(m.at)}, após o encerramento.</p>)}
 <h3>Atividades em ordem de execução</h3>
 {r.events.length?<div className="table-wrap"><table><thead><tr><th>Data e hora</th><th>Registro</th><th>Atividade / cliente</th><th>Fim da execução</th><th>Previsto</th><th>Tempo real</th><th>Produção entregue</th></tr></thead><tbody>{r.events.map(e=><tr key={e.id}><td>{stamp(e.at)}</td><td>{e.correction?'Correção · ':''}{labels[e.kind]}</td><td><strong>{e.label}</strong>{e.detail&&<small>{e.detail}</small>}</td><td>{e.end?stamp(e.end):e.ongoing?'Em andamento':'—'}</td><td>{timelineValue(e.estimate)}</td><td>{timelineValue(e.actual)}</td><td>{timelineValue(e.credit)}</td></tr>)}</tbody></table></div>:<p>Nenhum início, pausa ou conclusão registrado nesta agenda.</p>}
 <p className="field-help">Cada linha de execução mostra um período cronometrado. A linha de conclusão mostra a hora da entrega e, quando registrado, o tempo total daquele trabalho. Campos sem medição aparecem com um traço.</p>
 {(r.history.length>0||r.changes.length>0)&&<details><summary>Histórico de preenchimento e liberações</summary>
 {r.history.map((h,i)=><p key={i}><strong>Preenchimento {i+1}</strong> · Início {stamp(h.startedAt)} · Meta atingida {stamp(h.fullAt)} · Confirmação do suporte {stamp(h.releasedAt)}{h.releasedBy?' por '+h.releasedBy:''}{h.releasedMinutes!=null?' · '+hours(h.releasedMinutes):''}{h.leaderApproval?' · Autorização por '+h.leaderApproval.by+' em '+stamp(h.leaderApproval.at)+' com '+hours(h.leaderApproval.minutes):''}</p>)}
 {r.changes.filter(c=>c.after!==c.before).map((c,i)=><p key={i}>{stamp(c.at)} · {c.by||'Responsável sem registro'} · {hours(c.before)} → {hours(c.after)} programadas</p>)}
 </details>}</section>;
}
