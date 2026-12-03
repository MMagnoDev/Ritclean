'use client';
import {useId,useRef,useState} from 'react';
import {Pencil,ShieldCheck} from 'lucide-react';
import {useLeadership} from './leadership';
import {LEADERS} from '../lib/scoped-permissions';
import type {Command,Project} from '../lib/model';

export function ProjectNameEditor({project,mutate,busy}:{project:Project;mutate:(c:Command,m?:string)=>Promise<boolean>;busy:boolean}){
 const {leader}=useLeadership(),id=useId(),trigger=useRef<HTMLButtonElement>(null);
 const [editing,setEditing]=useState(false),[original,setOriginal]=useState(''),[name,setName]=useState(''),[saving,setSaving]=useState(false);
 const close=()=>{setEditing(false);trigger.current?.focus();};
 if(!leader)return null;
 return <section className="project-name-editor" aria-label="Nome do cliente">
  <button ref={trigger} type="button" className="btn" aria-expanded={editing} aria-controls={id} disabled={busy||saving} onClick={()=>{if(editing)close();else{setOriginal(project.name);setName(project.name);setEditing(true);}}}><Pencil size={14}/>{editing?'Cancelar edição do nome':'Editar nome'}</button>
  {editing&&<form id={id} className="project-name-form" onSubmit={async e=>{
   e.preventDefault();if(saving||busy||original!==project.name)return;
   const form=e.currentTarget,f=new FormData(form),pin=f.get('pin');
   (form.elements.namedItem('pin') as HTMLInputElement).value='';setSaving(true);
   try{if(await mutate({type:'renameProject',id:project.id,previousName:original,name,performedBy:f.get('performedBy'),pin},'Nome atualizado. Dados e histórico do cliente preservados.'))close();}finally{setSaving(false);}
  }}>
   <p>Nome atual: <strong>{original}</strong></p>
   <label>Novo nome do cliente<input value={name} onChange={e=>setName(e.target.value)} required maxLength={90} autoFocus disabled={busy||saving}/></label>
   <p className="field-help">Anexos, etapas, prazos e registros anteriores são preservados.</p>
   {original!==project.name&&<p role="alert">O nome mudou em outra janela. Cancele e abra a edição novamente.</p>}
   <button className="btn primary" disabled={busy||saving||!name.trim()||name.trim()===original||original!==project.name}><ShieldCheck size={15}/>{saving?'Salvando…':'Confirmar alteração do nome'}</button>
  </form>}
  {!!project.nameChanges?.length&&<details className="project-name-history"><summary>Alterações de nome ({project.nameChanges.length})</summary><ul>{project.nameChanges.slice().reverse().map((c,i)=><li key={c.at+'-'+i}><strong>{c.from}</strong> → <strong>{c.to}</strong><br/><small>{c.by} · {new Date(c.at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}</small></li>)}</ul></details>}
 </section>;
}
