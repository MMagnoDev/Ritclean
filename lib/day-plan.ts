import {hours, inProduction, isHolding, isLeader, revisions, validDate, type Activity, type Command, type Workspace} from './model.ts';

import {isWeekday, minimumPlanMinutes} from './production-goals.ts';
export {DAILY_MINIMUM, PLAN_START} from './production-goals.ts';
export const FILL_ALERT_MINUTES = 60;
export const needsLeaderApproval = (day:string) => day >= '2026-12-01' && isWeekday(day);
export type LeaderApproval = {at:string; by:string; minutes:number};
export type FillCycle = {leaderApproval?:LeaderApproval;startedAt?: string; fullAt?: string; releasedAt?: string; releasedMinutes?:number; releasedBy?:string};
export type DayRelease = {leaderApproval?:LeaderApproval; at: string; by: string; minutes?:number};
export type PlanChange={at:string;action:string;by?:string;activityId?:string;before:number;after:number;pendingBefore:number;pendingAfter:number};
export function releaseReceipt(w:Workspace, owner:string, day:string, before?:string) {
  const key=dayPlanKey(owner,day), release=w.dayReleases?.[key];
  if(release&&(!before||release.at<=before))return release;
  const cycle=w.fillHistory?.[key]?.filter(c=>c.releasedAt&&(!before||c.releasedAt<=before)).at(-1);
  return cycle?.releasedAt?{at:cycle.releasedAt,by:cycle.releasedBy,minutes:cycle.releasedMinutes,leaderApproval:cycle.leaderApproval}:undefined;
}
export const dayPlanKey = (owner: string, day: string) => owner + '|' + day;

