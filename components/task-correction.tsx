'use client';
import {useState} from 'react';
import {activityLabel,businessDate,dateKey,isClosed,isHolding,personName,type Activity,type Command,type Workspace} from '../lib/model';

type Props={w:Workspace;busy:boolean;mutate:(c:Command,message?:string)=>Promise<boolean>};
export function CorrectionForm({w,busy,mutate,source,day,done}:Props&{source?:Activity;day?:string;done:()=>void}){
 const [id,setId]=useState(source?.id??'');
 const original=w.activities.find(a=>a.id===id);
 const people=w.people.filter(p=>!isHolding(p));
 const baseDay=day&&day>=dateKey()?day:dateKey();
 const suggestedDay=[0,6].includes(new Date(baseDay+'T12:00Z').getUTCDay())?businessDate(baseDay):baseDay;
 const designer=original?.deliveries?.at(-1)?.readyBy??original?.ownerId;
 return <form className="modal-form" onSubmit={async e=>{
   e.preventDefault();const data=new FormData(e.currentTarget);
   if(await mutate({type:'scheduleCorrection',id,ownerId:data.get('ownerId'),scheduled:data.get('scheduled'),instructions:data.get('instructions')},'Correção incluída na agenda do designer.'))done();
 }}>
   {!source&&<label>Tarefa original<select required value={id} onChange={e=>setId(e.target.value)}><option value="">Selecione o cliente e a tarefa</option>{w.activities.filter(a=>!a.deleted&&!a.correction).map(a=><option key={a.id} value={a.id}>{w.projects.find(p=>p.id===a.projectId)?.name} · {activityLabel(a)} · {personName(w,a.ownerId)}</option>)}</select></label>}
   <div className="form-grid"><label>Designer responsável<select key={id} name="ownerId" defaultValue={people.some(p=>p.id===designer)?designer:''} required><option value="">Selecione</option>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
   <label>Dia da correção<input type="date" name="scheduled" defaultValue={suggestedDay} min={dateKey()} required/></label></div>
   <label>O que precisa ser corrigido?<textarea name="instructions" rows={3} maxLength={2000} required placeholder="Identifique o item e descreva o ajuste para o designer."/></label>
   <p className="field-help">O cronômetro registra o retrabalho. A correção vale 0 min para a meta diária planejada e para a produção entregue.</p>
   <button className="btn primary" disabled={busy||!id}>Agendar correção</button>
 </form>;
}
export function CardCorrections({a,w,mutate,busy,open}:Props&{a:Activity;open:(id:string)=>void}){
 const [editing,setEditing]=useState(false);
 if(a.correction)return <section className="service-summary"><h3>{isClosed(a)?'Correção concluída':'Correção de tarefa'}</h3><p style={{whiteSpace:'pre-wrap'}}>{a.correction.instructions}</p>{w.activities.some(t=>t.id===a.correction!.sourceId)&&<button className="text-btn" onClick={()=>open(a.correction!.sourceId)}>Abrir tarefa original · {a.correction.item}</button>}</section>;
 const list=w.activities.filter(t=>!t.deleted&&t.correction?.sourceId===a.id);
 return <section className="move-control"><button className="btn" aria-expanded={editing} onClick={()=>setEditing(!editing)}>{editing?'Cancelar correção':'Corrigir tarefa'}</button>
   {editing&&<CorrectionForm w={w} source={a} busy={busy} mutate={mutate} done={()=>setEditing(false)}/>}
   {list.map(t=><p key={t.id}><button className="text-btn" onClick={()=>open(t.id)}>Ver correção · {personName(w,t.ownerId)} · {t.scheduled.split('-').reverse().join('/')} · {isClosed(t)?'concluída':'pendente'}</button></p>)}
 </section>;
}
