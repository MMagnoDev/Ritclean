'use client';
import {CollapsibleWorkCard} from './collapsible-work-card';
import {LEADERS} from '../lib/scoped-permissions';
import {compareActivityPriority,projectPriority} from '../lib/activity-ordering';
import {useState} from 'react';
import {ArrowRight,FolderClock,Trash2} from 'lucide-react';
import {isClosed,isHolding,type Workspace,type Person,type Command,STATUS,activityLabel} from '../lib/model';

export function HoldingQueue({w,person,open}:{w:Workspace;person:Person;open:(id:string,tab?:string)=>void}){
 const assigned=w.activities.filter(a=>a.ownerId===person.id);
 const projects=w.projects.filter(p=>assigned.some(a=>a.projectId===p.id)).sort((a,b)=>projectPriority(b.id,assigned)-projectPriority(a.id,assigned));
 return <section className="holding-queue"><div className="holding-heading"><FolderClock size={25}/><div><h2>{person.name} · projetos em espera</h2><p>Setor sem produção ou metas. A liderança cadastra os projetos aqui e escolhe o designer quando for distribuir.</p></div><span>{projects.length} projetos</span></div>
  <div className="projects-grid">{projects.map(p=>{const tasks=assigned.filter(a=>a.projectId===p.id).sort(compareActivityPriority),a=tasks.find(a=>!isClosed(a))??tasks.at(-1)!;return <CollapsibleWorkCard key={a.id} a={a} p={p}><article className={'project-card project-page-'+p.agency.toLowerCase()} key={p.id}><span className="eyebrow">{p.agency}</span><h3>{p.name}</h3><p>{activityLabel(a)} · {STATUS[a.status]}</p><button className="btn" onClick={()=>open(a.id,'move')}>Designar colaborador <ArrowRight size={14}/></button><button className="text-btn" onClick={()=>open(a.id)}>Abrir projeto e arquivos</button></article></CollapsibleWorkCard>;})}</div>
  {!projects.length&&<p className="holding-empty">Nenhum projeto em espera. Use Nova atividade e selecione este setor como responsável.</p>}
 </section>;
}

export function RemovePerson({p,w,mutate,busy}:{p:Person;w:Workspace;mutate:(c:Command,message?:string)=>Promise<boolean>;busy:boolean}){
 const [expanded,setExpanded]=useState(false);
 const projects=w.projects.filter(project=>w.activities.some(a=>a.projectId===project.id&&a.ownerId===p.id));
 const unknown=projects.filter(project=>!['Clean','Minimum'].includes(project.agency));
 if(isHolding(p))return null;
 return <div className="person-removal"><button className="text-btn" onClick={()=>setExpanded(!expanded)}><Trash2 size={12}/>{expanded?'Cancelar exclusão':'Excluir colaborador'}</button>{expanded&&<form onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);if(await mutate({type:'removePerson',id:p.id,confirmedName:f.get('confirmedName'),performedBy:f.get('performedBy'),pin:f.get('pin')},'Colaborador removido. Projetos encaminhados aos setores Clean e Minimum; histórico preservado.'))setExpanded(false);}}>
 <p>As responsabilidades de {p.name} serão transferidas automaticamente: <b>{projects.filter(p=>p.agency==='Clean').length} projetos para Clean</b> e <b>{projects.filter(p=>p.agency==='Minimum').length} para Minimum</b>. Atividades em execução serão pausadas. Arquivos e histórico permanecem disponíveis.</p>
 {unknown.length>0&&<p className="form-error">Antes de continuar, defina a empresa destes projetos: {unknown.map(p=>p.name).join(', ')}.</p>}
 <label>Digite {p.name} para confirmar<input name="confirmedName" required autoComplete="off"/></label>
 <button className="btn" disabled={busy||unknown.length>0}>Confirmar exclusão e transferir projetos</button>
 </form>}</div>;
}
