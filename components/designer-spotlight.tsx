import {Crown,Diamond,Sparkles,Star,Trophy} from 'lucide-react';
import {hours} from '../lib/model';
import type {MonthlySpotlight} from '../lib/performance';

export function DesignerSpotlight({data}:{data?:MonthlySpotlight}){
 if(!data)return null;
 const month=new Date(data.month+'-15T12:00:00Z').toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'});
 const first=data.winners[0],tied=data.winners.length>1;
 const Icon=first?.level.key==='diamond'?Diamond:first?.level.key==='star'?Star:Crown;
 return <section className={'designer-spotlight spotlight-'+(first?.level.key??'waiting')} aria-labelledby="spotlight-heading">
  <div className="spotlight-emblem" aria-hidden="true"><Trophy size={48}/><Sparkles size={22}/></div>
  <div className="spotlight-copy"><div className="spotlight-eyebrow">{tied?'DESIGNERS EM DESTAQUE':'DESTAQUE PROVISÓRIO DO MÊS'}<span>{month}</span></div>
   <h2 id="spotlight-heading">{first?<>Parabéns, {data.winners.map(p=>p.name).join(' e ')}!</>:'Destaque do mês · Em análise'}</h2>
   <p>{first?(tied?'Vocês estão no topo do mês. Seu trabalho inspira o time a ir além.':data.participantCount===1?'Você é o primeiro destaque entre os registros disponíveis. Continue construindo esse resultado!':'Você está liderando entre os registros disponíveis. Seu trabalho inspira o time a ir além.'):'Aguardando a produção real dos colaboradores. Líderes não participam da classificação.'}</p>
   {first&&<div className="spotlight-graduation"><Icon size={19}/><strong>{first.level.label} · graduação parcial</strong><span>{tied?'Liderança compartilhada':'Liderando neste mês'}</span></div>}
   <small>{data.participantCount} {data.participantCount===1?"designer com produção avaliada":"designers com produção avaliada"} · atualizado a cada conclusão. A liderança pode mudar ao longo do mês.</small>{data.comparisonIncomplete&&<p className="spotlight-caveat">Histórico parcial: há entregas sem peso registrado. A comparação usa somente a produção conhecida; a graduação definitiva aguarda esses dados.</p>}
  </div>
  {first&&<div className="spotlight-scores">{data.winners.map(p=><div className="spotlight-score" key={p.id}>
   {tied&&<strong className="spotlight-person-name">{p.name}</strong>}
   <span>MÉDIA DE PRODUÇÃO REGISTRADA</span><strong>{hours(p.average)}<small>/ dia avaliado</small></strong>
   <p><b>{(p.ratio*100).toLocaleString('pt-BR',{maximumFractionDigits:1})}%</b> da referência {p.baselineLabel} de {hours(p.baseline)}</p>
   <small>{p.days} {p.days===1?'dia útil avaliado':'dias úteis avaliados'} · dias sem demanda ficam fora</small>
  </div>)}</div>}
  <details className="spotlight-rule"><summary>Como o destaque é escolhido</summary><p>Vale a maior graduação da média mensal: Diamond, Estrela, VIP, Regular e Irregular. Não é necessário alcançar VIP para aparecer. Quem ainda não tem produção registrada fica fora da comparação. Na mesma graduação, comparamos a média com a referência individual dessa faixa. Exemplo: 11h ÷ 10h e, para Magno, 7h42 ÷ 7h equivalem a 110% de Diamond. Empates exatos compartilham o destaque. Para Irregular, a referência proporcional é a meta VIP, evitando divisão por zero. Quando faltam pesos históricos, a média parcial usa a produção conhecida dividida por todos os dias úteis com demanda ou conclusão; esses dados não são tratados como uma graduação definitiva. O cronômetro não determina a graduação.</p></details>
 </section>;
}
