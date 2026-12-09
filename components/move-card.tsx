'use client';
import {requiresCompletionFile} from '../lib/attachments';
import {ApprovedLogoField} from './approved-logo';
import {requiresApprovedLogo} from '../lib/approved-logo';
import {CustomProcessFields,ProductionEstimate} from './production-estimate';
import {ServiceOptions,ServiceFields,OTHER_STAGES} from './service-catalog';
import {SERVICES,servicePlan,selectedArts,type ArtSelection} from '../lib/catalog';
import {useState} from 'react';
import {ArrowRight,LockKeyhole,MoveRight,X} from 'lucide-react';
import {CUSTOM_PROCESS_STAGE,manualEstimateStage,STAGES,activityLabel,shiftDate,businessDate,dateKey,revisionLabel,stageDefaults,type Activity,type Command,type Workspace} from '../lib/model';
import {destinationLabel,moveDestinationActivity,parseDestination} from '../lib/movement';
type Mutate=(c:Command,message?:string)=>Promise<boolean>;
type Props={a:Activity;w:Workspace;mutate:Mutate;busy:boolean;configure:()=>void;open:(id:string)=>void};
export function MoveControl(props:Props){
 const [expanded,setExpanded]=useState(false);
 return <section className="move-control"><button className="btn move-trigger" aria-expanded={expanded} disabled={props.busy} onClick={()=>setExpanded(!expanded)}>{expanded?<X size={16}/>:<MoveRight size={16}/>} {expanded?'Cancelar movimentação':'Mover'}<LockKeyhole size={13}/></button>{expanded&&<MoveForm {...props} done={()=>setExpanded(false)}/>}</section>;
}
export function MoveForm({a,w,mutate,busy,open,done,initialDestination=''}:Props&{done:()=>void;initialDestination?:string}){
 const [items,setItems]=useState<ArtSelection[]>([]);
 const [logoPending,setLogoPending]=useState(false);
 const [destination,setDestination]=useState(initialDestination),[result,setResult]=useState('none'),[plan,setPlan]=useState('queue');
 const [deliveryLink,setDeliveryLink]=useState(a.completionLink??''),[deliveryNA,setDeliveryNA]=useState(!!a.completionLinkNotApplicable);
 const parsed=destination?parseDestination(destination):null,stage=parsed?.stage,existing=stage===undefined?a:moveDestinationActivity(w,a,stage,parsed!.kind);
 const defaults=stageDefaults(w,stage??a.stage),isAlteration=parsed?.kind==='revision';
 const serviceId=parsed?.serviceId??(stage===18?'digital_card':undefined),service=serviceId?servicePlan(w.settings.catalog,serviceId,items,true):null;
 const nextDue=service?.deadlineHours?shiftDate(dateKey(),1):businessDate(dateKey(),service?.leadDays??defaults.leadDays);
 const logoRequired=!!destination&&requiresApprovedLogo(w,{type:'moveCard',id:a.id,destination});
 const linkRequired=!!destination&&requiresCompletionFile({type:'moveCard',id:a.id,destination,result})&&!a.completionLink&&!a.completionLinkNotApplicable&&!a.deliveries?.at(-1)?.deliveryLink&&!a.deliveries?.at(-1)?.deliveryLinkNotApplicable;
 function choose(value:string){const next=parseDestination(value);setDestination(value);setItems(selectedArts(w.activities.find(t=>!t.correction&&t.projectId===a.projectId&&t.stage===next.stage)));setResult(next.kind==='revision'?'changes':'none');}
 return <form className="move-form" onSubmit={async e=>{
  e.preventDefault();if(logoRequired&&logoPending)return;const form=e.currentTarget,f=new FormData(form);
  const command={type:'moveCard',id:a.id,destination,result,plan,...(linkRequired?(deliveryNA?{deliveryLinkNotApplicable:true}:{deliveryLink:deliveryLink.trim()}):{}),...(logoRequired?{approvedLogoId:f.get('approvedLogoId'),logoApprovedConfirmed:f.get('logoApprovedConfirmed')==='on'}:{}),note:f.get('note'),ownerId:f.get('ownerId'),targetOwnerId:f.get('ownerId'),...(stage!==undefined?{...(stage===CUSTOM_PROCESS_STAGE?{taskName:f.get('taskName'),taskDescription:f.get('taskDescription')}:{}),estimate:Number(f.get('estimate')),artItems:items,due:service?.deadlineHours?nextDue:f.get('due'),scheduled:f.get('scheduled')}: {})};
  const ok=await mutate(command,'Movimentação salva. Destino, responsável e resultado registrados no histórico.');
  if(ok){done();if(existing&&existing.id!==a.id)open(existing.id);}
 }}>
 <div className="move-form-heading"><span><LockKeyhole size={20}/></span><div><h3>Mover para outro destino</h3><p>Suporte · escolha livre, com PIN e registro de quem moveu.</p></div></div>
 <div className="move-origin"><small>ORIGEM</small><strong>{activityLabel(a)}</strong></div>
 <label>Para onde este card vai?<select name="destination" value={destination} onChange={e=>choose(e.target.value)} required disabled={busy}><option value="" disabled>Selecione uma etapa ou setor</option><optgroup label="Setores de entrega"><option value="ready">Material pronto</option><option value="review">Material enviado</option><option value="finished">Projeto finalizado</option></optgroup><ServiceOptions prefix="service:"/><optgroup label="Outros serviços · configurar manualmente">{OTHER_STAGES.map(i=><option key={i} value={'stage:'+i}>{STAGES[i]}</option>)}</optgroup><optgroup label="Outras alterações e reenvio · configurar produção">{STAGES.map((_,i)=>i).filter(i=>!SERVICES.some(s=>s.stage===i&&s.kind==='revision')).map(i=><option key={i} value={(i===13?'resend:':'revision:')+i}>{revisionLabel(i)}</option>)}</optgroup></select></label>
 {parsed&&<><label>Responsável no destino<select key={destination} name="ownerId" defaultValue={stage!==undefined?(existing?.ownerId??defaults.ownerId):a.ownerId} required disabled={busy}>{w.people.filter(p=>!p.kind||p.agency===w.projects.find(p=>p.id===a.projectId)?.agency).map(p=><option value={p.id} key={p.id}>{p.name}{p.kind==='holding'?' · setor de espera':''}</option>)}</select></label><p className="field-help">Escolha quem receberá esta etapa. A autoria das entregas anteriores permanece com quem as concluiu.</p><div className="move-destination"><ArrowRight size={19}/><div><small>DESTINO ESCOLHIDO</small><strong>{destinationLabel(parsed)}</strong><p>{stage!==undefined?'Você pode pular etapas. Os trabalhos anteriores ficam no percurso, com seus arquivos.':parsed.kind==='finished'?'Finalize apenas as entregas contratadas. Etapas não utilizadas não serão marcadas como aprovadas.':parsed.kind==='review'?'Registre depois de enviar o material ao cliente. Nenhuma mensagem é enviada por este botão.':'O material ficará disponível na fila do suporte.'}</p></div></div>
 <p className="field-help">Para marcar Material pronto, Material enviado, Projeto finalizado ou Material aprovado, informe o link do Google Drive ou marque “Não se aplica”.</p>
 {linkRequired&&<div className="completion-link-box" style={{display:'grid',gap:'8px',marginBottom:'8px'}}><label>Link do Google Drive (entrega)<input type="url" value={deliveryLink} disabled={busy||deliveryNA} onChange={e=>{setDeliveryLink(e.target.value);if(e.target.value)setDeliveryNA(false);}} placeholder="https://drive.google.com/..."/></label><button type="button" className={'btn '+(deliveryNA?'dark':'')} disabled={busy} onClick={()=>{const next=!deliveryNA;setDeliveryNA(next);if(next)setDeliveryLink('');}}>{deliveryNA?'✓ Não se aplica (selecionado)':'Não se aplica'}</button></div>}<label>Resultado do cliente<select value={result} onChange={e=>setResult(e.target.value)} disabled={busy}><option value="none">Apenas mover · sem nova avaliação</option>{!isAlteration&&a.status!=='approved'&&<option value="approved">Material aprovado</option>}{isAlteration&&<option value="changes">Material reprovado · nova alteração solicitada</option>}</select></label>
 <p className="field-help">{result==='changes'?`Uma nova rodada será contabilizada em ${STAGES[stage!]}, para quem produziu essa etapa. Para continuar uma alteração já registrada, escolha Apenas mover.`:result==='approved'?`A aprovação de ${STAGES[a.stage]} será registrada antes do encaminhamento.`:'Mover, pular etapas ou reenviar e-mail não cria aprovação nem reprovação.'}</p>
 {logoRequired&&<ApprovedLogoField key={a.id} a={a} project={w.projects.find(p=>p.id===a.projectId)!} disabled={busy} onPending={setLogoPending}/>}
 {serviceId&&<ServiceFields id={serviceId} items={items} onItems={setItems} settings={w.settings.catalog} disabled={busy}/>}
 {stage!==undefined&&<div className="form-grid" key={destination}>{stage===CUSTOM_PROCESS_STAGE&&<CustomProcessFields task={existing?.customProcess} disabled={busy}/>}{!service&&<ProductionEstimate minutes={existing?.estimate??(manualEstimateStage(stage)?undefined:defaults.estimate)} disabled={busy}/>}<label>Programação<select value={plan} onChange={e=>setPlan(e.target.value)} disabled={busy}><option value="queue">Fila de entrada · programar depois</option><option value="schedule">Escolher dia de produção</option></select></label><label>Prazo no destino<input type="date" name="due" key={String(service?.leadDays??defaults.leadDays)} defaultValue={nextDue} min={dateKey()} required disabled={busy||!!service?.deadlineHours}/></label>{plan==='schedule'&&<label>Dia de produção<input type="date" name="scheduled" defaultValue={businessDate(dateKey())} min={dateKey()} required disabled={busy}/></label>}</div>}
 <label>{result==='changes'?'Pedido de alteração do cliente':parsed.kind==='finished'?'Entregas concluídas / motivo da finalização':'Observação da movimentação'}<textarea name="note" rows={3} maxLength={2000} required={result==='changes'||parsed.kind==='finished'} disabled={busy} placeholder={result==='changes'?'Descreva o que o cliente pediu para ajustar…':parsed.kind==='finished'?'Registre o que foi entregue e as etapas que não fazem parte deste projeto…':'Opcional: motivo, orientações ou canal de envio…'}/></label></>}
 <button type="submit" className="btn primary full" disabled={busy||!destination||(linkRequired&&!deliveryNA&&!deliveryLink.trim())||(logoRequired&&logoPending)||(serviceId==='custom_arts'&&!items.length)}><LockKeyhole size={16}/>{busy?'Movendo…':'Confirmar movimentação'}</button>
 </form>;
}
