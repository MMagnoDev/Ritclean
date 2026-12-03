'use client';
import {AlertTriangle,ArrowRight} from 'lucide-react';
import type {ProductionAttention} from '../lib/production-day';
export function ProductionAttentionBanner({data=[],onPerson}:{data?:ProductionAttention[];onPerson:(id:string)=>void}){
 if(!data.length)return null;
 return <section className="production-attention" aria-labelledby="attention-heading"><div className="attention-heading"><AlertTriangle size={30}/><div><span className="eyebrow">ACOMPANHAMENTO DA PRODUÇÃO</span><h2 id="attention-heading">Colaboradores que precisam de atenção</h2><p>Mais de uma hora entre a conclusão e o próximo start, com trabalho pendente.</p></div></div><div className="attention-list">{data.map(p=><article key={p.ownerId}><div><h3>{p.name} · {Math.floor(p.minutes/60)}h{String(p.minutes%60).padStart(2,'0')} sem novo start</h3><p>Dia de produção {p.productionDay.split('-').reverse().join('/')} · {p.pending} atividade(s) pendente(s){p.incomplete?' · dia incompleto':''}</p><small>Última conclusão: {new Date(p.lastCompletedAt).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}{p.reason?' · Pausa informada: '+p.reason:''}</small></div><button className="btn" onClick={()=>onPerson(p.ownerId)}>Revisar colaborador <ArrowRight size={15}/></button></article>)}</div></section>;
}