// A finished round keeps its original owner, schedule and weight even after the card moves.
export function plannedRounds(a:Activity){
    const rounds = new Map<string, {owner: string; day: string; minutes: number}>();
    for (const d of a.deliveries ?? []) {
      if (d.returnedAt || d.countsAsProduction === false || !d.scheduled || d.productionMinutes == null) continue;
      const key = d.productionKey ?? a.id + ':round:' + d.round;
      if (!rounds.has(key)) rounds.set(key, {owner: d.readyBy, day: d.scheduled, minutes: d.productionMinutes});
    }
    if (inProduction(a)) {
      const key = a.workKind === 'resend' ? a.id + ':resend:' + (a.resendCount ?? 1) : a.id + ':round:' + revisions(a);
      rounds.set(key, {owner: a.ownerId, day: a.scheduled, minutes: a.estimate});
    }
    return rounds;
}
// A prior delivery may still carry the old schedule after being returned or moved.
export function supersededPlan(w:Workspace,owner:string,day:string){
  let returned=0,reassigned=0;
  for(const a of w.activities){
    if(a.deleted||a.correction)continue;
    const eligible=plannedRounds(a),seen=new Set<string>();
    for(const d of a.deliveries??[]){
      if(d.readyBy!==owner||d.scheduled!==day||d.countsAsProduction===false||d.productionMinutes==null)continue;
      const id=d.productionKey??a.id+':round:'+d.round;
      const row=eligible.get(id);
      if(seen.has(id)||row?.owner===owner&&row.day===day)continue;
      seen.add(id);
      if(d.returnedAt)returned+=d.productionMinutes;else reassigned+=d.productionMinutes;
    }
  }
  return {returned,reassigned};
}
export function plannedMinutesByDay(w: Pick<Workspace,'activities'>) {
  const totals: Record<string, number> = {};
  for (const a of w.activities) {
    if (a.deleted || a.correction) continue;
    const rounds=plannedRounds(a);
    for (const entry of rounds.values()) {
      const key = dayPlanKey(entry.owner, entry.day);
      totals[key] = (totals[key] ?? 0) + entry.minutes;
    }
  }
  return totals;
}
export function planStatus(w: Workspace, owner: string, day: string, totals = w.planTotals ?? plannedMinutesByDay(w)) {
  const key = dayPlanKey(owner, day), minutes = totals[key] ?? 0;
  const remaining = Math.max(0, minimumPlanMinutes(owner, day) - minutes);
  const exempt = owner === 'robson' && (day === '2026-11-26' || day === '2026-11-27' && minutes>=477 && remaining>0 && !!w.workDays?.some(d=>d.ownerId===owner&&(d.productionDay??d.day)===day));
  return {minutes, remaining, exempt, released: remaining === 0 && !!w.dayReleases?.[key]};
}
export function dayAuthorized(w:Workspace,owner:string,day:string){
 const receipt=w.dayReleases?.[dayPlanKey(owner,day)];
 return !!receipt && (!needsLeaderApproval(day)||!!receipt.leaderApproval);
}
export function approveDayStart(previous:Workspace,c:Command,by:string,at:string){
 const owner=String(c.ownerId),day=validDate(c.day),key=dayPlanKey(owner,day);
 const person=previous.people.find(p=>p.id===owner);
 if(!person||isHolding(person)||isLeader(person)||!needsLeaderApproval(day))throw new Error('Selecione um dia útil e um colaborador da produção.');
 const status=planStatus(previous,owner,day),receipt=previous.dayReleases?.[key];
 if(status.remaining)throw new Error('Faltam '+hours(status.remaining)+' de produção planejada.');
 if(!receipt)throw new Error('Aguarde o suporte confirmar o dia preenchido.');
 if(receipt.leaderApproval)return previous;
 if(previous.workDays?.some(d=>d.ownerId===owner&&(d.productionDay??d.day)===day))throw new Error('Esta jornada já foi iniciada.');
 const w=structuredClone(previous),approval={at,by,minutes:status.minutes};
 w.dayReleases![key].leaderApproval=approval;
 const history=(w.fillHistory??={})[key]??=[];
 const cycle=history.find(h=>h.releasedAt===receipt.at);
 if(cycle)cycle.leaderApproval=approval;
 else history.push({releasedAt:receipt.at,releasedBy:receipt.by,releasedMinutes:receipt.minutes,leaderApproval:approval});
 return w;
}
export function continuingDay(w:Workspace,owner:string,day:string){
  return w.workDays?.find(d=>d.ownerId===owner&&!d.endedAt&&d.productionDay===day);
}
export function releaseBlock(w: Workspace, owner: string, day: string, status = planStatus(w, owner, day)) {
  if (status.exempt || continuingDay(w,owner,day)) return '';
  if (status.released) return dayAuthorized(w,owner,day) ? '' : 'O suporte confirmou o preenchimento. Aguarde a liderança autorizar o início da jornada.';
  const receipt=releaseReceipt(w,owner,day);
  if(receipt&&status.remaining)return 'Esta agenda foi liberada e depois alterada. Faltam '+hours(status.remaining)+' para o suporte confirmar novamente o dia '+day.split('-').reverse().join('/')+'.';
  const minimum = minimumPlanMinutes(owner, day);
  if (!minimum) return 'Dia sem meta de produção. A liberação de atividades depende da confirmação do suporte.';
  return status.remaining
    ? 'O suporte ainda não concluiu o preenchimento das ' + hours(minimum) + ' de produção. Faltam ' + hours(status.remaining) + ' na agenda de ' + day.split('-').reverse().join('/') + '.'
    : 'As ' + hours(minimum) + ' já estão planejadas. Aguarde o suporte confirmar “Dia preenchido” para iniciar.';
}
export function confirmDayPlan(previous: Workspace, c: Command, by: string, at: string) {
  const person = previous.people.find(p => p.id === c.ownerId);
  if (!person || isHolding(person) || isLeader(person)) throw new Error('Escolha um colaborador da produção.');
  const day = validDate(c.day), status = planStatus(previous, person.id, day);
  if (status.exempt) throw new Error('Esta agenda tem liberação excepcional e dispensa a confirmação do suporte.');
  const minimum = minimumPlanMinutes(person.id, day);
  if (!minimum && !previous.activities.some(a=>inProduction(a)&&a.ownerId===person.id&&a.scheduled===day)) throw new Error('Nenhuma atividade programada para este dia sem meta.');
  if (status.remaining) throw new Error('Faltam '+hours(status.remaining)+' para confirmar as '+hours(minimum)+' de produção.');
  const w = structuredClone(previous);
  w.dayReleases ??= {};
  w.dayReleases[dayPlanKey(person.id, day)] ??= {at, by, minutes:status.minutes};
  return w;
}
function pendingCounts(activities:Activity[]) {
  const counts:Record<string,number>={};
  for(const a of activities)if(inProduction(a)&&!a.correction){
    const key=dayPlanKey(a.ownerId,a.scheduled);
    counts[key]=(counts[key]??0)+1;
  }
  return counts;
}
export function trackPlanChanges(before: Workspace, w: Workspace, at: string, command?:Command, by?:string) {
  const oldPending=pendingCounts(before.activities), pending=pendingCounts(w.activities);
  const old = plannedMinutesByDay(before), totals = plannedMinutesByDay(w);
  const eligible = new Set(w.people.filter(p => !isLeader(p) && !isHolding(p)).map(p => p.id));
  for (const key of new Set([...Object.keys(old), ...Object.keys(totals), ...Object.keys(w.dayReleases ?? {})])) {
    const [owner, day] = key.split('|');
    if (!eligible.has(owner)) continue;
    const minimum = minimumPlanMinutes(owner, day);
    const prior = old[key] ?? 0, current = totals[key] ?? 0;
    const confirmed = !before.dayReleases?.[key] && !!w.dayReleases?.[key];
    const pendingBefore=oldPending[key]??0,pendingAfter=pending[key]??0;
    if (prior === current && pendingBefore===pendingAfter && !confirmed) continue;
    w.planChanges??={};
    (w.planChanges[key]??=[]).push({at,action:command?.type??'plan',by,activityId:command?.id,before:prior,after:current,pendingBefore,pendingAfter});
    if(prior===current&&!confirmed)continue;
    w.fillHistory ??= {};
    const history = w.fillHistory[key] ??= [];
    let cycle = history.at(-1);
    const previousRelease=before.dayReleases?.[key];
    if(current<minimum && previousRelease){
      if(cycle?.releasedAt!==previousRelease.at){
        cycle={releasedAt:previousRelease.at};history.push(cycle);
      }
      cycle.leaderApproval??=previousRelease.leaderApproval;cycle.releasedBy??=previousRelease.by;cycle.releasedMinutes??=previousRelease.minutes;
      if(w.dayReleases)delete w.dayReleases[key];
    }
    if (!current && !cycle) continue;
    if (!cycle || (cycle.releasedAt && current < minimum)) {
      // A schedule already present at rollout has no verifiable starting timestamp.
      cycle = {startedAt: !prior || cycle?.releasedAt ? at : undefined};
      history.push(cycle);
    }
    if (cycle.releasedAt) continue;
    if (current < minimum) delete cycle.fullAt;
    else if (prior < minimum) cycle.fullAt = at;
    if (confirmed) {
      const release=w.dayReleases![key];
      cycle.releasedAt=at;cycle.releasedBy=release.by;cycle.releasedMinutes=current;
    }
  }
}
