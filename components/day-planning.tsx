'use client';
import {useState,useEffect,useMemo} from 'react';
import {CalendarCheck,LockKeyhole} from 'lucide-react';
import {dateKey,inProduction,weekStart,shiftDate,hours,isHolding,isLeader,type Workspace,type Command} from '../lib/model';
import {productionWeek} from '../lib/production-week';
import {isWeekday,minimumPlanMinutes} from '../lib/production-goals';
import {dayAuthorized,needsLeaderApproval,planStatus,PLAN_START,continuingDay} from '../lib/day-plan';
import {dayReview,type DayReview} from '../lib/day-review';
import {executionDuration as duration} from './execution-cards';
const date=(d:string)=>d.split('-').reverse().join('/');
const weekday=(d:string)=>new Date(d+'T12:00:00Z').toLocaleDateString('pt-BR',{weekday:'short',timeZone:'UTC'});
const clock=(d:string)=>new Date(d).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'});
type Props={w:Workspace;initialDay?:string;week:string;person:string;leader:boolean;busy:boolean;mutate:(c:Command,m?:string)=>Promise<boolean>};

function Review({r}:{r:DayReview}){
 const items=[['Trabalhos concluídos',r.completed],['Produção dos materiais',duration(r.produced)],['Tempo ideal dos concluídos',duration(r.ideal)],['Execução de produção',duration(r.active===null?null:r.active-r.correction)],['Tempo em correções',r.tracked?duration(r.correction):'—'],['Pausas',r.tracked?duration(r.breaks)+' · '+r.breaksCount:'—'],['Gaps entre trabalhos',r.tracked?duration(r.gap)+' · '+r.transitions.filter(t=>t.gap>0).length:'—']];
 return <div className="rc-review"><h4>Fechamento da produção de {date(r.day)}</h4><small>{r.open?'Jornada em andamento':r.closed?'Jornada encerrada':'Sem jornada registrada'}{r.startedAt?' · início '+clock(r.startedAt):''}{r.endedAt?' · fim '+clock(r.endedAt):''}</small>
 <dl>{items.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
 {r.unknown>0&&<p>Os totais de produção e ideal têm dados incompletos.</p>}
 <h4>Transições entre trabalhos</h4>{!r.transitions.length?<p>Nenhuma troca entre trabalhos registrada.</p>:<div className="table-wrap"><table><thead><tr><th>De → para</th><th>Fim → início</th><th>Gap</th><th>Pausa registrada</th></tr></thead><tbody>{r.transitions.map((t,i)=><tr key={i}><td>{t.from} → {t.to}</td><td>{clock(t.start)} → {clock(t.end)}</td><td>{duration(t.gap)}</td><td>{duration(t.pause)}</td></tr>)}</tbody></table></div>}
 {r.transfers?.length>0&&<section><h4>Notificações de remanejamento</h4>{r.transfers.map(t=><p key={t.id}><b>{t.label}</b> · {hours(t.minutes)} · {t.by}<br/>{t.reason}<br/>{t.state==='pending'?'Aguardando reposição':t.state==='applied'?hours(t.replaced??0)+' repostas':t.state==='cancelled'?'Solicitação cancelada':'Solicitação encerrada'}</p>)}</section>}
 <h4>Pontos de melhoria</h4>{r.alerts.length?<ul>{r.alerts.map(a=><li key={a.text}>{a.text}</li>)}</ul>:<p>{r.tracked?'Nenhuma ocorrência pelos critérios do fechamento.':'Aguardando registros de execução para avaliar o dia.'}</p>}</div>;
}
export function DayPlanning({w,week,person,leader,mutate,busy,initialDay}:Props){
 const today=dateKey(),[selected,setSelected]=useState(initialDay||(weekStart(today)===week?today:week)),[opened,setOpened]=useState(false),[privateDays,setPrivateDays]=useState<DayReview[]|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(false);
 const day=weekStart(selected)===week?selected:week;
 const people=w.people.filter(p=>!isLeader(p)&&!isHolding(p)&&(person==='all'||p.id===person));
 const p=person==='all'?undefined:people[0];
 const result=useMemo(()=>leader&&p&&opened?dayReview(w,p.id,day):privateDays?.find(r=>r.day===day),[leader,p?.id,opened,day,w.workDays,w.activities,privateDays]);
 useEffect(()=>{if(!privateDays)return;const clear=()=>setPrivateDays(null);const timer=setTimeout(clear,5*60*1000);window.addEventListener('blur',clear);return()=>{clearTimeout(timer);window.removeEventListener('blur',clear);};},[privateDays]);
 const range=productionWeek(day),periodDays:string[]=[];
 for(let d=range.from;d<=range.to;d=shiftDate(d,1))periodDays.push(d);
 if(!people.length)return null;
 return <section className="panel rc-plan"><div className="panel-heading"><div><h2>Liberação da agenda</h2><p>O suporte confirma a agenda quando o tempo planejado atinge a meta do colaborador.</p></div><CalendarCheck size={21}/></div>
 <div className="rc-days" aria-label="Dia de produção">{Array.from({length:7},(_,i)=>{const d=shiftDate(week,i);return <button key={d} aria-pressed={day===d} onClick={()=>setSelected(d)}>{weekday(d)} <b>{d.slice(-2)}</b></button>;})}</div>
 <div className="rc-roster">{people.map(p=>{const s=planStatus(w,p.id,day),total=periodDays.reduce((sum,d)=>sum+planStatus(w,p.id,d).minutes,0);
 const minimum=minimumPlanMinutes(p.id,day),weeklyGoal=periodDays.filter(isWeekday).reduce((sum,d)=>sum+minimumPlanMinutes(p.id,d),0);
 const scheduled=minimum>0||w.activities.some(a=>a.ownerId===p.id&&a.scheduled===day&&inProduction(a));
 const historic=day<PLAN_START&&!w.activities.some(a=>a.ownerId===p.id&&a.scheduled===day&&['doing','todo','changes'].includes(a.status));
 return <div key={p.id}><div><strong>{p.name}</strong><small>{hours(total)} planejadas de {date(range.from)} a {date(range.to)} · meta {hours(weeklyGoal)}</small></div><div><b>{hours(s.minutes)}{minimum?' / '+hours(minimum):' · sem meta'}</b><small>{s.exempt?(day==='2026-11-27'?'Exceção autorizada · jornada de 7h57':'Liberação excepcional · sem mínimo de 8h'):historic?'Anterior à regra':continuingDay(w,p.id,day)?'Jornada iniciada · pode continuar':s.released?(dayAuthorized(w,p.id,day)?'Liberado para iniciar':'Aguardando autorização da liderança'):s.remaining?'Faltam '+hours(s.remaining) :scheduled?'Aguardando confirmação do suporte':'Sem atividade programada'}</small></div>{!historic&&!s.exempt&&scheduled&&<button className={'btn '+(s.released?'':'primary')} disabled={busy||!!s.remaining||s.released} onClick={()=>mutate({type:'confirmDayPlan',ownerId:p.id,day},needsLeaderApproval(day)?'Preenchimento registrado. A liderança já pode autorizar o início.':'Dia preenchido. '+p.name+' já pode iniciar a produção.')}>{s.released?'Preenchimento confirmado':'Dia preenchido'}</button>}</div>;})}</div>
 {p&&<div className="rc-private"><button className="btn" disabled={loading} onClick={async()=>{const next=!opened;setOpened(next);if(!next){setPrivateDays(null);setError('');return;}if(!leader&&!privateDays){setLoading(true);setError('');try{const response=await fetch('/api/day-review',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({ownerId:p.id,week})});const data=await response.json() as {days?:DayReview[]};if(response.ok&&data.days)setPrivateDays(data.days);}catch{}finally{setLoading(false);}}}}>{opened?'Fechar resumo':'Ver fechamento diário'}</button>
 {opened&&(result?<Review r={result}/>:!leader&&!loading&&<form onSubmit={async e=>{e.preventDefault();const form=e.currentTarget,pin=new FormData(form).get('pin');form.reset();setError('');setLoading(true);try{const response=await fetch('/api/day-review',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({ownerId:p.id,week,pin})});const data=await response.json() as {days:DayReview[];error?:string};if(!response.ok)throw Error(data.error);setPrivateDays(data.days);}catch(e){setError(e instanceof Error?e.message:'Falha ao consultar.');}finally{setLoading(false);}}}><label><LockKeyhole size={14}/> PIN individual de {p.name}<input name="pin" type="password" inputMode="numeric" pattern="[0-9]{6,12}" autoComplete="off" required/></label><button className="btn" disabled={loading}>Abrir meu fechamento</button>{error&&<p role="alert">{error}</p>}</form>)}</div>}</section>;
}
