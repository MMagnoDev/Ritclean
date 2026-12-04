'use client';
import {usePermissions} from './pin-center';
import { useCallback, useEffect, useRef, useState } from 'react';
import { UploadCloud, FileText, File, Download, LoaderCircle, CheckCircle2, AlertCircle, FolderOpen, Save, Paperclip } from 'lucide-react';
import {useLeadership} from './leadership';
import {LEADERS} from '../lib/scoped-permissions';
import { STAGES, type Activity, type Command, type Project, type Workspace } from '../lib/model';
import { MAX_FILE_SIZE, fileSize, type Attachment } from '../lib/attachments';
type Mutate = (c:Command,message?:string)=>Promise<boolean>;

export function BriefingPanel({project,mutate,busy}:{project:Project;mutate:Mutate;busy:boolean}) {
  const {leader,unlock}=useLeadership();
  const [text,setText]=useState(project.briefing||'');
  const prevBriefing=useRef(project.briefing||'');
  useEffect(()=>{
    const next=project.briefing||'';
    if(next!==prevBriefing.current){
      if(text===prevBriefing.current)setText(next);
      prevBriefing.current=next;
    }
  },[project.briefing,text]);
  const dirty=text!==(project.briefing||'');
  return <div className="client-content"><div className="client-section-heading"><span className="client-section-icon"><FileText size={20}/></span><div><h3>Briefing do cliente</h3><p>Um ponto de partida para todas as etapas.</p></div></div><form className="briefing-form" onSubmit={async e=>{e.preventDefault();await mutate({type:'briefing',id:project.id,text},'Briefing do cliente salvo.');}}><label htmlFor="client-briefing">Informações e orientações</label><textarea id="client-briefing" readOnly={!leader} maxLength={30000} rows={7} value={text} onChange={e=>setText(e.target.value)} placeholder="Objetivos da marca, público, referências, preferências e tudo o que o time precisa saber…"/><div className="briefing-save"><span>{dirty?'Alterações ainda não salvas':project.briefingUpdatedAt?'Salvo em '+new Date(project.briefingUpdatedAt).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'Você também pode anexar o briefing abaixo.'}</span><button type={leader?"submit":"button"} onClick={()=>{if(!leader)unlock();}} className="btn" disabled={busy||(leader&&!dirty)}><Save size={14}/>{busy?'Salvando…':leader?'Salvar briefing':'Solicitar permissão'}</button></div></form><FileAttachments key={project.id+'-briefing'} projectId={project.id} kind="briefing"/></div>;
}

export function StageFilesPanel({project,activity,w}:{project:Project;activity:Activity;w:Workspace}) {
  const [selected,setSelected]=useState(activity.id);
  const activities=w.activities.filter(a=>a.projectId===project.id);
  const current=activities.find(a=>a.id===selected)||activity;
  return <div className="client-content"><div className="client-section-heading"><span className="client-section-icon"><FolderOpen size={20}/></span><div><h3>Arquivos do projeto</h3><p>Anexe o material desenvolvido na etapa correspondente. Pelo menos um arquivo é obrigatório para concluir.</p></div></div><label className="stage-file-label" htmlFor="files-stage">Etapa dos arquivos</label><select id="files-stage" value={current.id} onChange={e=>setSelected(e.target.value)}>{project.stages.map(stage=>{const a=activities.find(a=>a.stage===stage);return <option key={stage} value={a?.id||'pending-'+stage} disabled={!a}>{STAGES[stage]}{!a?' · ainda não iniciada':''}</option>;})}</select><div className="stage-file-info"><span className={'stage-label stage-'+current.stage}>{STAGES[current.stage]}</span><p>Os arquivos permanecem nesta etapa quando o projeto avança. Cada novo envio é guardado separadamente.</p></div><FileAttachments key={current.id} projectId={project.id} activityId={current.id} kind="deliverable"/></div>;
}

