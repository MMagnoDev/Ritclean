import {dayReview} from './day-review';
import {planStatus,supersededPlan,dayPlanKey,releaseReceipt,FILL_ALERT_MINUTES} from './day-plan';
import {hours,shiftDate,inProduction,revisions,type Workspace} from './model';

export function scorecardReview(w:Workspace,owner:string,day:string,now=new Date().toISOString()){
  const review=dayReview(w,owner,day,now,undefined,true);
  const key=dayPlanKey(owner,day),plan=planStatus(w,owner,day);
  const history=w.fillHistory?.[key]??[], changes=w.planChanges?.[key]??[];
  const receipt=releaseReceipt(w,owner,day);
  const pending=w.activities.filter(a=>a.ownerId===owner&&a.scheduled===day&&inProduction(a)&&!a.correction);
  const cutoff=new Date(shiftDate(day,1)+'T00:00:00-03:00').toISOString();
  const last=changes.filter(c=>c.at<cutoff).at(-1);
  const pendingAtClose=now<cutoff?null:last?.pendingAfter??null;
  // Older schedules lack a point-in-time inventory. Reconstruct known rounds separately.
  const reconstructed=new Set<string>();
  for(const a of w.activities){
    if(a.deleted||a.correction||a.createdAt>=cutoff)continue;
    if(a.ownerId===owner&&a.scheduled===day&&inProduction(a))
      reconstructed.add(a.workKind==='resend'?a.id+':resend:'+(a.resendCount??1):a.id+':round:'+revisions(a));
    for(const d of a.deliveries??[]){
      if(d.scheduled===day&&d.readyBy===owner&&d.readyAt>=cutoff&&!d.returnedAt&&d.countsAsProduction!==false)
        reconstructed.add(d.productionKey??a.id+':round:'+d.round);
    }
  }
  const estimatedPendingAtClose=pendingAtClose===null&&now>=cutoff?reconstructed.size:null;
  const alerts:{source:string;text:string}[]=[...review.alerts];
  for(const cycle of history){
    if(cycle.startedAt&&cycle.releasedAt){
      const wait=(Date.parse(cycle.releasedAt)-Date.parse(cycle.startedAt))/60000;
      if(wait>=FILL_ALERT_MINUTES)alerts.push({source:'Suporte',text:'O preenchimento levou '+hours(wait)+' até a liberação. Conferir quando o designer precisava iniciar.'});
    }
  }
  if(receipt&&plan.remaining)alerts.push({source:'Agenda',text:'A agenda foi liberada e hoje tem '+hours(plan.minutes)+'. Conferir as alterações posteriores à confirmação.'});
  return {review,plan,superseded:supersededPlan(w,owner,day),history,changes,receipt,pendingAtClose,estimatedPendingAtClose,pending:pending.length,alerts};
}
