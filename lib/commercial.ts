import {dateKey,required,validDate,PACKAGES,weekStart,shiftDate,uid} from './model';
export const SALES_TEAM=[{id:'raquel',name:'Raquel',role:'Líder comercial'},{id:'gustavo',name:'Gustavo',role:'Vendedor'},{id:'mariana',name:'Mariana',role:'Vendedora'},{id:'stefanie',name:'Stefanie',role:'Vendedora'}];
export const CREDIT_BASE_PERCENT=5;
export type Fee={installments:number;percent:number;fixedCents:number};
export type SaleDocument={key:string;name:string;size:number;mime:string;at:string;url?:string;notApplicable?:boolean};
export type SaleDocuments={contract?:SaleDocument;receipt?:SaleDocument;creditReceipt?:SaleDocument};
export type SaleDocumentsExemption={policy:'existing-sales-2026-11-25';at:string;reason:string};
export type MonthlyAdjustment={amountCents:number;registeredGrossCents:number;targetGrossCents:number;at:string;reason:string;basis?:'gross'|'net';registeredNetCents?:number;targetNetCents?:number;netConversion?:{version:1;at:string;previousAmountCents:number;baselineSaleIds:string[];baselineGrossCents:number;baselineNetCents:number;baselineFeeCents:number;reason:string}};
export type Sale={journeyUrl?:string;driveFolderId?:string;driveFolderUrl?:string;id:string;day:string;client:string;phone:string;agency:'Clean'|'Minimum';clientType:'new'|'legacy';packageName:string;packageCents:number;grossCents:number;method:'cash'|'credit'|'mixed';pixCents?:number;depositCents?:number;balancePaidAt?:string;installments:number;channel:'meeting'|'whatsapp';sellerId:string;assistantId:string;hasSpecial:boolean;special:string;hasSpecialDeadline:boolean;deadlines:string;deliverables:string;feeCents:number|null;netCents:number|null;feeSnapshot:Fee|null;createdAt:string;updatedAt:string;projectId?:string;documents?:SaleDocuments;previousDocuments?:{kind:keyof SaleDocuments;file:SaleDocument}[];documentsConfirmedAt?:string;documentsExemption?:SaleDocumentsExemption;handoff?:{at:string;by:string}};
export type Close={day:string;sellerId:string;count:number;at:string;by:string};
export type Commercial={feePolicyVersion?:number;feeReset?:{at:string;previousFees:Fee[];previousAmounts:{id:string;feeCents:number|null;netCents:number|null;feeSnapshot:Fee|null}[]};commercialReconciliation?:{version:1;at:string;exemptedSaleIds:string[]};monthlyAdjustments?:Record<string,MonthlyAdjustment>;lastHandoffId?:string;goals?:Record<string,{monthlyCents:number;by:string;at:string}>;sales:Sale[];fees:Fee[];closed:Close[];reopens:{day:string;sellerId:string;by:string;reason:string;at:string}[]};
export const creditFees=():Fee[]=>Array.from({length:24},(_,i)=>({installments:i+1,percent:CREDIT_BASE_PERCENT+i+1,fixedCents:0}));
export const emptyCommercial=():Commercial=>({feePolicyVersion:2,sales:[],fees:creditFees(),closed:[],reopens:[]});
export function saleAmounts(grossCents:number,method:Sale['method'],installments:number,pixCents=0){
 const feeSnapshot={installments:method==='cash'?1:installments,percent:method==='cash'?0:CREDIT_BASE_PERCENT+installments,fixedCents:0};
 const feeCents=Math.round((grossCents-(method==='mixed'?pixCents:0))*feeSnapshot.percent/100);return {feeSnapshot,feeCents,netCents:grossCents-feeCents};
}
const validSaleAmount=(value:unknown,grossCents:number):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0&&value<=grossCents;
export function saleNetCents(s:Sale):number{
 const grossCents=Number.isSafeInteger(s.grossCents)&&s.grossCents>=0?s.grossCents:0;
 if(validSaleAmount(s.netCents,grossCents))return s.netCents;
 if(validSaleAmount(s.feeCents,grossCents))return grossCents-s.feeCents;
 if(s.method==='cash')return grossCents;
 if((s.method==='credit'||s.method==='mixed'&&validSaleAmount(s.pixCents,grossCents)&&s.pixCents>0&&s.pixCents<grossCents)&&Number.isInteger(s.installments)&&s.installments>=1&&s.installments<=24)return saleAmounts(grossCents,s.method,s.installments,s.pixCents).netCents;
 // Malformed legacy payment data must not overstate net revenue as gross.
 return 0;
}
// One-time owner-requested migrations. Independent markers preserve a fee reset
// already applied while allowing the later document and revenue reconciliation.
export function upgradeCommercial(previous:Commercial,at=new Date().toISOString()):Commercial{
 const previousAdjustment=previous.monthlyAdjustments?.['2026-11'],netReady=!previousAdjustment||previousAdjustment.basis==='net'||previousAdjustment.netConversion?.version===1;
 if(previous.feePolicyVersion===2&&previous.commercialReconciliation?.version===1&&netReady)return previous;
 const w=structuredClone(previous);
 if(w.feePolicyVersion!==2){
  w.feeReset={at,previousFees:structuredClone(w.fees),previousAmounts:w.sales.map(({id,feeCents,netCents,feeSnapshot})=>({id,feeCents,netCents,feeSnapshot}))};
  w.fees=creditFees();w.feePolicyVersion=2;for(const s of w.sales)Object.assign(s,saleAmounts(s.grossCents,s.method,s.installments,s.pixCents));
 }
 if(w.commercialReconciliation?.version!==1){
  const reason='Liberação das vendas já registradas, autorizada pelo proprietário em 25/11/2026.';
  for(const s of w.sales)s.documentsExemption={policy:'existing-sales-2026-11-25',at,reason};
  w.commercialReconciliation={version:1,at,exemptedSaleIds:w.sales.map(s=>s.id)};
  const registeredGrossCents=w.sales.filter(s=>s.day?.slice(0,7)==='2026-11').reduce((total,s)=>total+s.grossCents,0),targetGrossCents=6164683;
  w.monthlyAdjustments={...w.monthlyAdjustments,'2026-11':{amountCents:targetGrossCents-registeredGrossCents,registeredGrossCents,targetGrossCents,at,reason:'Acerto do total de novembro para R$ 61.646,83, informado pelo proprietário em 25/11/2026. Novas vendas somam ao total.'}};
 }
 const adjustment=w.monthlyAdjustments?.['2026-11'];
 if(adjustment&&adjustment.basis!=='net'&&adjustment.netConversion?.version!==1){
  // Convert only the sales included in the original confirmed balance. Later
  // registrations stay outside this baseline and add their own net revenue.
  const ids=new Set(w.commercialReconciliation?.exemptedSaleIds??[]),baseline=w.sales.filter(s=>ids.has(s.id)&&s.day?.slice(0,7)==='2026-11');
  const baselineGrossCents=baseline.reduce((n,s)=>n+s.grossCents,0),baselineNetCents=baseline.reduce((n,s)=>n+saleNetCents(s),0),baselineFeeCents=baselineGrossCents-baselineNetCents,previousAmountCents=adjustment.amountCents;
  adjustment.amountCents=previousAmountCents+baselineFeeCents;adjustment.basis='net';adjustment.registeredNetCents=baselineNetCents;adjustment.targetNetCents=adjustment.targetGrossCents;
  adjustment.netConversion={version:1,at,previousAmountCents,baselineSaleIds:baseline.map(s=>s.id),baselineGrossCents,baselineNetCents,baselineFeeCents,reason:'Saldo confirmado preservado na base líquida. Conversão restrita às vendas do ajuste original; vendas posteriores somam seu líquido normalmente.'};
 }
 return w;
}
export const seller=(id:unknown)=>{if(!SALES_TEAM.some(p=>p.id===id))throw new Error('Selecione um vendedor cadastrado.');return String(id);};
export function cents(value:unknown,label='o valor',allowZero=false){if(typeof value!=='number'&&typeof value!=='string'||String(value).trim()==='')throw new Error('Informe '+label+'.');const n=Number(value);if(!Number.isFinite(n)||n<(allowZero?0:0.01)||n>10000000)throw new Error('Informe '+label+' corretamente.');return Math.round(n*100);}
const choice=<T extends string>(value:unknown,values:readonly T[],label:string):T=>{if(!values.includes(value as T))throw new Error('Selecione '+label+'.');return value as T;};
const yes=(v:unknown,label:string)=>{if(!['yes','no'].includes(String(v)))throw new Error('Informe '+label+'.');return v==='yes';};
export const saleDocumentKinds=['contract','receipt','creditReceipt'] as const;
export function saleDocumentLabel(kind:typeof saleDocumentKinds[number],mixed=false){
 return kind==='contract'?'Contrato':kind==='creditReceipt'?'Comprovante do crédito':mixed?'Comprovante do Pix':'Comprovante de pagamento';
}
export function requireSaleDocuments(documents?:SaleDocuments){if(!documents?.contract||!documents.receipt)throw new Error('Anexe o contrato e o comprovante de pagamento.');}
export const saleRequiresDocuments=(sale?:Sale)=>sale?.documentsExemption?.policy!=='existing-sales-2026-11-25';
export const saleDocumentsComplete=(sale:Sale)=>!saleRequiresDocuments(sale)||!!(sale.documents?.contract&&sale.documents.receipt);
export function saleDraft(c:Record<string,unknown>,_fees:Fee[],previous?:Sale,at=new Date().toISOString()):Sale{
 const day=validDate(c.day);if(day>dateKey(new Date(at)))throw new Error('Não cadastre venda em uma data futura.');
 const sellerId=seller(c.sellerId),assistantId=c.assistantId?seller(c.assistantId):'';if(sellerId===assistantId)throw new Error('O vendedor auxiliar deve ser outra pessoa.');
 const method=choice(c.method,['cash','credit','mixed'],'a forma de pagamento'),installments=method==='cash'?1:Number(c.installments);if(!Number.isInteger(installments)||installments<1||installments>24)throw new Error('Informe de 1 a 24 parcelas.');
 const phone=required(c.phone,'o telefone',35);if(phone.replace(/\D/g,'').length<8)throw new Error('Informe um telefone válido com DDD.');
 const hasSpecial=yes(c.hasSpecial,'se houve condição especial'),hasSpecialDeadline=yes(c.hasSpecialDeadline,'se houve prazo especial');
 const grossCents=cents(c.gross,'o valor vendido'),packageCents=cents(c.packageValue,'o valor do pacote');
 const pixCents=method==='mixed'?cents(c.pix,'a parte no Pix'):undefined;
 if(pixCents!==undefined&&pixCents>=grossCents)throw new Error('A parte no Pix deve deixar um valor positivo no crédito.');
 const depositCents=c.hasDeposit===undefined?previous?.depositCents:c.hasDeposit==='yes'?cents(c.deposit,'a entrada recebida'):undefined;
 if(depositCents!==undefined&&depositCents>=grossCents)throw new Error('A entrada deve ser menor que o valor vendido.');
 return {...previous,pixCents,depositCents,balancePaidAt:depositCents===previous?.depositCents&&grossCents===previous?.grossCents?previous.balancePaidAt:undefined,id:previous?.id??uid(),createdAt:previous?.createdAt??at,updatedAt:at,day,client:required(c.client,'o nome do cliente',160),phone,agency:choice(c.agency,['Clean','Minimum'],'a agência'),clientType:choice(c.clientType,['new','legacy'],'cliente antigo ou novo'),packageName:choice(c.packageName,PACKAGES,'o pacote vendido'),packageCents,grossCents,method,installments,channel:choice(c.channel,['meeting','whatsapp'],'reunião ou WhatsApp'),sellerId,assistantId,hasSpecial,special:hasSpecial?required(c.special,'todas as condições, promessas e brindes',10000):'Nenhuma condição especial declarada.',hasSpecialDeadline,deadlines:hasSpecialDeadline?required(c.deadlines,'o prazo especial combinado',3000):String(c.deadlines??'').trim().slice(0,3000),deliverables:String(c.deliverables??'').trim().slice(0,10000),...saleAmounts(grossCents,method,installments,pixCents)};
}
// A recorded sale is already closed; old day attestations are audit only.
export const isSaleClosed=(_w:Commercial,_s:Sale)=>true;
export function commercialCommand(previous:Commercial,c:Record<string,unknown>,leaderName:string|null,at=new Date().toISOString()):Commercial{
 const w=structuredClone(upgradeCommercial(previous,at));
 if(c.type==='saveSale'){
  const old=c.id?w.sales.find(s=>s.id===c.id):undefined;if(c.id&&!old)throw new Error('Venda não encontrada.');
  if(old?.projectId)throw new Error('Venda já encaminhada. Atualize os documentos pelo botão Documentos; ajuste a produção no projeto.');
  const s=saleDraft(c,w.fees,old,at);
  if(old)w.sales[w.sales.indexOf(old)]=s;else w.sales.push(s);return w;
 }
 if(c.type==='closeDay'||c.type==='reopenDay')throw new Error('Toda venda registrada já conta nos resultados. O fechamento diário foi dispensado.');
 if(!leaderName)throw new Error('Acesso de liderança necessário.');
 if(c.type==='renameSale'){
  const sale=w.sales.find(s=>s.id===c.id);if(!sale)throw new Error('Venda não encontrada.');
  if(sale.projectId)throw new Error('Venda já encaminhada. Edite o nome diretamente no card do projeto.');
  const name=required(c.client,'o nome do cliente',120);
  if(name!==sale.client){sale.client=name;sale.updatedAt=at;}
  return w;
 }
 if(c.type==='setGoal'){
  const month=String(c.month);if(!/^\d{4}-\d{2}$/.test(month))throw new Error('Mês inválido.');validDate(month+'-01');
  w.goals={...w.goals,[month]:{monthlyCents:cents(c.monthly,'a meta mensal'),by:leaderName,at}};return w;
 }
 if(c.type==='setFee')throw new Error('Taxas padronizadas: 5% no crédito + 1% por parcela. Não há desconto fixo em reais. Atualize a página.');
 throw new Error('Ação comercial inválida.');
}
export function commercialTotals(w:Commercial,day:string){
 const sales=w.sales,start=weekStart(day),end=shiftDate(start,6);
 const sum=(list:Sale[])=>{const netCents=list.reduce((n,s)=>n+saleNetCents(s),0);return {count:list.length,grossCents:list.reduce((n,s)=>n+s.grossCents,0),netCents,totalCents:netCents,feesCents:list.reduce((n,s)=>n+(validSaleAmount(s.feeCents,s.grossCents)?s.feeCents:s.grossCents-saleNetCents(s)),0)};};
 const month=sum(sales.filter(s=>s.day.slice(0,7)===day.slice(0,7))),adjustmentCents=w.monthlyAdjustments?.[day.slice(0,7)]?.amountCents??0;
 return {day:sum(sales.filter(s=>s.day===day)),week:sum(sales.filter(s=>s.day>=start&&s.day<=end)),month:{...month,totalCents:month.netCents+adjustmentCents,netCents:month.netCents+adjustmentCents,registeredGrossCents:month.grossCents,registeredNetCents:month.netCents,adjustmentCents},sellers:SALES_TEAM.map(p=>{const month=sales.filter(s=>s.day.slice(0,7)===day.slice(0,7)),owned=month.filter(s=>s.sellerId===p.id);return {...p,...sum(owned),solo:owned.filter(s=>!s.assistantId).length,withHelp:owned.filter(s=>s.assistantId).length,assisted:month.filter(s=>s.assistantId===p.id).length};})};
}
