'use client';
import {CustomProcessFields,ProductionEstimate} from './production-estimate';
import {CorrectionForm} from './task-correction';
import {isHolding} from '../lib/model';
import {ContractFields} from './project-contract';
import {useState} from 'react';
import {Check,CheckCircle2,Clock3,CalendarDays,Layers3,Plus} from 'lucide-react';
import {SERVICES,ART_ITEMS,allArtItems,serviceById,servicePlan,serviceConfig,artConfig,componentMinutes,selectedArts,type ArtSelection,type CatalogSettings,type CustomArtItem} from '../lib/catalog';
import {PACKAGES,STAGES,CUSTOM_PROCESS_STAGE,manualEstimateStage,activityLabel,isRevision,hours,businessDate,dateKey,shiftDate,weekStart,stageDefaults,type Workspace,type Activity,type Command} from '../lib/model';
type Mutate=(c:Command,message?:string)=>Promise<boolean>;
export const OTHER_STAGES=STAGES.map((_,i)=>i).filter(i=>!SERVICES.some(s=>s.stage===i));

export function ServiceOptions({prefix='',stage,revision}:{prefix?:string;stage?:number;revision?:boolean}){
 const services=SERVICES.filter(s=>(stage===undefined||s.stage===stage)&&(revision===undefined||(s.kind==='revision')===revision));
 return <>{[...new Set(services.map(s=>s.group))].map(group=><optgroup label={group} key={group}>{services.filter(s=>s.group===group).map(s=><option key={s.id} value={prefix+s.id}>{s.label}</option>)}</optgroup>)}</>;
}
function artCountLabel(items:ArtSelection[]){
 const count=items.reduce((sum,item)=>sum+item.quantity,0);
 return count+(count===1?' arte':' artes');
}
export function ServiceFields({id,items,onItems,settings,disabled=false}:{id:string;items:ArtSelection[];onItems:(items:ArtSelection[])=>void;settings?:CatalogSettings;disabled?:boolean}){
 const plan=servicePlan(settings,id,items,true),digital=id==='digital_card'||id==='digital_pdf';
 return <section className="service-composition" aria-label="Composição do serviço">
 {id==='custom_arts'&&<>
  <div className="service-section-heading"><Layers3 size={19}/><div><h3>Quais artes estão incluídas?</h3><p>Selecione cada peça e informe quantas artes o cliente pediu.</p></div><span aria-live="polite">{artCountLabel(items)}</span></div>
  <div className="art-checklist">{allArtItems(settings).map(item=>{
   const art=artConfig(settings,item.id),selected=items.find(i=>i.id===art.id);
   const subtotal=art.minutes*(selected?.quantity??0);
   return <div className={'art-piece'+(selected?' checked':'')} key={art.id}>
    <label className="art-choice"><input type="checkbox" checked={!!selected} disabled={disabled} onChange={e=>onItems(e.target.checked?[...items,{id:art.id,quantity:1}]:items.filter(i=>i.id!==art.id))}/>
     <span>{art.label}<small>{art.days} {art.days===1?'dia útil':'dias úteis'}</small></span><b>{hours(art.minutes)} / un.</b>
    </label>
    {selected&&<div className="art-piece-details"><label>Quantidade<input type="number" inputMode="numeric" min={1} step={1} max={Math.floor((Number.MAX_SAFE_INTEGER-(plan.estimate-subtotal))/art.minutes)} required defaultValue={selected.quantity} disabled={disabled} aria-label={'Quantidade de '+art.label} onChange={e=>{
     const input=e.currentTarget;
     if(input.validity.valid)onItems(items.map(i=>i.id===art.id?{...i,quantity:input.valueAsNumber}:i));
    }}/></label><span>Subtotal <strong>{hours(subtotal)}</strong></span></div>}
   </div>;
  })}</div>
 </>}
 {digital&&<><div className="service-section-heading"><CheckCircle2 size={20}/><div><h3>Cartão + link da bio</h3><p>O link da bio está incluído obrigatoriamente nesta entrega.</p></div></div><div className="service-components">{plan.components.map(c=><div key={c.id}><span>{c.label}</span><b>{hours(c.minutes)}</b></div>)}</div></>}
 <div className="service-totals" aria-live="polite"><div><Clock3 size={17}/><span>Produção prevista<strong>{hours(plan.estimate)}</strong></span></div><div><CalendarDays size={17}/><span>Prazo único para o cliente<strong>{plan.deadlineHours?'24 horas corridas':plan.leadDays+' '+(plan.leadDays===1?'dia útil':'dias úteis')}</strong></span></div></div>
 {id==='custom_arts'&&<p className="field-help">{items.length?'O prazo do conjunto usa o maior prazo entre as peças selecionadas, sem somar os dias.':'Selecione pelo menos uma peça para continuar.'} Conversão em Word, quando contratada sozinha: 1 dia útil.</p>}
 {id.startsWith('revision_')&&<p className="field-help">Este número indica o tipo de alteração. A quantidade de rodadas é registrada separadamente pelo retorno do cliente em Mover.</p>}
 {id.startsWith('presentation_')&&<p className="field-help">Branding e Branding com Rafael: 1h. Vip, Nicho e Diamond: 15min. O tempo de apresentação do Basic ainda não foi definido.</p>}
 </section>;
}
export function ServiceSummary({a}:{a:Activity}){
 if(a.customProcess)return <section className="service-summary"><h3>{STAGES[CUSTOM_PROCESS_STAGE]}</h3><strong>{activityLabel(a)}</strong><p>{hours(a.estimate)} de produção prevista</p>{a.customProcess.description&&<p style={{whiteSpace:'pre-wrap'}}>{a.customProcess.description}</p>}</section>;
 if(!a.serviceId)return null;
 const custom=a.serviceId==='custom_arts',arts=custom?selectedArts(a):[];
 return <section className="service-summary"><div className="service-section-heading"><Layers3 size={19}/><div><h3>{activityLabel(a)}</h3><p>{custom&&arts.length>0&&artCountLabel(arts)+' · '}{hours(a.estimate)} de produção · {a.dueAt?'24 horas corridas':a.leadDays+' dias úteis'} de prazo padrão</p></div></div>
 {custom&&arts.length>0?<div className="service-components">{arts.map(item=>{
  const component=a.serviceComponents?.find(c=>c.id===item.id);
  return <div key={item.id}><span>{item.quantity} × {component?.label??ART_ITEMS.find(art=>art.id===item.id)?.label}</span>{component&&<b>{hours(componentMinutes(component))}</b>}</div>;
 })}</div>:(a.serviceComponents?.length??0)>1&&<div className="service-components">{a.serviceComponents!.map(c=><div key={c.id}><span>{c.label}</span><b>{hours(c.minutes)}</b></div>)}</div>}
 <small>Produção creditada ao concluir o trabalho com o link do Drive ou “Não se aplica”.</small></section>;
}
export function CreateActivityForm({w,selectedPerson,week,close,mutate,busy,queuedByDefault=false}:{queuedByDefault?:boolean;w:Workspace;selectedPerson:string;week:string;close:()=>void;mutate:Mutate;busy:boolean}){
 const [service,setService]=useState('preview_full'),[items,setItems]=useState<ArtSelection[]>([]),[queued,setQueued]=useState(queuedByDefault),[owner,setOwner]=useState(selectedPerson==='all'?stageDefaults(w,0).ownerId:selectedPerson);
 const selected=serviceById(service),plan=selected?servicePlan(w.settings.catalog,service,items,true):null,stage=selected?.stage??Number(service.slice(6));
 const [due,setDue]=useState(businessDate(dateKey(),servicePlan(w.settings.catalog,'preview_full').leadDays)),[dueEdited,setDueEdited]=useState(false);
 const holding=w.people.find(p=>p.id===owner&&isHolding(p));
 function choose(id:string){setService(id);if(id==='correction')return;const s=serviceById(id);if(!dueEdited)setDue(businessDate(dateKey(),s?servicePlan(w.settings.catalog,id,items,true).leadDays:stageDefaults(w,Number(id.slice(6))).leadDays));if(selectedPerson==='all'&&!holding)setOwner(stageDefaults(w,s?.stage??Number(id.slice(6))).ownerId);}
 function selectItems(next:ArtSelection[]){setItems(next);if(!dueEdited)setDue(businessDate(dateKey(),servicePlan(w.settings.catalog,service,next,true).leadDays));}
 const picker=<label>Atividade de produção<select value={service} onChange={e=>choose(e.target.value)} disabled={busy}><optgroup label="Correção de tarefa"><option value="correction">Corrigir tarefa</option></optgroup><ServiceOptions/><optgroup label="Outros serviços · configurar manualmente">{OTHER_STAGES.map(i=><option key={i} value={'stage:'+i}>{STAGES[i]}</option>)}</optgroup></select></label>;
 if(service==='correction')return <>{picker}<CorrectionForm w={w} busy={busy} mutate={mutate} day={week} done={close}/></>;
 return <form className="modal-form" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);if(await mutate({type:'create',...Object.fromEntries(f),stage,ownerId:owner,queued:!!holding||queued,...(holding?{agency:holding.agency}:{}),due:plan?.deadlineHours?shiftDate(dateKey(),1):f.get('due'),...(plan?{serviceId:service,artItems:items}:{estimate:Number(f.get('estimate'))})},holding?'Projeto salvo no setor '+holding.name+', aguardando designação.':queued?'Projeto recebido na fila de entrada.':'Projeto criado com produção e prazo do serviço.'))close();}}>
 {picker}<label>Cliente / nome do projeto<input name="name" required maxLength={90} placeholder="Nome do cliente"/></label><div className="form-grid"><ContractFields/><label>Página<select name="agency" key={holding?.id??'designer'} defaultValue={holding?.agency??'A definir'} disabled={!!holding}><option>A definir</option><option>Clean</option><option>Minimum</option><option>Interno</option></select></label></div>

 {stage===CUSTOM_PROCESS_STAGE&&<CustomProcessFields disabled={busy}/>}
 {plan?<ServiceFields id={service} items={items} onItems={selectItems} settings={w.settings.catalog} disabled={busy}/>:<ProductionEstimate key={stage} minutes={manualEstimateStage(stage)?undefined:stageDefaults(w,stage).estimate} disabled={busy}/>}
 <div className="form-grid"><label>Responsável<select value={owner} onChange={e=>{setOwner(e.target.value);if(isHolding(w.people.find(p=>p.id===e.target.value)))setQueued(true);}}>{w.people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>Destino inicial<select disabled={!!holding} value={holding||queued?'queue':'schedule'} onChange={e=>setQueued(e.target.value==='queue')}><option value="schedule">Agendar produção</option><option value="queue">Fila de entrada · programar depois</option></select></label>{holding?<p className="field-help">Em espera na empresa, sem jornada ou produção. A liderança poderá designar o colaborador depois.</p>:queued?<label>Semana prevista para produção<input type="date" name="targetWeek" key="target" defaultValue={shiftDate(weekStart(),7)} required/></label>:<label>Dia de trabalho<input type="date" name="scheduled" key="day" defaultValue={week} required/></label>}<label>Prazo de entrega<input type="date" name="due" disabled={!!plan?.deadlineHours} value={plan?.deadlineHours?shiftDate(dateKey(),1):due} onChange={e=>{setDue(e.target.value);setDueEdited(true);}} onInput={e=>{setDue(e.currentTarget.value);setDueEdited(true);}} required/></label><label>Prioridade<select name="priority"><option value="normal">Normal</option><option value="high">Alta prioridade</option></select></label></div>
 <p className="field-help">Serviços de 24 horas contam horas corridas a partir do cadastro. Os demais contam de segunda a sexta. Você pode ajustar a data acordada com o cliente. Feriados não estão configurados.</p>{stage!==CUSTOM_PROCESS_STAGE&&<label>Orientações<textarea name="description" rows={3} maxLength={2000} placeholder="O que o designer precisa saber?"/></label>}<div className="form-footer"><button type="button" className="btn" onClick={close}>Cancelar</button><button className="btn primary" disabled={busy||(service==='custom_arts'&&!items.length)}><Plus size={16}/>{busy?'Criando…':'Criar atividade'}</button></div>
 </form>;
}
export function ActivityPlanningForm({a,w,mutate,busy,done}:{a:Activity;w:Workspace;mutate:Mutate;busy:boolean;done:()=>void}){
 const [service,setService]=useState(a.serviceId??''),[items,setItems]=useState(()=>selectedArts(a)),[changed,setChanged]=useState(false);
 const options=SERVICES.filter(s=>s.stage===a.stage&&(s.kind==='revision')===isRevision(a));
 return <form className="inline-form" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);if(await mutate({type:'edit',id:a.id,...Object.fromEntries(f),estimate:Number(f.get('estimate')??a.estimate),...(changed&&service?{serviceId:service,artItems:items}:{})},'Planejamento atualizado.'))done();}}>
 {a.stage===CUSTOM_PROCESS_STAGE&&<CustomProcessFields task={a.customProcess} disabled={busy}/>}
 {!!options.length&&<label>Serviço desta etapa<select value={service} onChange={e=>{setService(e.target.value);setChanged(true);}} disabled={busy}>{!a.serviceId&&<option value="">Manter planejamento atual · escolher serviço para aplicar catálogo</option>}<ServiceOptions stage={a.stage} revision={isRevision(a)}/></select></label>}
 {service&&<ServiceFields id={service} items={items} onItems={next=>{setItems(next);setChanged(true);}} settings={changed?w.settings.catalog:{services:a.serviceComponents?Object.fromEntries(a.serviceComponents.filter(c=>serviceById(c.id)).map(c=>[c.id,{minutes:c.minutes,days:c.days}])):w.settings.catalog?.services,arts:a.serviceComponents?Object.fromEntries(a.serviceComponents.filter(c=>ART_ITEMS.some(i=>i.id===c.id)).map(c=>[c.id,{minutes:c.minutes,days:c.days}])):w.settings.catalog?.arts}} disabled={busy}/>}
 <div className="form-grid"><label>Responsável<select name="ownerId" defaultValue={a.ownerId}>{w.people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>{!service&&<ProductionEstimate minutes={a.estimate} disabled={busy}/>}<label>Dia de trabalho<input name="scheduled" type="date" defaultValue={a.scheduled}/></label><label>Prazo de entrega<input name="due" type="date" defaultValue={a.due} required/></label><label>Prioridade<select name="priority" defaultValue={a.priority}><option value="normal">Normal</option><option value="high">Alta</option></select></label></div>
 {service&&changed&&<p className="field-help">Novo prazo padrão: {servicePlan(w.settings.catalog,service,items,true).leadDays} dias úteis. A data de entrega existente será preservada; ajuste acima se necessário.</p>}<button className="btn primary" disabled={busy||(service==='custom_arts'&&!items.length)}>Salvar planejamento</button></form>;
}
export function CatalogSettingsPanel({w,mutate,busy}:{w:Workspace;mutate:Mutate;busy:boolean}){
 const [customArts,setCustomArts]=useState<CustomArtItem[]>(()=>w.settings.catalog?.customArts??[]);
 const [newLabel,setNewLabel]=useState(''),[newMinutes,setNewMinutes]=useState('15'),[newDays,setNewDays]=useState('7'),[artError,setArtError]=useState('');
 const slugify=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,48);
 const readFormPayload=(form:HTMLFormElement,nextCustomArts:CustomArtItem[])=>{
  const f=new FormData(form);
  const services=Object.fromEntries(SERVICES.filter(s=>s.id!=='custom_arts').map(s=>[s.id,{minutes:Number(f.get('service-min-'+s.id)),days:s.deadlineHours?1:Number(f.get('service-days-'+s.id))}]));
  const arts=Object.fromEntries([...ART_ITEMS,...nextCustomArts].map(a=>[a.id,{minutes:Number(f.get('art-min-'+a.id)??a.minutes),days:Number(f.get('art-days-'+a.id)??a.days)}]));
  const syncedCustom=nextCustomArts.map(a=>({...a,minutes:arts[a.id]?.minutes??a.minutes,days:arts[a.id]?.days??a.days}));
  return {catalog:{services,arts,customArts:syncedCustom},owners:STAGES.map((_,i)=>f.get('owner-'+i))};
 };
 const addCustomArt=async(form:HTMLFormElement|null)=>{
  setArtError('');
  const label=newLabel.trim(),minutes=Number(newMinutes),days=Number(newDays);
  if(!label||label.length>100){setArtError('Informe um nome para a arte personalizada.');return;}
  if(!Number.isInteger(minutes)||minutes<1||minutes>60000||!Number.isInteger(days)||days<1||days>90){setArtError('Informe minutos e dias úteis inteiros e positivos.');return;}
  const base=slugify(label)||'arte';
  let id='custom_'+base,n=2;
  const used=new Set([...ART_ITEMS.map(a=>a.id),...customArts.map(a=>a.id)]);
  while(used.has(id))id='custom_'+base+'_'+(n++);
  const next=[...customArts,{id,label,minutes,days}];
  if(form){
   const payload=readFormPayload(form,next);
   if(await mutate({type:'catalogSettings',...payload},'Nova arte personalizada adicionada ao catálogo.')){
    setCustomArts(payload.catalog.customArts);setNewLabel('');setNewMinutes('15');setNewDays('7');
   }
  }else{setCustomArts(next);setNewLabel('');}
 };
 const removeCustomArt=async(id:string,form:HTMLFormElement|null)=>{
  const next=customArts.filter(a=>a.id!==id);
  if(form){
   const payload=readFormPayload(form,next);
   if(await mutate({type:'catalogSettings',...payload},'Arte personalizada removida do catálogo.'))setCustomArts(payload.catalog.customArts);
  }else{setCustomArts(next);}
 };
 return <form className="panel catalog-settings" onSubmit={async e=>{e.preventDefault();const payload=readFormPayload(e.currentTarget,customArts);await mutate({type:'catalogSettings',...payload},'Catálogo salvo. Novos planejamentos usarão estes tempos e prazos.');}}>
 <div className="panel-heading"><div><h2>Serviços, produção e prazos</h2><p>O tempo de produção compõe a meta do designer. O prazo do cliente é contado em dias úteis.</p></div><span className="subtle-pill">{SERVICES.length} serviços · {ART_ITEMS.length+customArts.length} artes</span></div>
 <div className="catalog-intro"><Clock3 size={20}/><p><strong>Minutos de produção e dias de entrega são independentes.</strong> Prévia completa: 60min de produção e 7 dias úteis para entregar. Artes somam minutos e compartilham um prazo. Na etapa Cartão digital e bio, os serviços de cartão incluem o link da bio.</p></div>
 {[...new Set(SERVICES.map(s=>s.group))].map(group=><section className="catalog-group" key={group}><h3>{group}</h3>{SERVICES.filter(s=>s.group===group).map(s=>s.id==='custom_arts'?<div key={s.id}><p className="field-help">O card soma o tempo por unidade multiplicado pela quantidade de cada peça. O maior prazo entre as peças vale para o conjunto.</p><div className="catalog-table">{[...ART_ITEMS,...customArts].map(a=>{const c=artConfig({...w.settings.catalog,customArts},a.id),isCustom=customArts.some(x=>x.id===a.id);return <CatalogRow key={a.id} id={a.id} label={a.label} prefix="art" minutes={c.minutes} days={c.days} onRemove={isCustom?e=>void removeCustomArt(a.id,e.currentTarget.form):undefined}/>;})}</div><div className="catalog-add-art" style={{marginTop:14,paddingTop:14,borderTop:'1px solid var(--line)',display:'grid',gap:10}}><strong style={{fontSize:14}}>Adicionar nova arte personalizada manualmente</strong><div className="form-grid"><label>Nome da arte<input value={newLabel} onChange={e=>setNewLabel(e.target.value)} maxLength={100} placeholder="Ex.: Banner, Cardápio, Capa de destaque" disabled={busy}/></label><label>Produção · minutos<input type="number" min={1} max={60000} step={1} value={newMinutes} onChange={e=>setNewMinutes(e.target.value)} disabled={busy}/></label><label>Prazo · dias úteis<input type="number" min={1} max={90} step={1} value={newDays} onChange={e=>setNewDays(e.target.value)} disabled={busy}/></label></div>{artError&&<p className="field-help" role="alert" style={{color:'var(--danger, #b42318)'}}>{artError}</p>}<div><button type="button" className="btn" disabled={busy} onClick={e=>void addCustomArt(e.currentTarget.form)}><Plus size={15}/>Adicionar arte</button></div></div></div>:<div className="catalog-table" key={s.id}><CatalogRow id={s.id} label={s.id==='digital_card'?'Cartão de visitas digital · sem o link':s.id==='digital_pdf'?'Cartão digital somente PDF · sem o link':s.label} prefix="service" minutes={serviceConfig(w.settings.catalog,s.id).minutes} days={serviceConfig(w.settings.catalog,s.id).days}/>{(s.id==='digital_card'||s.id==='digital_pdf')&&<p className="field-help">Ao selecionar: {hours(servicePlan(w.settings.catalog,s.id).estimate)} no total, incluindo o link da bio obrigatório.</p>}</div>)}</section>)}
 <p className="field-help">Apresentação Basic ainda sem tempo informado. O pacote Nicho está disponível no cadastro de clientes; registre os entregáveis conforme a contratação.</p>
 <details className="catalog-owners"><summary>Responsáveis padrão por etapa</summary><div className="form-grid">{STAGES.map((name,i)=><label key={i}>{name}<select name={'owner-'+i} defaultValue={stageDefaults(w,i).ownerId}>{w.people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>)}</div></details>
 <div className="settings-footer"><p>Salvar não altera cards já planejados nem a produção já contabilizada.</p><button className="btn primary" disabled={busy}><Check size={17}/>{busy?'Salvando…':'Salvar catálogo'}</button></div><p className="field-help">Prazos de segunda a sexta, a partir do dia seguinte ao cadastro ou liberação da etapa. Feriados não estão configurados.</p>
 </form>;
}
function CatalogRow({id,label,prefix,minutes,days,onRemove}:{id:string;label:string;prefix:string;minutes:number;days:number;onRemove?:(e:React.MouseEvent<HTMLButtonElement>)=>void}){return <div className="catalog-row"><strong>{label}</strong><label>Produção · minutos<input name={prefix+'-min-'+id} type="number" min={1} max={60000} step={1} defaultValue={minutes} required aria-label={'Minutos de '+label}/></label><label>Prazo · {serviceById(id)?.deadlineHours?'horas corridas':'dias úteis'}<input disabled={!!serviceById(id)?.deadlineHours} name={prefix+'-days-'+id} type="number" min={1} max={90} step={1} defaultValue={serviceById(id)?.deadlineHours??days} required aria-label={'Dias úteis de '+label}/></label>{onRemove&&<button type="button" className="text-btn" onClick={onRemove}>Remover</button>}</div>;}
