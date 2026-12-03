import {dateKey,validDate,shiftDate,required,uid} from './model';
import {cents} from './commercial';
export type Bill={sourceUrl?:string;recurrence?:'monthly'|'once';category?:'expense'|'refund';dueDate?:string;agency?:string;clientName?:string;id:string;name:string;amountCents:number|null;dueDay:number|null;notes:string;active:boolean};
export type Payments={bills:Bill[];paid:{billId:string;month:string;at:string;by:string}[]};
export const emptyPayments=():Payments=>({bills:[{id:'chatgpt',name:'ChatGPT',amountCents:null,dueDay:null,notes:'Confirmar valor real da assinatura e dia de vencimento.',active:true}],paid:[]});
export function billDue(month:string,day:number){const [y,m]=month.split('-').map(Number),last=new Date(Date.UTC(y,m,0)).getUTCDate();return month+'-'+String(Math.min(day,last)).padStart(2,'0');}
export function paymentRows(w:Payments,month:string){return w.bills.filter(b=>b.active&&(b.recurrence!=='once'||b.amountCents===null||!b.dueDate||b.dueDate.startsWith(month+'-'))).map(b=>({...b,due:b.recurrence==='once'?b.dueDate??null:b.dueDay?billDue(month,b.dueDay):null,paid:w.paid.some(p=>p.billId===b.id&&(b.recurrence==='once'||p.month===month))}));}
export function paymentAlerts(w:Payments,today=dateKey()){
 const tomorrow=shiftDate(today,1),months=[...new Set([today.slice(0,7),tomorrow.slice(0,7)])];
 return months.flatMap(m=>paymentRows(w,m)).filter(b=>!b.paid&&b.amountCents!==null&&(b.due===today||b.due===tomorrow)).map(b=>({id:b.id,name:b.name,amountCents:b.amountCents,due:b.due,when:b.due===today?'today':'tomorrow'}));
}
export function paymentCommand(previous:Payments,c:Record<string,unknown>,by:string,at=new Date().toISOString()):Payments{
 const w=structuredClone(previous);
 if(c.type==='saveBill'){
  const old=c.id?w.bills.find(b=>b.id===c.id):undefined;if(c.id&&!old)throw new Error('Pagamento não encontrado.');
  const recurrence=c.recurrence??old?.recurrence??'monthly',category=c.category??old?.category??'expense';
  if(!['once','monthly'].includes(String(recurrence))||!['expense','refund'].includes(String(category)))throw new Error('Selecione tipo e frequência válidos.');
  if(category==='refund'&&recurrence!=='once')throw new Error('Reembolsos são pagamentos pontuais, sem recorrência.');
  const day=recurrence==='monthly'?Number(c.dueDay):null,dueDate=recurrence==='once'?validDate(c.dueDate):undefined;
  if(recurrence==='monthly'&&(!Number.isInteger(day)||Number(day)<1||Number(day)>31))throw new Error('Escolha um vencimento de 1 a 31.');
  if(old&&w.paid.some(p=>p.billId===old.id)&&(old.recurrence??'monthly')!==recurrence)throw new Error('Um pagamento com quitação registrada deve manter sua frequência. Cadastre outro pagamento.');
  const agency=typeof c.agency==='string'?c.agency:old?.agency;
  if(agency&&!['Clean','Minimum'].includes(agency))throw new Error('Selecione Clean ou Minimum.');
  const clientName=category==='refund'?required(c.clientName,'o cliente do reembolso',160):undefined;
  const b:Bill={sourceUrl:old?.sourceUrl,recurrence:recurrence as 'monthly'|'once',category:category as 'expense'|'refund',dueDate,agency,clientName,id:old?.id??uid(),name:required(c.name,'o nome da conta',160),amountCents:cents(c.amount,'o valor do pagamento',true),dueDay:day,notes:typeof c.notes==='string'?c.notes.slice(0,3000):'',active:true};
  if(old)w.bills[w.bills.indexOf(old)]=b;else w.bills.push(b);return w;
 }
 const b=w.bills.find(b=>b.id===c.id);if(!b)throw new Error('Pagamento não encontrado.');
 if(c.type==='deactivateBill'){b.active=false;return w;}
 if(c.type==='paid'||c.type==='unpaid'){
  const month=required(c.month,'o mês');validDate(month+'-01');
  if(b.recurrence==='once'&&month!==b.dueDate?.slice(0,7))throw new Error('Use o mês do vencimento deste pagamento pontual.');
  if(c.type==='paid'&&(b.amountCents===null||!(b.recurrence==='once'?b.dueDate:b.dueDay)))throw new Error('Preencha o valor e vencimento antes de quitar.');
  w.paid=w.paid.filter(p=>p.billId!==b.id||p.month!==month);if(c.type==='paid')w.paid.push({billId:b.id,month,at,by});return w;
 }
 throw new Error('Ação de pagamento inválida.');
}