function FileAttachments({projectId,activityId,kind}:{projectId:string;activityId?:string;kind:'briefing'|'deliverable'}) {
  const {leader,unlock}=useLeadership();
  const {permissions,enable}=usePermissions();
  const [remove,setRemove]=useState<Attachment|null>(null);
  const [files,setFiles]=useState<Attachment[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[uploading,setUploading]=useState(false),[current,setCurrent]=useState(''),[notice,setNotice]=useState(''),[failures,setFailures]=useState<string[]>([]),[dragging,setDragging]=useState(false);
  const input=useRef<HTMLInputElement>(null),lock=useRef(false),abortRef=useRef<AbortController|null>(null);
  const load=useCallback(async()=>{abortRef.current?.abort();const ac=new AbortController();abortRef.current=ac;setLoading(true);try{const q=new URLSearchParams({projectId,kind});if(activityId)q.set('activityId',activityId);const r=await fetch('/api/attachments?'+q,{cache:'no-store',signal:ac.signal}),d=await r.json() as {files?:Attachment[];error?:string};if(!r.ok)throw new Error(d.error||'Não foi possível carregar os anexos.');setFiles(d.files||[]);setError('');}catch(e){if(e instanceof DOMException&&e.name==='AbortError')return;setError(e instanceof Error?e.message:'Falha ao carregar arquivos.');}finally{setLoading(false);}},[projectId,activityId,kind]);
  useEffect(()=>{const t=setTimeout(()=>{void load();},0);return()=>{clearTimeout(t);abortRef.current?.abort();};},[load]);
  const upload=async(list:FileList|File[])=>{
    if(kind==='briefing'&&!leader&&!await unlock())return;
    const selected=Array.from(list);if(lock.current||!selected.length)return;
    if(selected.length>20){setFailures(['Selecione até 20 arquivos por envio.']);return;}
    lock.current=true;setUploading(true);setNotice('');setFailures([]);let count=0;const failed:string[]=[];
    for(const file of selected){
      if(!file.size){failed.push(file.name+': arquivo vazio.');continue;}
      if(file.size>MAX_FILE_SIZE){failed.push(file.name+': o limite é 50 MB por arquivo.');continue;}
      setCurrent(file.name);
      try { const form=new FormData();form.append('projectId',projectId);form.append('kind',kind);if(activityId)form.append('activityId',activityId);form.append('uploadId',crypto.randomUUID());form.append('file',file);const r=await fetch('/api/attachments',{method:'POST',body:form});const d=await r.json() as {error?:string};if(!r.ok)throw new Error(d.error||'Não foi possível enviar.');count++; }
      catch(e){failed.push(file.name+': '+(e instanceof Error?e.message:'Falha no envio.'));}
    }
    setCurrent('');setUploading(false);lock.current=false;setFailures(failed);if(count)setNotice(count===1?'Arquivo anexado com sucesso.':`${count} arquivos anexados com sucesso.`);await load();
  };
  return <section className="files-section">{remove&&<form className="inline-form" onSubmit={async e=>{e.preventDefault();setError('');const r=await fetch('/api/attachments/'+encodeURIComponent(remove.id),{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({})}),d=await r.json() as {error?:string};if(!r.ok){setError(d.error??'Não foi possível excluir.');return;}setRemove(null);await load();}}><strong>Excluir {remove.name}?</strong><p>O arquivo será retirado do card. Cópias já salvas no backup serão preservadas.</p><button className="btn" type="submit">Confirmar exclusão</button><button className="text-btn" type="button" onClick={()=>setRemove(null)}>Cancelar</button></form>}<div className="files-heading"><h3><Paperclip size={14}/>{kind==='briefing'?'Anexos do briefing':'Arquivos desta etapa'}</h3><span>{files.length} {files.length===1?'arquivo':'arquivos'}</span></div><input ref={input} className="sr-only" aria-label={kind==='briefing'?'Selecionar anexos do briefing':'Selecionar arquivos da etapa'} type="file" multiple disabled={uploading} onChange={e=>{if(e.target.files)upload(e.target.files);e.target.value='';}}/><button type="button" className={'upload-zone'+(dragging?' dragging':'')} disabled={uploading} onClick={()=>input.current?.click()} onDragOver={e=>{e.preventDefault();setDragging(true);}} onDragLeave={()=>setDragging(false)} onDrop={e=>{e.preventDefault();setDragging(false);upload(e.dataTransfer.files);}}>{uploading?<LoaderCircle size={25} className="spin"/>:<UploadCloud size={26}/>}<strong>{uploading?'Enviando arquivo…':'Arraste os arquivos ou clique para anexar'}</strong><span>{uploading?current:'PDF, documentos, imagens, vetores e ZIP · até 50 MB por arquivo'}</span></button>{uploading&&<p className="upload-tip">Mantenha esta janela aberta até o envio terminar.</p>}{notice&&<div role="status" className="file-notice"><CheckCircle2 size={15}/>{notice}</div>}{failures.length>0&&<div role="alert" className="file-failures">{failures.map((f,i)=><p key={i}><AlertCircle size={14}/>{f}</p>)}</div>}{error?<div role="alert" className="files-error"><AlertCircle size={17}/><span>{error}</span><button type="button" className="text-btn" onClick={load}>Tentar novamente</button></div>:loading?<div className="files-loading"><LoaderCircle size={16} className="spin"/>Carregando arquivos…</div>:files.length?<div className="attachment-list">{files.map(f=><div className="attachment-row" key={f.id}><span className="attachment-icon">{f.name.toLowerCase().endsWith('.pdf')?<FileText size={21}/>:<File size={21}/>}<em>{f.name.includes('.')?f.name.split('.').at(-1)!.slice(0,5).toUpperCase():'FILE'}</em></span><div className="attachment-text"><strong title={f.name}>{f.name}</strong><span>{fileSize(f.size)} <i/> {new Date(f.created_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})}</span></div><a href={'/api/attachments/'+encodeURIComponent(f.id)} download={f.name} className="attachment-download" aria-label={'Baixar '+f.name} title={'Baixar '+f.name}><Download size={17}/></a><button type="button" className="btn" disabled={uploading} onClick={()=>setRemove(f)} aria-label={'Excluir '+f.name}>Excluir</button></div>)}</div>:<div className="files-empty"><FolderOpen size={23}/><strong>{kind==='briefing'?'O briefing começa aqui.':'Espaço pronto para a primeira entrega.'}</strong><p>{kind==='briefing'?'Anexe o briefing e as referências do cliente.':'Anexe prévias, arquivos editáveis e versões finais desta etapa.'}</p></div>}</section>;
}
