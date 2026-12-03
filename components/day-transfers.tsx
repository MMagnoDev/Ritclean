'use client';
import {useState} from 'react';
import {hours,inProduction,isHolding,type Workspace,type Command} from '../lib/model';
import {replacementAvailable,taskName,type TransferRequest} from '../lib/day-transfers';

type Props={w:Workspace;busy:boolean;mutate:(command:Command,message?:string)=>Promise<boolean>};
const date=(d:string)=>d.split('-').reverse().join('/');
const stamp=(at:string)=>new Date(at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'});
const states={pending:'Aguardando reposição',applied:'Remanejamento aplicado',cancelled:'Solicitação cancelada',expired:'Encerrada por mudança na jornada'};

export function TransferPanel({w,busy,mutate}:Props){
 const [draft,setDraft]=useState(false);
 const openDays=new Set((w.workDays??[]).filter(d=>!d.endedAt).map(d=>d.ownerId+'|'+(d.productionDay??d.day)));
 const sources=w.activities.filter(a=>inProduction(a)&&openDays.has(a.ownerId+'|'+a.scheduled));
 const requests=[...(w.transferRequests??[])].reverse();
 const notice=(r:TransferRequest)=><RequestRow key={r.id} w={w} r={r} busy={busy} mutate={mutate}/>;
 return <section className="panel rc-alerts rc-transfers"><div className="panel-heading"><div><h2>Solicitações de remanejamento</h2><p>Durante uma jornada aberta, a liderança registra o motivo e repõe o tempo na agenda do mesmo designer.</p></div>
 <button type="button" className="btn" onClick={()=>setDraft(!draft)} disabled={busy||!sources.length}>{draft?'Fechar formulário':'Solicitar remanejamento'}</button></div>
 {draft&&<form className="inline-form" onSubmit={async e=>{
  e.preventDefault();const f=new FormData(e.currentTarget);
  if(await mutate({type:'requestTransfer',id:String(f.get('source')??''),targetOwner:f.get('owner'),targetDay:f.get('day'),queue:f.get('destination')==='queue',reason:f.get('reason')},'Solicitação registrada. O designer foi avisado na jornada.'))setDraft(false);
 }}><label>Tarefa a remanejar<select name="source" required defaultValue=""><option value="" disabled>Selecione uma tarefa</option>{sources.map(a=><option key={a.id} value={a.id}>{w.people.find(p=>p.id===a.ownerId)?.name} · {date(a.scheduled)} · {taskName(w,a)} · {hours(a.estimate)}</option>)}</select></label>
 <label>Responsável de destino<select name="owner" required defaultValue=""><option value="" disabled>Selecione o responsável</option>{w.people.filter(p=>!isHolding(p)).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
 <DestinationFields/>
 <label>Motivo da mudança<textarea name="reason" required maxLength={1000} rows={2}/></label>
 <button className="btn primary" disabled={busy}>Registrar solicitação e notificar</button></form>}
 {!sources.length&&!requests.some(r=>r.state==='pending')&&<p>Nenhuma tarefa pendente em jornada aberta.</p>}
 {requests.filter(r=>r.state==='pending').map(notice)}
 {requests.some(r=>r.state!=='pending')&&<details><summary>Histórico de remanejamentos</summary>{requests.filter(r=>r.state!=='pending').map(notice)}</details>}
 </section>;
}
function DestinationFields(){
 const [queue,setQueue]=useState(false);
 return <div className="form-grid"><label>Destino<select name="destination" value={queue?'queue':'schedule'} onChange={e=>setQueue(e.target.value==='queue')}><option value="schedule">Agenda de produção</option><option value="queue">Fila de entrada</option></select></label>
 {!queue&&<label>Novo dia de produção<input type="date" name="day" required/></label>}</div>;
}
function RequestRow({w,r,busy,mutate}:Props&{r:TransferRequest}){
 const [selected,setSelected]=useState<string[]>([]);
 const options=r.state==='pending'?w.activities.filter(a=>replacementAvailable(w,a,r)):[];
 const ids=options.filter(a=>selected.includes(a.id)).map(a=>a.id),minutes=options.reduce((n,a)=>n+(ids.includes(a.id)?a.estimate:0),0);
 const person=(id:string)=>[...w.people,...(w.archivedPeople??[])].find(p=>p.id===id)?.name??id;
 return <article className="rc-incident"><small>{states[r.state]} · {stamp(r.at)} · {r.by}</small>
 <h3>{r.label}</h3><p>{person(r.owner)} · {date(r.day)} · {hours(r.minutes)} → {person(r.targetOwner)} · {r.targetDay?date(r.targetDay):'Fila de entrada'}</p>
 <p><b>Motivo</b> · {r.reason}</p>
 {r.state==='pending'?<><fieldset><legend>Tarefas de reposição para {person(r.owner)}</legend>
 <div className="rc-replacements">{options.map(a=><label key={a.id}><input type="checkbox" checked={ids.includes(a.id)} disabled={busy} onChange={e=>setSelected(e.target.checked?[...ids,a.id]:ids.filter(id=>id!==a.id))}/><span>{taskName(w,a)} · {hours(a.estimate)}<small>{a.scheduled?person(a.ownerId)+' · '+date(a.scheduled):'Fila de entrada'}</small></span></label>)}</div>
 {!options.length&&<p>Não há tarefas disponíveis para repor a carga. O suporte pode cadastrar demandas na fila de entrada.</p>}</fieldset>
 <p aria-live="polite">{hours(minutes)} selecionadas de {hours(r.minutes)} a repor.</p>
 <div className="form-footer"><button type="button" className="btn" disabled={busy} onClick={()=>mutate({type:'cancelTransfer',requestId:r.id},'Solicitação cancelada.')}>Cancelar solicitação</button>
 <button type="button" className="btn primary" disabled={busy||minutes<r.minutes} onClick={()=>mutate({type:'applyTransfer',requestId:r.id,replacementIds:ids},'Remanejamento aplicado com a reposição registrada.')}>Aplicar com reposição</button></div></>:<>
 {r.resolvedAt&&<p>{stamp(r.resolvedAt)}{r.resolvedBy?' · '+r.resolvedBy:''}</p>}
 {r.state==='applied'&&<><p>Agenda de origem · {hours(r.before!)} antes → {hours(r.after!)} depois.</p><ul>{r.replacements?.map(a=><li key={a.id}>{a.label} · {hours(a.minutes)}</li>)}</ul></>}
 </>}</article>;
}
