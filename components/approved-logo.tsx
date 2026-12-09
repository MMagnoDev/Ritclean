'use client';
import {useEffect,useState} from 'react';
import {type Attachment,validateFile} from '../lib/attachments';
import type {Activity,Project} from '../lib/model';

export function ApprovedLogoField({a,project,disabled,onPending}:{a:Activity;project:Project;disabled:boolean;onPending:(pending:boolean)=>void}){
 const [files,setFiles]=useState<Pick<Attachment,'id'|'name'>[]>([]);
 const [selected,setSelected]=useState(project.approvedLogo?.url||project.approvedLogo?.notApplicable?'':project.approvedLogo?.id??'');
 const [link,setLink]=useState(project.approvedLogo?.url??'');
 const [notApplicable,setNotApplicable]=useState(!!project.approvedLogo?.notApplicable);
 const [confirmed,setConfirmed]=useState(false);
 const [loading,setLoading]=useState(true);
 const [uploading,setUploading]=useState(false);
 const [error,setError]=useState('');
 const [attempt,setAttempt]=useState(0);

 useEffect(()=>{
  let active=true;
  const t=setTimeout(()=>{
   setLoading(true);setError('');
   fetch(`/api/attachments?projectId=${encodeURIComponent(a.projectId)}&kind=deliverable&activityId=${encodeURIComponent(a.id)}`)
    .then(async r=>{const d=await r.json().catch(()=>({})) as {error?:string;files?:Attachment[]};if(!r.ok)throw new Error(d.error||'Não foi possível carregar os arquivos.');if(active)setFiles(d.files??[]);})
    .catch(e=>{if(active)setError(e instanceof Error?e.message:'Não foi possível carregar os arquivos.');})
    .finally(()=>{if(active)setLoading(false);});
  },0);
  return()=>{active=false;clearTimeout(t);};
 },[a.id,a.projectId,attempt]);

 useEffect(()=>{onPending(loading||uploading);return()=>onPending(false);},[loading,uploading,onPending]);

 const options=[...(project.approvedLogo&&!project.approvedLogo.url&&!project.approvedLogo.notApplicable&&!files.some(f=>f.id===project.approvedLogo!.id)?[project.approvedLogo]:[]),...files];
 const hasProof=notApplicable||!!link.trim()||!!selected;

 return <fieldset className="approved-logo-field" disabled={disabled||uploading||loading}>
  <legend>Logo aprovado pelo cliente · obrigatório</legend>
  <p>Informe o link do Google Drive do logo aprovado, selecione um arquivo já salvo ou marque &ldquo;Não se aplica&rdquo;.</p>
  {loading&&<p role="status">Carregando arquivos…</p>}
  {error&&<p role="alert">{error} <button type="button" className="text-btn" onClick={()=>setAttempt(n=>n+1)}>Tentar novamente</button></p>}
  <label>Link do Google Drive (recomendado · não gasta dados)
   <input name="approvedLogoLink" type="url" value={link} disabled={notApplicable} onChange={e=>{setLink(e.target.value);if(e.target.value){setNotApplicable(false);setSelected('');}setConfirmed(false);}} placeholder="https://drive.google.com/..."/>
  </label>
  <input type="hidden" name="approvedLogoNotApplicable" value={notApplicable?'on':''}/>
  <button type="button" className={'btn '+(notApplicable?'dark':'')} onClick={()=>{const next=!notApplicable;setNotApplicable(next);if(next){setLink('');setSelected('');}setConfirmed(false);}}>{notApplicable?'✓ Não se aplica (selecionado)':'Não se aplica'}</button>
  {options.length>0&&<label>Ou selecione um arquivo já anexado<select name="approvedLogoId" value={selected} disabled={notApplicable} onChange={e=>{setSelected(e.target.value);if(e.target.value){setLink('');setNotApplicable(false);}setConfirmed(false);}}><option value="">Selecione o logo</option>{options.map(f=><option key={f.id} value={f.id}>{f.name}{f.id===project.approvedLogo?.id?' · última confirmação':''}</option>)}</select></label>}
  {selected&&<a className="text-btn" href={'/api/attachments/'+encodeURIComponent(selected)} target="_blank" rel="noreferrer">Baixar e conferir o logo selecionado</a>}
  <details><summary style={{cursor:'pointer',fontSize:'13px'}}>Ou anexar arquivo pequeno direto (até 4 MB)</summary>
   <label style={{marginTop:'8px'}}>{uploading?'Anexando logo…':'Anexar logo aprovado (até 4 MB)'}<input type="file" onChange={async e=>{
    const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(!file)return;setUploading(true);setError('');setConfirmed(false);
    try{
     if(file.size>4*1024*1024)throw new Error('Arquivo acima de 4 MB. Suba no Google Drive e cole o link acima.');
     validateFile(file.size,file.name);
     const form=new FormData();form.set('projectId',a.projectId);form.set('activityId',a.id);form.set('kind','deliverable');form.set('uploadId',crypto.randomUUID());form.set('file',file);
     const r=await fetch('/api/attachments',{method:'POST',body:form});
     if(r.status===413)throw new Error('Arquivo muito grande para envio direto. Suba no Google Drive e cole o link acima.');
     const d=await r.json().catch(()=>({})) as {error?:string;file?:Attachment};
     if(!r.ok||!d.file)throw new Error(d.error||'Não foi possível anexar o logo.');
     setFiles(fs=>[d.file!,...fs.filter(f=>f.id!==d.file!.id)]);setSelected(d.file.id);setLink('');setNotApplicable(false);
    }catch(e){setError(e instanceof Error?e.message:'Não foi possível anexar o logo.');}finally{setUploading(false);}
   }}/></label>
  </details>
  <label className="logo-confirmation"><input name="logoApprovedConfirmed" type="checkbox" checked={confirmed} disabled={!hasProof} onChange={e=>setConfirmed(e.target.checked)} required/>Confirmo que o logo aprovado pelo cliente foi informado (ou não se aplica).</label>
  <p className="field-help">Usar o link do Google Drive evita consumo de dados e bloqueios de tamanho de arquivo.</p>
 </fieldset>;
}
