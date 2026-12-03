'use client';
import {ChevronDown,Clock3,Gauge} from 'lucide-react';
import {isLeader,isHolding,personName,initials,type Workspace} from '../lib/model';
import {executionAverages,executionTotals,monthProduction,type ExecutionGroup} from '../lib/performance';
// Keep seconds in comparisons so displayed means and balances add up.
export function executionDuration(minutes:number|null){
 if(minutes===null)return '—';const total=Math.round(minutes*60),h=Math.floor(total/3600),m=Math.floor(total%3600/60),s=total%60;
 return [h?`${h}h`:'',m?`${m}min`:'',s?`${s}s`:''].filter(Boolean).join(' ')||'0min';
}
const percent=(n:number|null)=>n===null?'—':n.toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
const balance=(n:number|null)=>n===null?'—':(n>=0?'+':'−')+executionDuration(Math.abs(n));
export function Totals({groups,title}:{groups:ExecutionGroup[];title:string}){
 const t=executionTotals(groups);
 return <div className="execution-totals"><h4>{title}</h4><div className="execution-totals-grid">
 <div><span>Tempo ideal total</span><strong>{t.comparableCount?executionDuration(t.idealTotal):'—'}</strong></div>
 <div><span>Tempo real total</span><strong>{t.comparableCount?executionDuration(t.actualTotal):'—'}</strong></div>
 <div><span>Saldo total</span><strong className={(t.balance??0)>=0?'time-credit':'time-debit'}>{balance(t.balance)}</strong></div>
 <div><span>Ideal médio por atividade</span><strong>{executionDuration(t.idealAverage)}</strong></div>
 <div><span>Média real por atividade</span><strong>{executionDuration(t.average)}</strong></div>
 <div className="execution-percent"><span><Gauge size={14}/>Eficiência de execução</span><strong>{percent(t.efficiency)}</strong></div>
 </div><p>{t.comparableCount} conclusões comparáveis · {t.count} com tempo registrado · {t.missing} sem medição.{t.count>t.comparableCount?` ${t.count-t.comparableCount} com tempo real, mas sem ideal registrado, ficam fora da comparação. Tempo real de todas as conclusões medidas: ${executionDuration(t.measuredTotal)}.`:''}</p></div>;
}
export function ExecutionCards({w,month,person,stage}:{w:Workspace;month:string;person:string;stage:string}){
 const groups=executionAverages(w,month,person,stage);
 const people=[...w.people,...(w.archivedPeople??[]).filter(p=>groups.some(g=>g.ownerId===p.id))].filter(p=>!isHolding(p)&&(person==='all'||p.id===person));
 return <section className="panel execution-by-person"><div className="panel-heading"><div><h2>Média de execução por serviço e designer</h2><p>Escolha um colaborador para comparar o tempo ideal com o tempo realizado em cada atividade.</p></div><Clock3 size={21}/></div>
 <div className="execution-people">{people.map(p=>{
  const list=groups.filter(g=>g.ownerId===p.id),t=executionTotals(list),monthly=monthProduction(w,p.id,month,stage),level=isLeader(p)?null:monthly.level??monthly.partialLevel;
  return <details className="execution-person" key={p.id+month+stage+person} open={person===p.id}>
   <summary><span className="execution-avatar" style={{background:p.color}}>{initials(p.name)}</span><span className="execution-person-title"><strong>{personName(w,p.id)} · execução mensal por serviço</strong><small>{t.count?`${t.count} conclusões medidas · ${list.length} ${list.length===1?'tipo':'tipos'} de atividade`:'Ainda sem conclusões medidas'}</small></span><span className="execution-person-percent"><b>{percent(t.efficiency)}</b><small>eficiência de execução</small></span><span className={'execution-grade grade-'+(level?.key??'empty')}><b>{isLeader(p)?'Líder':level?.label??'Sem graduação'}</b><small>{isLeader(p)?'sem graduação e ranking':monthly.incompleteDays?'produção conhecida · parcial':'graduação mensal de produção'}</small></span><ChevronDown size={18} className="execution-chevron"/></summary>
   <div className="execution-person-body">{list.length?<><div className="table-wrap"><table><thead><tr><th>Atividade</th><th>Conclusões medidas</th><th className="ideal-column">Tempo ideal por atividade</th><th>Média realizada</th><th>Saldo por atividade</th><th>Eficiência</th></tr></thead><tbody>{list.map(g=>{const comparableAverage=g.idealCount?g.comparableActual/g.idealCount:null;return <tr key={g.label}><td><strong>{g.label}</strong>{g.missing>0&&<small className="table-sub">{g.missing} sem tempo registrado</small>}</td><td>{g.count}</td><td className="ideal-column"><strong>{executionDuration(g.idealAverage)}</strong>{g.idealCount<g.count&&<small className="table-sub">Ideal conhecido em {g.idealCount} de {g.count}</small>}</td><td><strong>{executionDuration(g.idealCount?comparableAverage:g.average)}</strong></td><td className={(g.averageBalance??0)>=0?'time-credit':'time-debit'}>{balance(g.averageBalance)}</td><td>{percent(g.idealCount&&g.comparableActual>0?g.idealTotal/g.comparableActual*100:null)}</td></tr>;})}</tbody></table></div><Totals groups={list} title={'Totais e médias por atividade · '+p.name+' · '+month.split('-').reverse().join('/')}/></>:<div className="execution-empty">As médias de {p.name} aparecerão quando houver atividades concluídas. Ausência de medição não é tratada como tempo zero.</div>}
   {monthly.incompleteDays>0&&<p className="field-help">A graduação mostrada é provisória, baseada apenas na produção conhecida. Existem entregas antigas sem peso de produção registrado.</p>}
   </div>
  </details>;
 })}</div>
 {person==='all'&&<Totals groups={groups} title={'Total do time no mês · '+month.split('-').reverse().join('/')}/>}
 <div className="execution-explainer"><p><strong>Comparação proporcional:</strong> eficiência = soma dos tempos ideais ÷ soma dos tempos reais × 100. 100% corresponde ao tempo previsto; acima de 100% significa execução mais rápida. O consolidado respeita o peso de cada entrega, sem fazer uma média simples dos percentuais dos serviços.</p><p>As médias dividem o total de minutos pela quantidade de conclusões comparáveis. Saldo positivo indica tempo economizado; negativo indica tempo excedido. Pausas ficam fora. Registros sem tempo real ou ideal ficam sinalizados e não entram como zero.</p><p><strong>Graduação mensal:</strong> VIP, Estrela e Diamond seguem a média mensal de produção entregue. A eficiência mede velocidade de execução; a qualidade continua nos indicadores de aprovação.</p></div>
 </section>;
}
