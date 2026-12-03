'use client';
import {useEffect,useState} from 'react';
import {type Attachment,validateFile} from '../lib/attachments';
import type {Activity,Project} from '../lib/model';

export function ApprovedLogoField({a,project,disabled,onPending}:{a:Activity;project:Project;disabled:boolean;onPending:(pending:boolean)=>void}){
 const [files,setFiles]=useState<Pick<Attachment,'id'|'name'>[]>([]),[selected,setSelected]=useState(project.approvedLogo?.id??''),[confirmed,setConfirmed]=useState(false),[loading,setLoading]=useState(true),[uploading,setUploading]=useState(false),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 useEffect(()=>{let active=true;const t=setTimeout(()=>{setLoading(true);setError('');fetch(`/api/attachments?projectId=${encodeURIComponent(a.projectId)}&kind=deliverable&activityId=${encodeURIComponent(a.id)}`).then(async r=>{const d=await r.json() as {error?:string;files:Attachment[]};if(!r.ok)throw new Error(d.error);if(active)setFiles(d.files);}).catch(e=>{if(active)setError(e.message||'Não foi possível carregar os arquivos.');}).finally(()=>{if(active)setLoading(false);});},0);return()=>{active=false;clearTimeout(t);};},[a.id,a.projectId,attempt]);
 useEffect(()=>{onPending(loading||uploading||!!error);return()=>onPending(false);},[loading,uploading,error,onPending]);
 const options=[...(project.approvedLogo&&!files.some(f=>f.id===project.approvedLogo!.id)?[project.approvedLogo]:[]),...files];
 return <fieldset className="approved-logo-field" disabled={disabled||uploading||loading}>
  <legend>Logo aprovado pelo cliente · obrigatório</legend>
  <p>Selecione o arquivo exato aprovado ou anexe uma nova versão. A confirmação é exigida em cada troca de etapa e na finalização.</p>
  {loading&&<p role="status">Carregando arquivos…</p>}
  {error&&<p role="alert">{error} <button type="button" className="text-btn" onClick={()=>setAttempt(n=>n+1)}>Tentar novamente</button></p>}
  <label>Arquivo do logo aprovado<select name="approvedLogoId" value={selected} onChange={e=>{setSelected(e.target.value);setConfirmed(false);}} required><option value="">Selecione o logo</option>{options.map(f=><option key={f.id} value={f.id}>{f.name}{f.id===project.approvedLogo?.id?' · última confirmação':''}</option>)}</select></label>
  {selected&&<a className="text-btn" href={'/api/attachments/'+encodeURIComponent(selected)} target="_blank" rel="noreferrer">Baixar e conferir o logo selecionado</a>}
  <label>{uploading?'Anexando logo…':'Anexar logo aprovado (até 50 MB)'}<input type="file" onChange={async e=>{
   const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(!file)return;setUploading(true);setError('');setConfirmed(false);
   try{validateFile(file.size,file.name);const form=new FormData();form.set('projectId',a.projectId);form.set('activityId',a.id);form.set('kind','deliverable');form.set('uploadId',crypto.randomUUID());form.set('file',file);const r=await fetch('/api/attachments',{method:'POST',body:form});const d=await r.json() as {error?:string;file:Attachment};if(!r.ok)throw new Error(d.error);setFiles(fs=>[d.file,...fs.filter(f=>f.id!==d.file.id)]);setSelected(d.file.id);}catch(e){setError(e instanceof Error?e.message:'Não foi possível anexar o logo.');}finally{setUploading(false);}
  }}/></label>
  <label className="logo-confirmation"><input name="logoApprovedConfirmed" type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} required/>Confirmo que este arquivo é o logo aprovado pelo cliente.</label>
  <p className="field-help">O arquivo permanece nos anexos da etapa e pode ser reutilizado nas próximas. Um arquivo anexado sem esta confirmação não libera a troca.</p>
 </fieldset>;
}
