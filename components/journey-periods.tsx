'use client';
import {useMemo} from 'react';
import {productionWeek} from '../lib/production-week';
import {journeyPeriod} from '../lib/performance';
import {dateKey,isLeader,isHolding,type Workspace} from '../lib/model';
import {executionDuration as duration} from './execution-cards';
const fmt=(day:string)=>day.split('-').reverse().join('/');
export function JourneyPeriods({w,person,stage,day,onDay,openReport}:{openReport:(owner:string,day:string)=>void;w:Workspace;person:string;stage:string;day:string;onDay:(day:string)=>void}){
 const today=dateKey(),week=productionWeek(day),month=day.slice(0,7),last=new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).toISOString().slice(0,10);
 const people=useMemo(()=>w.people.filter(p=>!isLeader(p)&&!isHolding(p)&&(person==='all'||p.id===person)).map(p=>{
   const periods=[['Dia',day,day],['Semana do mês',week.from,week.to],['Mês',month+'-01',last]].map(([label,from,to])=>({label,from,to,...journeyPeriod(w,p.id,from,to,stage,today)}));
   return {p,periods};
 }),[w.activities,w.people,w.workDays,w.dayReleases,person,stage,day,today]);
 if(!people.length)return null;
 return <section className="panel rc-periods"><div className="panel-heading"><div><h2>Jornada por colaborador</h2><p>Produção é o peso dos materiais concluídos. O tempo cronometrado aparece separado entre produção e correções.</p></div><label>Data de referência<input type="date" value={day} max={today} onChange={e=>{if(e.target.value)onDay(e.target.value);}}/></label></div>
 {people.map(({p,periods})=><div key={p.id}><div className="journey-metric-link"><h3>{p.name}</h3><button className="btn" onClick={()=>openReport(p.id,day)}>Ver relatório de jornada</button></div><p>{periods[0].first?'Primeira atividade ou entrega registrada em '+fmt(periods[0].first)+'.':'Ainda sem atividade ou entrega registrada.'}</p><div className="table-wrap"><table><thead><tr><th>Período</th><th>Produção entregue e válida</th><th>Média de produção / dia</th><th>Execução de produção</th><th>Tempo em correções</th><th>Média de execução / dia medido</th><th>Trabalhos</th></tr></thead><tbody>{periods.map(r=><tr key={r.label}><td><strong>{r.label}</strong><small>{fmt(r.from)}{r.from!==r.to?' a '+fmt(r.to):''}{r.from<=today&&r.to>=today?' · parcial':''}</small></td><td>{duration(r.production)}{r.unknown?' · parcial':''}</td><td><b>{duration(r.productionAverage)}</b><small>{r.productionDays} dia(s) avaliado(s)</small></td><td>{r.measuredDays?duration(r.actual):'—'}</td><td>{duration(r.correction)}</td><td><b>{duration(r.actualAverage)}</b><small>{r.measuredDays} dia(s) com tempo registrado</small></td><td>{r.completed}</td></tr>)}</tbody></table></div></div>)}
 <p className="field-help">A média começa no primeiro registro real. Entram dias úteis com execução ou entrega e dias anteriores com demanda liberada. O dia de hoje entra ao começar o trabalho. Dias bloqueados pelo suporte sem execução ficam fora. Os totais incluem entregas de fim de semana. As médias de produção da semana e do mês usam os dias úteis avaliados. A execução usa os dias com medição.</p></section>;
}
