'use client';
import {useEffect,useState} from 'react';
import {Sun} from 'lucide-react';
import {dateKey,hours,type Workspace} from '../lib/model';
import {clockDuration} from '../lib/activity-clock';
import {dailyWorkedSeconds} from '../lib/daily-time';

export function DailyTime({w,ownerId}:{w:Workspace;ownerId:string}){
 const summary=w.dailySummaries?.[ownerId],person=w.people.find(p=>p.id===ownerId);
 const [now,setNow]=useState(()=>Date.now());
 useEffect(()=>{
  if(!summary?.runningTimers&&!summary?.correctionTimers)return;
  const update=()=>{if(document.visibilityState==='visible')setNow(Date.now());};
  const id=setInterval(update,1000);
  document.addEventListener('visibilitychange',update);
  return()=>{clearInterval(id);document.removeEventListener('visibilitychange',update);};
 },[summary?.asOf,summary?.runningTimers,summary?.correctionTimers]);
 if(!summary||!person)return null;
 return <section className="daily-time-summary" aria-label="Resumo de hoje">
  <div className="daily-time-heading"><span><Sun size={16}/>Total do dia · {person.name}</span><small>{summary.day.split('-').slice(1).reverse().join('/')}</small></div>
  {summary.day!==dateKey()?<p>Atualizando o resumo de hoje…</p>:<>
   <div className="daily-time-values">
    <div><span>Execução de produção hoje</span><strong role="timer" aria-label="Tempo trabalhado hoje" aria-live="off">{clockDuration(dailyWorkedSeconds(summary,now))}</strong><small>Tempo cronometrado de produção</small></div>
    {!!(summary.correctionSeconds||summary.correctionTimers)&&<div><span>Tempo em correções</span><strong>{clockDuration(dailyWorkedSeconds(summary,now,true))}</strong><small>Retrabalho · 0 min de crédito</small></div>}
    <div><span>Agenda atual de hoje</span><strong>{hours(summary.plannedMinutes)}</strong><small>Soma dos tempos previstos</small></div>
    <div><span>Produção válida hoje</span><strong>{hours(summary.producedMinutes)} <em>{summary.targetMinutes?'/ '+hours(summary.targetMinutes):'sem meta'}</em></strong><small>Meta diária de produção</small></div>
    {summary.closed&&<div><span>Produção no encerramento da agenda</span><strong>{hours(summary.closed.minutes)}{summary.closed.unknown?' · parcial':''}</strong><small>{summary.closed.count} materiais no encerramento</small></div>}
   </div>
   <p>{summary.targetMinutes?'A meta de '+hours(summary.targetMinutes)+' soma o tempo previsto das tarefas concluídas.':'Hoje é um dia sem meta de produção.'} O cronômetro mede o tempo real; pausas não contam.{summary.unknownDeliveries>0?' Há entregas antigas sem tempo de produção registrado.':''}</p>
  </>}
 </section>;
}
