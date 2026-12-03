'use client';
import {useState,useMemo,useEffect} from 'react';
import {TransferPanel} from './day-transfers';
import type {Command} from '../lib/model';
import {BellRing} from 'lucide-react';
import {dateKey,shiftDate,weekStart,type Workspace} from '../lib/model';
import {correctionRecords,correctionTime,monthlyCorrectionCounts,type CorrectionRecord} from '../lib/correction-alerts';
import {clockDuration} from '../lib/activity-clock';
import {leadershipAlerts} from '../lib/leadership-alerts';

const date=(day:string)=>day.split('-').reverse().join('/');

function CorrectionNotice({row,open,now}:{row:CorrectionRecord;open:(id:string)=>void;now:number}){
 const time=correctionTime(row,now);
 const shared=time.people.some(p=>p.id!==row.assigned);
 return <article className="rc-incident"><small>Correção · {date(row.day)} · {row.state}</small>
  <h3>{row.task} · {row.project}</h3>
  <p><b>Designer</b> · {row.name}{row.currentOwner!==row.assigned&&<> · Responsável atual · {row.currentName}</>}</p>
  <p className="rc-correction-note"><b>Ajuste solicitado</b> · {row.instructions}</p>
  <p><b>Tempo em correção</b> · {clockDuration(time.total*60)}{row.timer?' · em andamento':''}</p>
  {shared&&<ul aria-label="Tempo por designer">
    {!time.people.some(p=>p.id===row.assigned)&&<li>{row.name} · {clockDuration(0)}</li>}
    {time.people.map(p=><li key={p.id}>{p.name} · {clockDuration(p.minutes*60)}</li>)}
  </ul>}
  <button className="text-btn" onClick={()=>open(row.id)}>Abrir correção</button>
 </article>;
}

export function LeadershipAlerts({w,open,plan,busy,mutate}:{busy:boolean;mutate:(c:Command,m?:string)=>Promise<boolean>;w:Workspace;open:(id:string)=>void;plan:(owner:string,day:string)=>void}){
 const today=dateKey(),[from,setFrom]=useState(weekStart(today)),[to,setTo]=useState(shiftDate(weekStart(today),6)),[source,setSource]=useState('Todos');
 const [month,setMonth]=useState(today.slice(0,7));
 const [now,setNow]=useState(()=>Date.now());
 useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),60000);return()=>clearInterval(id);},[]);
 const minute=Math.floor(now/60000);
 const corrections=useMemo(()=>correctionRecords(w),[w]);
 const counts=useMemo(()=>monthlyCorrectionCounts(w,corrections,month),[w,corrections,month]);
 const all=useMemo(()=>leadershipAlerts(w,from,to,minute*60000,corrections),[w,from,to,minute,corrections]);
 const rows=all.filter(x=>source==='Todos'||x.source===source);
 function showMonth(){
   const [year,m]=month.split('-').map(Number);
   setFrom(month+'-01');setTo(new Date(Date.UTC(year,m,0)).toISOString().slice(0,10));setSource('Correção');
 }
 return <><TransferPanel w={w} busy={busy} mutate={mutate}/><section className="panel rc-periods">
  <div className="panel-heading"><div><h2>Correções por colaborador</h2><p>Cada correção conta uma vez, no mês de abertura, para o designer a quem foi atribuída ao abrir.</p></div>
   <label>Mês de abertura<input type="month" value={month} onChange={e=>{if(e.target.value)setMonth(e.target.value);}}/></label></div>
  <div className="table-wrap"><table><thead><tr><th>Designer</th><th>Correções no mês</th><th>Em aberto</th><th>Concluídas</th></tr></thead>
   <tbody>{counts.map(r=><tr key={r.id}><td>{r.name}</td><td><b>{r.total}</b></td><td>{r.total-r.completed}</td><td>{r.completed}</td></tr>)}</tbody></table></div>
  <button className="text-btn" onClick={showMonth}>Ver alertas de correção deste mês</button>
 </section><section className="panel rc-alerts"><div className="panel-heading"><div><h2>Emergências e pautas de avaliação</h2><p>{all.filter(x=>x.urgent).length} ocorrência(s) prioritária(s) no período selecionado.</p></div><BellRing size={22}/></div>
 <div className="rc-filter"><label>De<input type="date" value={from} onChange={e=>{if(e.target.value)setFrom(e.target.value);}}/></label><label>Até<input type="date" value={to} onChange={e=>{if(e.target.value)setTo(e.target.value);}}/></label><label>Origem<select value={source} onChange={e=>setSource(e.target.value)}>{['Todos','Suporte','Liderança','Colaborador','Atividade','Correção'].map(s=><option key={s}>{s}</option>)}</select></label></div>
 {from>to?<p>Escolha uma data final igual ou posterior ao início.</p>:rows.length?rows.map((a,i)=>a.correction?<CorrectionNotice key={a.correction.id} row={a.correction} open={open} now={now}/>:<article className={'rc-incident '+(a.urgent?'urgent':'')} key={a.owner+a.day+a.title+i}><small>{a.urgent?'Prioritário':'Pauta de avaliação'} · {a.source} · {date(a.day)}</small><h3>{a.title}</h3><p><b>{a.name}</b> · {a.detail}</p><p>{a.action}</p><button className="text-btn" onClick={()=>a.activityId?open(a.activityId):plan(a.owner,a.day)}>{a.activityId?'Abrir atividade':'Abrir dia do colaborador'}</button></article>):<p>Nenhuma ocorrência para o período e a origem selecionados.</p>}
 <details><summary>Critérios dos avisos</summary><p>O suporte recebe um aviso de demora após 60 minutos corridos desde o primeiro preenchimento. A pauta permanece disponível após a liberação. No fechamento, as referências são mais de 90 minutos de pausas, uma transição de pelo menos 20 minutos ou três transições de 10 minutos ou mais. O alerta de correção acompanha a tarefa da abertura à conclusão e mostra o tempo cronometrado de retrabalho.</p></details></section></>;
}
