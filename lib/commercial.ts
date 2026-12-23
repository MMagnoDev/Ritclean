import {dateKey,required,validDate,PACKAGES,weekStart,shiftDate,uid} from './model';
export const SALES_TEAM=[{id:'raquel',name:'Raquel',role:'Líder comercial'},{id:'gustavo',name:'Gustavo',role:'Vendedor'},{id:'mariana',name:'Mariana',role:'Vendedora'},{id:'stefanie',name:'Stefanie',role:'Vendedora'},{id:'alice',name:'Alice',role:'Pós-venda'}];
export const CREDIT_BASE_PERCENT=5;
export type Fee={installments:number;percent:number;fixedCents:number};
export type SaleDocument={key:string;name:string;size:number;mime:string;at:string;url?:string;notApplicable?:boolean};
export type SaleDocuments={contract?:SaleDocument;receipt?:SaleDocument;creditReceipt?:SaleDocument};
export type SaleDocumentsExemption={policy:'existing-sales-2026-11-25';at:string;reason:string};
export type MonthlyAdjustment={amountCents:number;registeredGrossCents:number;targetGrossCents:number;at:string;reason:string;basis?:'gross'|'net';registeredNetCents?:number;targetNetCents?:number;netConversion?:{version:1;at:string;previousAmountCents:number;baselineSaleIds:string[];baselineGrossCents:number;baselineNetCents:number;baselineFeeCents:number;reason:string}};
export type Sale={birthDate?:string;journeyUrl?:string;driveFolderId?:string;driveFolderUrl?:string;id:string;day:string;client:string;phone:string;agency:'Clean'|'Minimum';clientType:'new'|'legacy';packageName:string;packageCents:number;grossCents:number;method:'cash'|'credit'|'mixed';pixCents?:number;depositCents?:number;remainingCents?:number;remainingDueDate?:string;balancePaidAt?:string;balancePaidDay?:string;balancePaidFeeCents?:number;balancePaidNetCents?:number;installments:number;channel:'meeting'|'whatsapp';sellerId:string;assistantId:string;hasSpecial:boolean;special:string;hasSpecialDeadline:boolean;deadlines:string;deliverables:string;feeCents:number|null;netCents:number|null;feeSnapshot:Fee|null;createdAt:string;updatedAt:string;projectId?:string;documents?:SaleDocuments;previousDocuments?:{kind:keyof SaleDocuments;file:SaleDocument}[];documentsConfirmedAt?:string;documentsExemption?:SaleDocumentsExemption;handoff?:{at:string;by:string}};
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
 const grossCents=cents(c.gross,'o valor efetuado'),packageCents=cents(c.packageValue,'o valor do pacote');
 const pixCents=method==='mixed'?cents(c.pix,'a parte no Pix'):undefined;
 if(pixCents!==undefined&&pixCents>=grossCents)throw new Error('A parte no Pix deve deixar um valor positivo no crédito.');
 let depositCents=previous?.depositCents,remainingCents=previous?.remainingCents,remainingDueDate=previous?.remainingDueDate;
 if(c.hasDeposit==='yes'){
  const hasRemainingInput=c.remaining!==undefined&&String(c.remaining).trim()!=='';
  if(hasRemainingInput||c.deposit===undefined){
   remainingCents=cents(c.remaining,'o valor faltante');
   if(typeof c.remainingDueDate!=='string'||!c.remainingDueDate.trim())throw new Error('Informe a data prevista do pagamento.');
   remainingDueDate=validDate(c.remainingDueDate);
   depositCents=grossCents;
  }else{
   depositCents=cents(c.deposit,'a entrada recebida');
   if(depositCents>=grossCents)throw new Error('A entrada deve ser menor que o valor vendido.');
   remainingCents=undefined;remainingDueDate=undefined;
  }
 }else if(c.hasDeposit==='no'){
  depositCents=undefined;remainingCents=undefined;remainingDueDate=undefined;
 }
 const rawBirth=typeof c.birthDate==='string'?c.birthDate.trim():'';
 const birthDate=rawBirth?validDate(rawBirth):undefined;
 if(birthDate&&birthDate>dateKey(new Date(at)))throw new Error('Não cadastre data de nascimento futura.');
 const samePayment=depositCents===previous?.depositCents&&remainingCents===previous?.remainingCents&&grossCents===previous?.grossCents;
 return {...previous,birthDate,pixCents,depositCents,remainingCents,remainingDueDate,balancePaidAt:samePayment?previous?.balancePaidAt:undefined,balancePaidDay:samePayment?previous?.balancePaidDay:undefined,balancePaidFeeCents:samePayment?previous?.balancePaidFeeCents:undefined,balancePaidNetCents:samePayment?previous?.balancePaidNetCents:undefined,id:previous?.id??uid(),createdAt:previous?.createdAt??at,updatedAt:at,day,client:required(c.client,'o nome do cliente',160),phone,agency:choice(c.agency,['Clean','Minimum'],'a agência'),clientType:choice(c.clientType,['new','legacy'],'cliente antigo ou novo'),packageName:choice(c.packageName,PACKAGES,'o pacote vendido'),packageCents,grossCents,method,installments,channel:choice(c.channel,['meeting','whatsapp'],'reunião ou WhatsApp'),sellerId,assistantId,hasSpecial,special:hasSpecial?required(c.special,'todas as condições, promessas e brindes',10000):'Nenhuma condição especial declarada.',hasSpecialDeadline,deadlines:hasSpecialDeadline?required(c.deadlines,'o prazo especial combinado',3000):String(c.deadlines??'').trim().slice(0,3000),deliverables:String(c.deliverables??'').trim().slice(0,10000),...saleAmounts(grossCents,method,installments,pixCents)};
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
 if(c.type==='setBirthDate'){
  const s=w.sales.find(x=>x.id===c.id);if(!s)throw new Error('Venda não encontrada.');
  const raw=typeof c.birthDate==='string'?c.birthDate.trim():'';
  const birthDate=raw?validDate(raw):undefined;
  if(birthDate&&birthDate>dateKey(new Date(at)))throw new Error('Não cadastre data de nascimento futura.');
  s.birthDate=birthDate;s.updatedAt=at;return w;
 }
 if(c.type==='paySaleBalance'){
  const s=w.sales.find(x=>x.id===c.id);if(!s)throw new Error('Venda não encontrada.');
  if(!saleHasDeposit(s)||s.balancePaidAt)throw new Error('Esta venda não possui saldo pendente.');
  s.balancePaidAt=at;
  s.balancePaidDay=dateKey(new Date(at));
  if(s.remainingCents&&s.remainingCents>0){
   s.balancePaidFeeCents=0;
   s.balancePaidNetCents=s.remainingCents;
  }
  s.updatedAt=at;return w;
 }
 if(c.type==='closeDay'||c.type==='reopenDay')throw new Error('Toda venda registrada já conta nos resultados. O fechamento diário foi dispensado.');
 if(!leaderName)throw new Error('Acesso de liderança necessário.');
 if(c.type==='deleteSale'){
  const index=w.sales.findIndex(s=>s.id===c.id);if(index===-1)throw new Error('Venda não encontrada.');
  if(w.sales[index].projectId)throw new Error('Venda já encaminhada à produção. Exclua o card diretamente no projeto.');
  w.sales.splice(index,1);return w;
 }
 if(c.type==='setGoal'){
  const month=String(c.month);if(!/^\d{4}-\d{2}$/.test(month))throw new Error('Mês inválido.');validDate(month+'-01');
  w.goals={...w.goals,[month]:{monthlyCents:cents(c.monthly,'a meta mensal'),by:leaderName,at}};return w;
 }
 if(c.type==='setFee')throw new Error('Taxas padronizadas: 5% no crédito + 1% por parcela. Não há desconto fixo em reais. Atualize a página.');
 throw new Error('Ação comercial inválida.');
}
export const saleHasDeposit=(s?:Sale)=>Boolean(s&&(s.remainingCents||s.depositCents));
export function salePendingAmountCents(s:Sale):number{
 if(s.balancePaidAt)return 0;
 if(s.remainingCents&&s.remainingCents>0)return s.remainingCents;
 if(s.depositCents&&s.depositCents>0&&s.grossCents>s.depositCents)return s.grossCents-s.depositCents;
 return 0;
}
export type PendingPaymentAlert={saleId:string;client:string;phone:string;agency:Sale['agency'];sellerId:string;paidCents:number;remainingCents:number;dueDate?:string;daysUntil:number|null;overdue:boolean};
export function pendingPaymentAlerts(sales:Sale[],today=dateKey()):PendingPaymentAlert[]{
 const todayMs=Date.parse(today+'T12:00:00Z');
 return sales.flatMap(s=>{
  const remainingCents=salePendingAmountCents(s);
  if(remainingCents<=0)return [];
  const daysUntil=s.remainingDueDate?Math.round((Date.parse(s.remainingDueDate+'T12:00:00Z')-todayMs)/86400000):null;
  const overdue=Boolean(s.remainingDueDate&&s.remainingDueDate<today);
  return [{saleId:s.id,client:s.client,phone:s.phone,agency:s.agency,sellerId:s.sellerId,paidCents:s.remainingCents?s.grossCents:(s.depositCents??0),remainingCents,dueDate:s.remainingDueDate,daysUntil,overdue}];
 }).sort((a,b)=>{
  if(a.dueDate&&!b.dueDate)return -1;
  if(!a.dueDate&&b.dueDate)return 1;
  if(a.dueDate&&b.dueDate){const cmp=a.dueDate.localeCompare(b.dueDate);if(cmp!==0)return cmp;}
  return a.client.localeCompare(b.client);
 });
}
export function commercialTotals(w:Commercial,day:string){
 const sales=w.sales,start=weekStart(day),end=shiftDate(start,6);
 const paidDayOf=(s:Sale)=>s.balancePaidDay??(s.balancePaidAt?dateKey(new Date(s.balancePaidAt)):undefined);
 const sum=(list:Sale[],balances:Sale[]=[])=>{
  const balGross=balances.reduce((n,s)=>n+(s.remainingCents??0),0);
  const balFees=balances.reduce((n,s)=>n+(s.balancePaidFeeCents??0),0);
  const balNet=balances.reduce((n,s)=>n+(s.balancePaidNetCents??s.remainingCents??0),0);
  const netCents=list.reduce((n,s)=>n+saleNetCents(s),0)+balNet;
  return {count:list.length,grossCents:list.reduce((n,s)=>n+s.grossCents,0)+balGross,netCents,totalCents:netCents,feesCents:list.reduce((n,s)=>n+(validSaleAmount(s.feeCents,s.grossCents)?s.feeCents:s.grossCents-saleNetCents(s)),0)+balFees};
 };
 const balancesIn=(match:(d:string)=>boolean)=>sales.filter(s=>{if(!(s.remainingCents&&s.remainingCents>0&&s.balancePaidAt))return false;const d=paidDayOf(s);return Boolean(d&&match(d));});
 const month=sum(sales.filter(s=>s.day.slice(0,7)===day.slice(0,7)),balancesIn(d=>d.slice(0,7)===day.slice(0,7))),adjustmentCents=w.monthlyAdjustments?.[day.slice(0,7)]?.amountCents??0;
 return {day:sum(sales.filter(s=>s.day===day),balancesIn(d=>d===day)),week:sum(sales.filter(s=>s.day>=start&&s.day<=end),balancesIn(d=>d>=start&&d<=end)),month:{...month,totalCents:month.netCents+adjustmentCents,netCents:month.netCents+adjustmentCents,registeredGrossCents:month.grossCents,registeredNetCents:month.netCents,adjustmentCents},sellers:SALES_TEAM.map(p=>{const monthSales=sales.filter(s=>s.day.slice(0,7)===day.slice(0,7)),owned=monthSales.filter(s=>s.sellerId===p.id),ownedBalances=balancesIn(d=>d.slice(0,7)===day.slice(0,7)).filter(s=>s.sellerId===p.id);return {...p,...sum(owned,ownedBalances),solo:owned.filter(s=>!s.assistantId).length,withHelp:owned.filter(s=>s.assistantId).length,assisted:monthSales.filter(s=>s.assistantId===p.id).length};})};
}
export type BirthdayReminder={saleId:string;client:string;phone:string;agency:Sale['agency'];sellerId:string;birthDate:string;nextBirthday:string;daysUntil:number};
export function upcomingBirthdays(sales:Sale[],today=dateKey(),windowDays=7):BirthdayReminder[]{
 const todayMs=Date.parse(today+'T12:00:00Z'),year=Number(today.slice(0,4));
 const seen=new Set<string>(),items:BirthdayReminder[]=[];
 for(const s of [...sales].reverse()){
  if(!s.birthDate||!/^\d{4}-\d{2}-\d{2}$/.test(s.birthDate))continue;
  const dedup=s.client.trim().toLowerCase()+'|'+s.birthDate;
  if(seen.has(dedup))continue;seen.add(dedup);
  const mmdd=s.birthDate.slice(4);
  const candidate=(y:number)=>{const iso=y+mmdd;const d=new Date(iso+'T12:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===iso?iso:y+'-02-28';};
  let nextBirthday=candidate(year);
  if(nextBirthday<today)nextBirthday=candidate(year+1);
  const daysUntil=Math.round((Date.parse(nextBirthday+'T12:00:00Z')-todayMs)/86400000);
  if(daysUntil>=0&&daysUntil<=windowDays)items.push({saleId:s.id,client:s.client,phone:s.phone,agency:s.agency,sellerId:s.sellerId,birthDate:s.birthDate,nextBirthday,daysUntil});
 }
 return items.sort((a,b)=>a.daysUntil-b.daysUntil||a.client.localeCompare(b.client));
}
