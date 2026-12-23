import {applyCommand,dateKey,isHolding,required,validDate,type Workspace} from './model';
import {requireSaleDocuments,saleRequiresDocuments,type Sale} from './commercial';
export function prepareSaleHandoff(w:Workspace,s:Sale,c:Record<string,unknown>,by:string){
 if(s.projectId)throw new Error('Esta venda já foi encaminhada para produção.');
 if(saleRequiresDocuments(s))requireSaleDocuments(s.documents);
 if(c.attested!==true)throw new Error('Confirme pacote, condições, documentos e planejamento.');
 const person=w.people.find(p=>p.id===c.ownerId);if(!person||isHolding(person))throw new Error('Selecione o colaborador de produção.');
 const due=validDate(c.due),scheduled=validDate(c.scheduled),firstDelivery=validDate(c.firstDelivery);
 if(scheduled<dateKey()||scheduled>due||(c.ownerId!=='magno'&&[0,6].includes(new Date(scheduled+'T12:00:00Z').getUTCDay())))throw new Error('Escolha um dia útil de produção, de hoje até o prazo.');
 const next=applyCommand(w,{...c,type:'create',name:s.client,agency:s.agency,phone:s.phone,packageName:s.packageName,hasPromises:s.hasSpecial,specialConditions:s.special,agreedDeadlines:required(c.agreedDeadlines,'os prazos combinados',3000),deliverables:required(c.deliverables,'as entregas contratadas',10000),firstDelivery,due,scheduled,queued:false});
 const p=next.projects.at(-1)!,a=next.activities.at(-1)!;
 // The sale already has a client folder before production starts.
 if(w.projects.some(project=>project.id===s.id))throw new Error('Já existe um projeto vinculado a esta venda.');
 p.id=s.id;a.projectId=s.id;
 if(s.depositCents||s.remainingCents)p.hasDeposit=true;
 p.phone=s.phone;p.clientType=s.clientType;p.color=s.agency==='Clean'?'#c7a186':'#f0c29d';
 if(s.driveFolderId)p.driveFolderId=s.driveFolderId;
 if(s.driveFolderUrl)p.driveFolderUrl=s.driveFolderUrl;
 p.importantNotes='Condições da venda: '+s.special+(s.hasSpecialDeadline?'\nPrazo especial acordado: '+s.deadlines:'');p.importantNotesUpdatedAt=new Date().toISOString();
 next.events.push({id:crypto.randomUUID(),activityId:a.id,at:new Date().toISOString(),text:'Venda '+s.id+' encaminhada pelo suporte: '+by+'. '+(saleRequiresDocuments(s)?'Contrato e comprovante preservados.':'Registro anterior liberado da exigência de documentos. Anexos existentes preservados.')});
 return {workspace:next,projectId:p.id};
}
