'use client';
import { useState } from 'react';
import { ArrowRight, Bell, CheckCircle2, ExternalLink, Inbox, Link2, RotateCcw, Send, LockKeyhole } from 'lucide-react';
import { personName,STAGES, awaitingPlan, inProduction, revisions, movementSummary, isClosed, type Activity, type Command, type Workspace } from '../lib/model';
import { MoveForm } from './move-card';
import { destinationLabel } from '../lib/movement';
type Mutate=(c:Command,message?:string)=>Promise<boolean>;
function day(key:string){return new Date(key+'T12:00:00Z').toLocaleDateString('pt-BR',{timeZone:'UTC'});}
function stamp(at?:string){return at?new Date(at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'—';}
export function DeliveryActions({a,w,mutate,busy,plan,configure,open}:{files?:()=>void;a:Activity;w:Workspace;mutate:Mutate;busy:boolean;plan:()=>void;configure:()=>void;open:(id:string)=>void}){
 const [expanded,setExpanded]=useState(false);
 const [link,setLink]=useState(a.completionLink??'');
 const [notApplicable,setNotApplicable]=useState(!!a.completionLinkNotApplicable);
 const delivery=a.deliveries?.at(-1);
 const savedLink=a.completionLink??delivery?.deliveryLink;
 const savedNA=a.completionLinkNotApplicable??delivery?.deliveryLinkNotApplicable;
 const readyPayload=notApplicable?{deliveryLinkNotApplicable:true}:{deliveryLink:link.trim()};
 const canConclude=notApplicable||!!link.trim();
 const linkForm=<div className="completion-link-box" style={{display:'grid',gap:'8px',marginBottom:'8px'}}>
  <label style={{display:'grid',gap:'4px'}}>
   <span><Link2 size={14} style={{verticalAlign:'middle',marginRight:'4px'}}/>Link do Google Drive (entrega)</span>
   <input type="url" value={link} disabled={busy||notApplicable} onChange={e=>{setLink(e.target.value);if(e.target.value)setNotApplicable(false);}} placeholder="https://drive.google.com/..." />
  </label>
  <button type="button" className={'btn '+(notApplicable?'dark':'')} disabled={busy} onClick={()=>{const next=!notApplicable;setNotApplicable(next);if(next)setLink('');}}>{notApplicable?'✓ Não se aplica (selecionado)':'Não se aplica'}</button>
 </div>;
 if(a.correction)return !inProduction(a)?null:<div className="delivery-actions"><p>Informe o link do Google Drive com o item corrigido ou marque &ldquo;Não se aplica&rdquo; para concluir a correção.</p>{linkForm}<button className="btn primary full" disabled={busy||!canConclude} onClick={()=>mutate({type:'ready',id:a.id,...readyPayload},'Correção concluída e registrada no histórico.')}><CheckCircle2 size={17}/>Concluir correção</button></div>;
 if(awaitingPlan(a))return <div className="flow-notice"><Inbox size={20}/><div><strong>{a.status==='changes'?'Alteração aguardando programação.':'Esta atividade aguarda programação.'}</strong><p>Escolha o dia de produção na agenda do colaborador.</p><button className="btn" onClick={plan}>Programar produção <ArrowRight size={15}/></button></div></div>;
 if(inProduction(a))return <div className="delivery-actions"><p>Suba os arquivos no Google Drive e informe o link abaixo, ou clique em &ldquo;Não se aplica&rdquo; para concluir.</p>{linkForm}<button className="btn primary full" disabled={busy||!canConclude} onClick={()=>mutate({type:'ready',id:a.id,...readyPayload},'Trabalho concluído. O card está em Material pronto para o suporte.')}><CheckCircle2 size={17}/>Concluir trabalho</button><p className="field-help">Concluir encaminha para Material pronto. Outros destinos são definidos pelo suporte em Mover.</p></div>;
 if(isClosed(a))return null;
 return <div className="delivery-actions"><div className="flow-notice">{a.status==='ready'?<Bell size={20}/>:<Send size={20}/>}<div><strong>{a.status==='ready'?'Material pronto para o suporte':'Material enviado · aguardando retorno'}</strong><p>{a.status==='ready'?`Concluído em ${stamp(delivery?.readyAt)}. Confira o link antes de enviar.`:delivery?.sentAt?`${stamp(delivery.sentAt)} · envio registrado por ${delivery.sentBy}`:'Use Mover para registrar o retorno e escolher o destino.'}</p>{savedLink?<p><a href={savedLink} target="_blank" rel="noopener noreferrer" className="text-btn"><ExternalLink size={13}/> Abrir entrega no Google Drive</a></p>:savedNA?<p className="muted">Entrega: Não se aplica</p>:null}</div></div><button className="btn primary full" disabled={busy} aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}><LockKeyhole size={16}/>{expanded?'Fechar movimentação':a.status==='ready'?'Registrar envio':'Próxima etapa · mover'}</button>{expanded&&<MoveForm a={a} w={w} mutate={mutate} busy={busy} configure={configure} open={open} done={()=>setExpanded(false)} initialDestination={a.status==='ready'?'review':''}/>}</div>;
}

export function MaterialResult({a,w}:{a:Activity;w:Workspace}){
 const last=a.decisions.at(-1);if(!last)return null;
 const dest=last.destination;
 return <div className={'material-result '+last.type}><div>{last.type==='approved'?<CheckCircle2 size={18}/>:<RotateCcw size={18}/>}<strong>{last.type==='approved'?'Material aprovado':'Material reprovado · alteração '+revisions(a)}</strong><time>{stamp(last.at)}</time></div>{last.type==='changes'&&<p>{last.feedback}</p>}{dest&&<p><b>Destino registrado:</b> {destinationLabel(dest)} {['stage','revision','resend'].includes(dest.kind)&&<>· {personName(w,dest.ownerId??'')} · {dest.scheduled?'produção em '+day(dest.scheduled):'fila de entrada'} · prazo {day(dest.due)}</>}</p>}{last.type==='changes'&&(a.status==='ready'||a.status==='review')&&<small>Resultado da rodada anterior. O envio atual terá uma nova avaliação.</small>}</div>;
}

export function MovementMetrics({activities,month,w,person}:{activities:Activity[];month:string;w:Workspace;person:string}){
 const rows=movementSummary(activities,month,(w.movements||[]).filter(m=>person==='all'||m.from.ownerId===person)),total=rows.reduce((n,r)=>n+r.approved+r.changes+r.moved,0);
 return <section className="panel metrics-table-panel"><div className="panel-heading"><div><h2>Para onde os materiais foram</h2><p>Destinos registrados pelo suporte no mês, com ou sem avaliação do cliente.</p></div><span className="subtle-pill">{total} movimentações</span></div>{rows.length?<div className="table-wrap borderless"><table><thead><tr><th>Destino</th><th>Após aprovação</th><th>Para alteração</th><th>Movimentação interna</th><th>Total</th></tr></thead><tbody>{rows.map(r=><tr key={r.key}><td><strong>{r.label}</strong></td><td>{r.approved}</td><td>{r.changes}</td><td>{r.moved}</td><td>{r.approved+r.changes+r.moved}</td></tr>)}</tbody></table></div>:<p className="field-help movement-empty">As movimentações confirmadas com PIN aparecerão aqui.</p>}<p className="field-help movement-note">Movimentações internas não contam como aprovação ou reprovação. Uma etapa pode receber várias rodadas de alteração; a aprovação de primeira continua sendo calculada uma única vez por etapa.{rows.some(r=>r.key==='unrecorded')?' Registros antigos sem destino detalhado aparecem em “Destino não registrado”.':''}</p></section>;
}
