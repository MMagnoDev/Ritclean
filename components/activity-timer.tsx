'use client';
import {useEffect,useState} from 'react';
import {Timer,Pause,Play,CheckCircle2,AlertCircle} from 'lucide-react';
import {type Activity,inProduction} from '../lib/model';
import {activityClock,clockDuration} from '../lib/activity-clock';

export function ActivityTimer({a,compact=false}:{a:Activity;compact?:boolean}){
 const [,tick]=useState(0);
 useEffect(()=>{
  if(!a.timer)return;
  const update=()=>{if(document.visibilityState==='visible')tick(n=>n+1);};
  const id=setInterval(update,1000);
  document.addEventListener('visibilitychange',update);
  return()=>{clearInterval(id);document.removeEventListener('visibilitychange',update);};
 },[a.timer]);
 const c=activityClock(a),label=a.timer?'Em execução':!inProduction(a)?'Aguardando próxima fase':c.elapsed?'Pausado':'Aguardando início';
 if(a.correction){
   const finished=!inProduction(a);
   return <section className="activity-clock" aria-label="Cronômetro de correção"><div className="activity-clock-top"><Timer size={17}/>Tempo em correção</div>
     {finished?<p>Correção encerrada. O tempo ficou registrado no histórico.</p>:<strong role="timer">{clockDuration(c.elapsed)}</strong>}
     <small>Crédito de produção · 0 min</small></section>;
 }
 const Icon=a.timer?Play:inProduction(a)?Pause:CheckCircle2;
 const message=!inProduction(a)?'Execução encerrada · tempo salvo no histórico':c.overtime?`${clockDuration(c.overtime)} além do previsto`:c.remaining?`${clockDuration(c.remaining)} restantes`:'Tempo previsto atingido';
 return <section className={'activity-clock '+c.tone+(compact?' compact-clock':'')} aria-label="Cronômetro da atividade">
  <div className="activity-clock-top"><span><Timer size={17}/>Tempo da atividade</span><span className="activity-clock-state"><Icon size={13}/>{label}</span></div>
  <div className="activity-clock-values"><div><strong role="timer" aria-label="Tempo trabalhado" aria-live="off">{clockDuration(c.elapsed)}</strong><small>trabalhado nesta atividade</small></div><div className="activity-clock-estimate"><strong>{clockDuration(c.planned)}</strong><small>previsto para esta atividade</small></div></div>
  <div className="activity-clock-progress" role="progressbar" aria-label="Tempo previsto utilizado" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(c.progress)}><span style={{width:c.progress+'%'}}/></div>
  <div className="activity-clock-footer"><span>{c.tone==='within'?<CheckCircle2 size={14}/>:<AlertCircle size={14}/>}<b>{message}</b></span>{!compact&&<small>{c.tone==='near'?'Próximo do tempo previsto. ':''}Pausas não entram na contagem.</small>}</div>
 </section>;
}
