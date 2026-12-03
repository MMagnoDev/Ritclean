'use client';
import {useState,useEffect,useCallback,useRef} from 'react';
import {HardDriveDownload,ExternalLink,RefreshCw,ShieldCheck,AlertCircle,FolderOpen} from 'lucide-react';
import {useLeadership} from './leadership';
import {safeHref} from '../lib/utils';
type Status={folderUrl:string;last:null|{created_at:string;verified_at:string;summary:{projects:number;files:number};receipt:{mode?:string}};schedule:null|{enabled:boolean;cadence:string}};
export function BackupPanel(){
 const {leader,unlock}=useLeadership(),[data,setData]=useState<Status|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[now,setNow]=useState(()=>Date.now());
 const abortRef=useRef<AbortController|null>(null);
 const load=useCallback(async()=>{abortRef.current?.abort();const ac=new AbortController();abortRef.current=ac;setLoading(true);try{const r=await fetch('/api/backups',{cache:'no-store',signal:ac.signal}),d=await r.json() as Status & {error?:string};if(!r.ok)throw new Error(d.error);setData(d);setNow(Date.now());setError('');}catch(e){if(e instanceof DOMException&&e.name==='AbortError')return;setError(e instanceof Error?e.message:'Falha ao consultar backup.');}finally{setLoading(false);}},[]);
 useEffect(()=>{const t=setTimeout(()=>{if(leader)void load();else{abortRef.current?.abort();setData(null);setError('');}},0);return()=>{clearTimeout(t);abortRef.current?.abort();};},[leader,load]);
 const last=data?.last?.receipt.mode==='clients'?data.last:null,late=last&&data?.schedule?.enabled&&now-Date.parse(last.verified_at)>2*60*60*1000;
 return <section className="backup-panel panel"><div className="backup-heading"><span><HardDriveDownload size={24}/></span><div><h2>Arquivo dos clientes no Drive</h2><p>Pacote, etapas, condições combinadas e materiais em uma pasta por cliente.</p></div><span className="backup-private"><ShieldCheck size={14}/>Acesso da liderança</span></div>
 {!leader?<div className="backup-locked"><p>Use o PIN para consultar a última sincronização e acessar as pastas dos clientes.</p><button className="btn primary" onClick={unlock}>Acessar backups com PIN</button></div>:<>
 {error&&<p role="alert" className="form-error">{error}</p>}
 <div className="backup-status-grid"><div><small>ORGANIZAÇÃO</small><strong>Clean e Minimum</strong><span>Anexos na subpasta “cliente”</span></div><div><small>ÚLTIMA SINCRONIZAÇÃO</small><strong>{loading?'Consultando backup…':last?new Date(last.verified_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'Preparando arquivo por cliente'}</strong><span>{last?`${last.summary.projects} projetos · ${last.summary.files} anexos`:'As cópias anteriores continuam preservadas.'}</span></div><div><small>ROTINA AUTOMÁTICA</small><strong>{data?.schedule?.enabled?data.schedule.cadence:'Ainda não ativada'}</strong><span>Novos clientes e anexos entram na próxima execução.</span></div></div>
 {late&&<p className="backup-alert"><AlertCircle size={17}/>Última sincronização há mais de duas horas. Confira a execução do backup.</p>}
 {last&&<p className="backup-verified"><ShieldCheck size={17}/>Fichas e arquivos copiados e conferidos. Arquivos anteriores são preservados.</p>}
 <p className="backup-verified"><FolderOpen size={17}/>Clientes Clean ou Clientes Minimum, nome do cliente, ficha e pastas das etapas.</p>
 <div className="backup-actions">{data&&safeHref(data.folderUrl,'')&&<a className="btn primary" href={safeHref(data.folderUrl)} target="_blank" rel="noreferrer"><ExternalLink size={16}/>Abrir clientes no Drive</a>}<button className="btn" onClick={load}><RefreshCw size={16}/>Atualizar status</button></div>
 <p className="backup-explainer">Sem limite de quantidade de clientes ou anexos no backup e sem exclusão por idade. O espaço disponível na conta do Google Drive continua valendo. A ficha reúne pacote, etapa atual, etapas percorridas, próximas etapas cadastradas, briefing e condições prometidas. Cronômetros, métricas e o histórico de cada movimento não são copiados. Projetos sem empresa definida ficam em Clientes a classificar.</p>
 </>}
 </section>;
}
