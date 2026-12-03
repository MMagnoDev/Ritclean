import {dateKey,hours,isHolding,isLeader,inProduction,isClosed,type Workspace} from './model';
import {minimumPlanMinutes} from './production-goals';
import {continuingDay, dayAuthorized,dayPlanKey, FILL_ALERT_MINUTES, PLAN_START, planStatus, plannedMinutesByDay} from './day-plan';
import {correctionRecords,type CorrectionRecord} from './correction-alerts';
import {dayReview} from './day-review';
import {plannedDay,productionAttention} from './production-day';
import {completedMaterials,isWeekday} from './performance';
export type Incident={owner:string;name:string;day:string;source:'Liderança'|'Suporte'|'Colaborador'|'Atividade'|'Correção';correction?:CorrectionRecord;urgent:boolean;title:string;detail:string;action:string;activityId?:string};
export function leadershipAlerts(w:Workspace,from:string,to:string,now=Date.now(),corrections=correctionRecords(w)) {
  const today=dateKey(new Date(now)), stamp=new Date(now).toISOString(),list:Incident[]=[];
  const records=completedMaterials(w.activities);
  const totals=w.planTotals??plannedMinutesByDay(w);
  const format=(at:string)=>new Date(at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  const inside=(day:string)=>day>=from&&day<=to;
  for(const p of w.people.filter(p=>!isHolding(p)&&!isLeader(p))){
    const days=new Set<string>([today]);
    for(const key of [...Object.keys(totals),...Object.keys(w.fillHistory??{})])if(key.startsWith(p.id+'|'))days.add(key.split('|')[1]);
    for(const d of w.workDays??[])if(d.ownerId===p.id)days.add(plannedDay(d));
    for(const a of w.activities)for(const d of a.deliveries??[])if(d.readyBy===p.id)days.add(dateKey(new Date(d.readyAt)));
    for(const day of [...days].filter(inside)){
      const key=dayPlanKey(p.id,day),status=planStatus(w,p.id,day,totals);
      const minimum=minimumPlanMinutes(p.id,day);
      const history=w.fillHistory?.[key]??[],cycle=history.at(-1);
      const add=(source:Incident['source'],urgent:boolean,title:string,detail:string,action:string)=>list.push({owner:p.id,name:p.name,day,source,urgent,title,detail,action});
      const pending=w.activities.some(a=>a.ownerId===p.id&&a.scheduled===day&&inProduction(a));
      const elapsed=cycle?.startedAt?(now-Date.parse(cycle.startedAt))/60000:null;
      const due=day<=today&&(pending||day===today&&isWeekday(day));
      const ongoing=continuingDay(w,p.id,day);
      if(ongoing&&status.remaining&&!status.exempt)add('Atividade',false,'Agenda alterada durante a jornada',
        'A agenda atual tem '+hours(status.minutes)+'. O colaborador pode continuar o dia iniciado.',
        'Conferir as alterações da programação e o saldo disponível.');
      if(!ongoing&&!status.exempt&&!status.released&&(day>=PLAN_START||pending)&&(due||status.minutes||cycle)&&(minimum>0||pending)&&!(day<today&&!pending&&!cycle)) {
        const slow=elapsed!==null&&elapsed>=FILL_ALERT_MINUTES;
        const start=cycle?.startedAt?'Início do preenchimento em '+format(cycle.startedAt)+' · '+hours(elapsed!)+' decorridas.':'Início do preenchimento sem horário registrado.';
        add('Suporte',due||slow,status.remaining?(status.minutes?'Agenda incompleta':'Agenda sem horas planejadas'):'Aguardando “Dia preenchido”',
          (minimum?hours(status.minutes)+' de '+hours(minimum)+'. ':'Dia sem meta de produção. ')+(status.remaining?'Faltam '+hours(status.remaining)+'. ':'')+start,
          slow?'Avaliar a demora na distribuição e definir quem concluirá a liberação.':'Completar a agenda e confirmar a liberação do dia.');
      }
      if(!ongoing&&status.released&&!dayAuthorized(w,p.id,day)&&!w.workDays?.some(d=>d.ownerId===p.id&&plannedDay(d)===day)){
        add('Liderança',due,'Agenda aguarda autorização da liderança',hours(status.minutes)+' confirmadas pelo suporte.','Autorizar o início na coluna do dia em Minha semana.');
      }
      for(const cycle of history){
        if(!cycle.startedAt||!cycle.releasedAt)continue;
        const elapsed=(Date.parse(cycle.releasedAt)-Date.parse(cycle.startedAt))/60000;
        if(elapsed>=FILL_ALERT_MINUTES)add('Suporte',false,'Liberação concluída após '+hours(elapsed),
          'Início em '+format(cycle.startedAt)+(cycle.fullAt?' · '+hours(minimum)+' preenchidas em '+format(cycle.fullAt):'')+' · liberação em '+format(cycle.releasedAt)+'.',
          'Avaliar em qual etapa do preenchimento a equipe precisou esperar.');
      }
      if(day<=today){const review=dayReview(w,p.id,day,stamp,records);for(const a of review.alerts)add(a.source,false,'Revisar fechamento do dia',a.text,'Conferir o fechamento com o responsável.');}
    }
  }
  for(const a of w.activities){
    const p=w.people.find(x=>x.id===a.ownerId);
    if(!p||isLeader(p)||isHolding(p)||!inProduction(a)||isClosed(a)||a.due>=today||!inside(a.scheduled))continue;
    list.push({owner:p.id,name:p.name,day:a.scheduled,source:'Atividade',urgent:true,title:'Atividade em produção com prazo vencido',
      detail:(w.projects.find(x=>x.id===a.projectId)?.name??'Projeto')+' · vencimento em '+a.due.split('-').reverse().join('/')+'.',
      action:'Conferir o prazo e as pendências no card.',activityId:a.id});
  }
  for(const row of corrections){
    if(inside(row.day))list.push({source:'Correção',urgent:false,owner:row.assigned,name:row.name,day:row.day,
      title:row.task,detail:row.instructions,action:'Abrir correção',activityId:row.id,correction:row});
  }
  for(const a of productionAttention(w,now))if(inside(a.productionDay)&&(a.productionDay<PLAN_START||planStatus(w,a.ownerId,a.productionDay,totals).released))list.push({owner:a.ownerId,name:a.name,day:a.productionDay,source:'Colaborador',urgent:true,title:'Próximo trabalho ainda não iniciado',detail:hours(a.minutes)+' desde a última conclusão, com '+a.pending+' atividade(s) pendente(s).',action:'Conferir a pausa ou a disponibilidade do próximo material.'});
  return list.sort((a,b)=>Number(b.urgent)-Number(a.urgent)||b.day.localeCompare(a.day)||a.name.localeCompare(b.name));
}
