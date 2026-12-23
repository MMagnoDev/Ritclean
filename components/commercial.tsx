'use client';
import {useEffect,useRef,useState} from 'react';
import {CommercialPlanning} from './commercial-planning';
import {FileSpreadsheet,Plus} from 'lucide-react';
import {dateKey,PACKAGES} from '../lib/model';
import {SALES_TEAM,saleAmounts,saleDocumentKinds,saleDocumentLabel,saleHasDeposit,salePendingAmountCents,saleRequiresDocuments,type Commercial,type Sale} from '../lib/commercial';
import {useLeadership} from './leadership';
import {useBusiness,money,BusinessMessage} from './business-common';
import {safeHref} from '../lib/utils';
export function CommercialPanel({openRegistration=false}:{openRegistration?:boolean}){
 const api=useBusiness<Commercial>('/api/commercial');
 const [today,setToday]=useState(dateKey),[referenceDay,setReferenceDay]=useState<string|null>(null),[edit,setEdit]=useState<Sale|'new'|null>(openRegistration?'new':null),[docsOnly,setDocsOnly]=useState(false);
 const day=referenceDay??today,setDay=(value:string)=>setReferenceDay(value&&value!==today?value:null);
 const busyRef=useRef(api.busy);
 const editRef=useRef(edit);
 const lastRefreshRef=useRef(0);
 useEffect(()=>{busyRef.current=api.busy;editRef.current=edit;},[api.busy,edit]);
 useEffect(()=>{
  const refresh=()=>{setToday(dateKey());if(document.visibilityState==='visible'&&!busyRef.current&&!editRef.current&&Date.now()-lastRefreshRef.current>=5000){lastRefreshRef.current=Date.now();void api.load();}};
  const interval=window.setInterval(refresh,60000);
  window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
  return ()=>{window.clearInterval(interval);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};
 },[api.load]);
 if(!api.record)return <section className="panel business-panel"><h2>{api.error?'Não foi possível carregar o comercial.':'Carregando o comercial…'}</h2><BusinessMessage error={api.error} notice=""/><button type="button" className="btn" onClick={api.load}>Tentar novamente</button></section>;
 return <div className="business-space commercial-space">
 <div className="commercial-top"><div><span className="eyebrow">COMERCIAL · CLEAN & MINIMUM</span><h2>Seu foco é o resultado de hoje.</h2><p>Toda venda registrada entra nas metas, no ranking e em Clientes novos.</p></div><div className="commercial-top-actions">
   <a className="btn" href={'/api/commercial/planilha?mes='+day.slice(0,7)} download title={'Baixar planilha de '+day.slice(5,7)+'/'+day.slice(0,4)}><FileSpreadsheet size={18} aria-hidden="true"/>Baixar planilha do mês</a>
   <button className="btn primary" onClick={()=>{setDocsOnly(false);setEdit('new');}}><Plus size={18}/>Registrar venda</button>
 </div></div>
 <BusinessMessage error={api.error} notice={api.notice}/>
 {edit&&<SaleForm key={(edit==='new'?'new':edit.id)+docsOnly} sale={edit==='new'?null:edit} day={today} documentsOnly={docsOnly} busy={api.busy} close={()=>setEdit(null)} save={async(c,f)=>{if(await api.save(c,docsOnly?'Documentos salvos.':'Venda registrada e disponível em Clientes novos.',f))setEdit(null);}}/>}
 <CommercialPlanning w={api.record.data} day={day} today={today} setDay={setDay} busy={api.busy} save={api.save} edit={(s,docs)=>{setDocsOnly(!!docs);setEdit(s);window.scrollTo({top:0,behavior:'smooth'});}}/>
 </div>;
}
export function DepositBadge({sale}:{sale:Sale}){
 if(!saleHasDeposit(sale))return null;
 const pending=salePendingAmountCents(sale);
 if(sale.balancePaidAt||pending<=0)return <span className="sale-deposit-badge">Entrada quitada · saldo recebido</span>;
 const dueLabel=sale.remainingDueDate?sale.remainingDueDate.slice(8,10)+'/'+sale.remainingDueDate.slice(5,7):'';
 const overdue=Boolean(sale.remainingDueDate&&sale.remainingDueDate<dateKey());
 return <span className="sale-deposit-badge">Pagamento pendente de {money(pending)}{dueLabel?', previsto para '+dueLabel:''}{overdue?' · Atrasado':''}</span>;
}
export function DocumentLinks({sale:s}:{sale:Sale}){
 const required=saleRequiresDocuments(s);
 return <div className="sale-document-links">{!required&&<span className="sale-document-exemption">Liberado · registro anterior</span>}{saleDocumentKinds.map(k=>{const doc=s.documents?.[k];if(!doc)return required&&k!=='creditReceipt'?<span key={k}>{saleDocumentLabel(k,s.method==='mixed')} pendente</span>:null;if(doc.notApplicable)return <span key={k}>{saleDocumentLabel(k,s.method==='mixed')}: Não se aplica</span>;if(doc.url)return <a key={k} href={safeHref(doc.url,'#')} target="_blank" rel="noreferrer">{saleDocumentLabel(k,s.method==='mixed')} (Drive)</a>;return <a key={k} href={'/api/commercial/documents/'+s.id+'/'+k}>{saleDocumentLabel(k,s.method==='mixed')}</a>;})}</div>;
}
export function SaleForm({sale:s,day,busy,documentsOnly=false,close,save}:{sale:Sale|null;day:string;busy:boolean;documentsOnly?:boolean;close:()=>void;save:(c:Record<string,unknown>,f:FormData)=>Promise<void>}){
 const {leader}=useLeadership();
 const [responsible,setResponsible]=useState(s?.sellerId??'raquel'),[method,setMethod]=useState(s?.method??'cash'),[installments,setInstallments]=useState(s?.installments??1),[gross,setGross]=useState(s?String(s.grossCents/100):''),[error,setError]=useState('');
 const [special,setSpecial]=useState(s?s.hasSpecial?'yes':'no':''),[specialDeadline,setSpecialDeadline]=useState(s?s.hasSpecialDeadline?'yes':'no':'');
 const [pix,setPix]=useState(s?.pixCents?String(s.pixCents/100):''),[hasDeposit,setHasDeposit]=useState(saleHasDeposit(s??undefined));
 const grossCents=Math.round(Number(gross)*100),pixCents=Math.round(Number(pix)*100);
 const [selectedDocuments,setSelectedDocuments]=useState({contract:false,receipt:false,creditReceipt:false});
 const [docLinks,setDocLinks]=useState({contract:s?.documents?.contract?.url??'',receipt:s?.documents?.receipt?.url??'',creditReceipt:s?.documents?.creditReceipt?.url??''});
 const [docNA,setDocNA]=useState({contract:!!s?.documents?.contract?.notApplicable,receipt:!!s?.documents?.receipt?.notApplicable,creditReceipt:!!s?.documents?.creditReceipt?.notApplicable});
 const documentsRequired=saleRequiresDocuments(s??undefined),confirmDocuments=documentsRequired||Object.values(selectedDocuments).some(Boolean)||Object.values(docLinks).some(v=>!!v.trim())||Object.values(docNA).some(Boolean);
 const amounts=saleAmounts(grossCents,method,installments,Math.min(pixCents,grossCents));
 const mixed=method==='mixed';
 const documentFields=<fieldset className="business-wide sale-documents">
  <legend>{mixed?'Comprovantes do Pix e do crédito e contrato':'Comprovante e contrato'}</legend>
  {s&&<><DocumentLinks sale={s}/><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><a className="btn" href={safeHref(s.journeyUrl,'/journey/'+encodeURIComponent(s.id))} target="_blank" rel="noreferrer">Abrir Journey do cliente</a>{s.driveFolderUrl&&<a className="btn" href={safeHref(s.driveFolderUrl,'#')} target="_blank" rel="noreferrer">Abrir pasta no Drive</a>}</div></>}
  <div className="sale-upload-grid">
   {(['receipt','creditReceipt','contract'] as const).filter(kind=>kind!=='creditReceipt'||mixed).map(kind=>{
    const existing=s?.documents?.[kind],required=kind!=='creditReceipt'&&documentsRequired&&!existing;
    const isNA=docNA[kind],linkVal=docLinks[kind];
    return <div key={kind} style={{display:'grid',gap:'6px'}}>
     <strong>{saleDocumentLabel(kind,mixed)}</strong>
     <small>{existing?(existing.notApplicable?'Marcado como Não se aplica':existing.url?'Link do Drive salvo':'Já anexado · substitua se necessário'):required?'Obrigatório':'Opcional'}</small>
     <input type="url" name={kind+'Link'} value={linkVal} disabled={busy||isNA} placeholder="https://drive.google.com/..." aria-label={'Link de '+saleDocumentLabel(kind,mixed)}
      onChange={e=>{const val=e.target.value;setDocLinks(c=>({...c,[kind]:val}));if(val)setDocNA(c=>({...c,[kind]:false}));}}/>
     <input type="hidden" name={kind+'NotApplicable'} value={isNA?'on':''}/>
     <button type="button" className={'btn '+(isNA?'dark':'')} disabled={busy} onClick={()=>{const next=!isNA;setDocNA(c=>({...c,[kind]:next}));if(next)setDocLinks(c=>({...c,[kind]:''}));}}>{isNA?'✓ Não se aplica':'Não se aplica'}</button>
     <details><summary style={{cursor:'pointer',fontSize:'12px'}}>Ou anexar arquivo (até 4 MB)</summary>
      <input style={{marginTop:'6px'}} type="file" name={kind} aria-label={saleDocumentLabel(kind,mixed)} accept=".pdf,.jpg,.jpeg,.png,.webp"
       required={required&&!isNA&&!linkVal.trim()} disabled={busy||isNA} onChange={e=>{const selected=!!e.currentTarget.files?.[0]?.size;setSelectedDocuments(current=>({...current,[kind]:selected}));if(selected){setDocLinks(c=>({...c,[kind]:''}));setDocNA(c=>({...c,[kind]:false}));}}}/>
     </details>
    </div>;
   })}
  </div>
  <p className="field-help">Recomendado: cole o link do Google Drive ou marque &ldquo;Não se aplica&rdquo; para não gastar dados.</p>
  {confirmDocuments&&<label className="business-check"><input type="checkbox" name="documentsConfirmed" required/>Confirmo que os documentos/links informados correspondem a este cliente.</label>}
 </fieldset>;
 return <section className="panel business-panel commercial-sale-form"><div className="business-section-head"><div><span className="eyebrow">{documentsOnly?'DOCUMENTOS DO CLIENTE':'REGISTRO COMERCIAL'}</span><h2>{documentsOnly?s?.client:s?'Editar venda':'Registrar venda fechada'}</h2></div><button className="btn" disabled={busy} onClick={close}>Cancelar</button></div>
 <form className="business-form" onSubmit={async e=>{e.preventDefault();setError('');const f=new FormData(e.currentTarget),files=new FormData();for(const k of saleDocumentKinds){const file=f.get(k);if(file instanceof File&&file.size){if(file.size>4*1024*1024){setError('Arquivo acima de 4 MB. Suba no Google Drive e cole o link.');return;}files.set(k,file);}f.delete(k);const lk=f.get(k+'Link');if(typeof lk==='string'&&lk.trim())files.set(k+'Link',lk.trim());f.delete(k+'Link');const na=f.get(k+'NotApplicable');if(na==='on')files.set(k+'NotApplicable','on');f.delete(k+'NotApplicable');}const c={...Object.fromEntries(f),type:documentsOnly?'attachSaleDocuments':'saveSale',sellerId:responsible,method,installments,hasDeposit:hasDeposit?'yes':'no',balancePaid:f.get('balancePaid')==='on',documentsConfirmed:f.get('documentsConfirmed')==='on',...(s?{id:s.id}:{})};await save(c,files);}}>
 {!documentsOnly&&<>
 <div className="business-wide commercial-form-title"><h3>Cliente e venda</h3><p>Pacote, valor e condições acordadas são obrigatórios.</p></div>
 <label>Data da venda<input type="date" name="day" required max={dateKey()} defaultValue={s?.day??day}/></label><label>Empresa<select name="agency" required defaultValue={s?.agency??''}><option value="">Selecione</option><option>Clean</option><option>Minimum</option></select></label>
 <label>Nome do cliente<input name="client" required maxLength={90} defaultValue={s?.client}/></label><label>Telefone com DDD<input name="phone" type="tel" required maxLength={35} defaultValue={s?.phone}/></label>
 <label>Data de nascimento (opcional)<input type="date" name="birthDate" max={dateKey()} defaultValue={s?.birthDate??''}/></label><label>Cliente<select name="clientType" defaultValue={s?.clientType??'new'}><option value="new">Cliente novo</option><option value="legacy">Cliente antigo · nova venda</option></select></label>
 <label>Pacote contratado<select name="packageName" required defaultValue={s?.packageName??''}><option value="">Selecione</option>{PACKAGES.map(p=><option key={p}>{p}</option>)}</select></label>
 <label>Valor do pacote (R$)<input type="number" min="0.01" step="0.01" name="packageValue" required defaultValue={s?s.packageCents/100:undefined}/></label><label>Valor Efetuado (R$)<input type="number" min="0.01" step="0.01" name="gross" required value={gross} onChange={e=>setGross(e.target.value)}/></label>
 <fieldset className="business-wide sale-payment"><legend>Forma de pagamento</legend>
 <div className="sale-method-options">
  {([{value:'cash',label:'Pix / à vista'},{value:'credit',label:'Cartão de crédito'},{value:'mixed',label:'Usar duas formas de pagamento',detail:'Pix + cartão de crédito'}] as const).map(option=>
   <label key={option.value} className={'sale-method-option'+(method===option.value?' selected':'')}>
    <input type="radio" name="method" value={option.value} checked={method===option.value} disabled={busy}
     onChange={()=>{setMethod(option.value);if(option.value!=='mixed')setSelectedDocuments(current=>({...current,creditReceipt:false}));}}/>
    <span>{option.label}{'detail' in option&&<small>{option.detail}</small>}</span>
   </label>)}
 </div>
 {mixed&&<div className="form-grid"><label>Parte no Pix (R$)<input type="number" name="pix" step="0.01" min="0.01" max={grossCents>1?(grossCents-1)/100:undefined} required value={pix} onChange={e=>setPix(e.target.value)}/></label><label>Parte no crédito (calculada)<output aria-live="polite">{money(Math.max(0,grossCents-pixCents))}</output></label></div>}
 {method!=='cash'?<><p><b>5% sobre o valor no crédito + 1% por parcela.</b><br/>1x = 6% · 2x = 7% · 3x = 8%. Sem taxa fixa em reais.</p><label>Parcelamento<select value={installments} disabled={busy} onChange={e=>setInstallments(Number(e.target.value))}>{Array.from({length:24},(_,i)=><option key={i} value={i+1}>{i+1}x · taxa total {6+i}%</option>)}</select><small>Selecione a quantidade de parcelas escolhida pelo cliente. A taxa é calculada automaticamente.</small></label></>:<p>Pix / à vista: sem taxa de cartão.</p>}
 <div className="sale-fee-summary"><span>Valor efetuado <b>{money(Math.round(Number(gross||0)*100))}</b></span><span>Taxas {method!=='cash'?'('+amounts.feeSnapshot.percent+'%)':''} <b>{money(amounts.feeCents)}</b></span><span>Líquido <b>{money(amounts.netCents)}</b></span></div></fieldset>
 {documentFields}
 <label className="business-check"><input type="checkbox" checked={hasDeposit} onChange={e=>setHasDeposit(e.target.checked)}/>Cliente pagou uma entrada</label>
 {hasDeposit&&<><label>Valor faltante (R$)<input type="number" min="0.01" step="0.01" name="remaining" required defaultValue={s?.remainingCents?s.remainingCents/100:s?.depositCents&&s.grossCents>s.depositCents?(s.grossCents-s.depositCents)/100:undefined}/></label><label>Data prevista do pagamento<input type="date" name="remainingDueDate" required defaultValue={s?.remainingDueDate??''}/></label></>}
 <label>Canal da venda<select name="channel" required defaultValue={s?.channel??''}><option value="">Selecione</option><option value="meeting">Reunião</option><option value="whatsapp">WhatsApp</option></select></label><label>Vendedor responsável<select value={responsible} disabled={!!s||busy} onChange={e=>setResponsible(e.target.value)}>{SALES_TEAM.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
 <label>Vendedor auxiliar<select name="assistantId" defaultValue={s?.assistantId??''}><option value="">Sem auxílio</option>{SALES_TEAM.filter(p=>p.id!==responsible).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>Condições especiais, promessas ou brindes?<select name="hasSpecial" required value={special} onChange={e=>setSpecial(e.target.value)}><option value="">Selecione</option><option value="no">Não houve</option><option value="yes">Sim · descrever</option></select></label>
 {special==='yes'&&<label className="business-wide">Todas as condições acordadas<textarea name="special" required maxLength={10000} defaultValue={s?.special}/></label>}
 <label>Prazo especial acordado?<select name="hasSpecialDeadline" required value={specialDeadline} onChange={e=>setSpecialDeadline(e.target.value)}><option value="">Selecione</option><option value="no">Não</option><option value="yes">Sim</option></select></label><label>Prazos combinados {specialDeadline==='yes'?'· obrigatório':'· suporte pode completar'}<input name="deadlines" required={specialDeadline==='yes'} maxLength={3000} defaultValue={s?.deadlines}/></label>
 <label className="business-wide">Entregas contratadas · suporte pode completar antes de encaminhar<textarea name="deliverables" maxLength={10000} defaultValue={s?.deliverables}/></label>
 </>}
 {documentsOnly&&s&&saleHasDeposit(s)?<div className="business-wide"><DepositBadge sale={s}/>{!s.balancePaidAt&&salePendingAmountCents(s)>0&&<label className="business-check"><input type="checkbox" name="balancePaid"/>Confirmo o recebimento integral do saldo ({money(salePendingAmountCents(s))})</label>}</div>:null}
 {documentsOnly&&documentFields}
 {error&&<p className="business-error business-wide" role="alert">{error}</p>}
 <div className="business-wide business-actions"><button type="button" className="btn" disabled={busy} onClick={close}>Cancelar</button><button className="btn primary" disabled={busy}>{busy?'Salvando documentos…':documentsOnly?'Confirmar documentos':'Confirmar e registrar venda'}</button></div>
 </form></section>;
}
