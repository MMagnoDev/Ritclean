import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
registerHooks({resolve(s,c,next){if(s.startsWith('.')){const u=new URL(s,c.parentURL);if(existsSync(fileURLToPath(u)+'.ts'))return {url:u.href+'.ts',shortCircuit:true};}return next(s,c);}});
const {seedWorkspace,productionDelivery}=await import('../lib/model.ts');
const {applyTracking,reconcileTracking}=await import('../lib/day-tracking.ts');
const {confirmDayPlan,planStatus,trackPlanChanges}=await import('../lib/day-plan.ts');
const {scorecardReview}=await import('../lib/scorecard-review.ts');
const {dailyProduction}=await import('../lib/performance.ts');
const {dayReview}=await import('../lib/day-review.ts');
const {journeyPeriod}=await import('../lib/performance.ts');
const {leadershipAlerts}=await import('../lib/leadership-alerts.ts');
const day='2026-11-27',owner='robson',at=h=>day+'T'+h+':00.000Z';
let w=seedWorkspace();
const template=w.activities[0];
w.activities=[];
function update(fn,time){const next=structuredClone(w);fn(next);trackPlanChanges(w,next,at(time));w=next;}
function task(id,minutes,scheduled=day){return {...structuredClone(template),id,ownerId:owner,estimate:minutes,scheduled};}
const confirm={type:'confirmDayPlan',ownerId:owner,day},start={type:'startDay',confirmedName:'Robson',ownerId:owner};
update(w=>w.activities.push(task('first',240)),'10:00');
assert.throws(()=>applyTracking(w,start,undefined,at('10:05')),/Faltam 4h/);
update(w=>w.activities.push(task('second',239)),'10:10');
assert.throws(()=>confirmDayPlan(w,{...confirm,minutes:999},'Alice',at('10:20')),/1min/);
assert.ok(leadershipAlerts(w,day,day,Date.parse(at('11:00'))).some(a=>a.owner===owner&&a.source==='Suporte'&&a.urgent&&a.action.includes('demora')));
update(w=>w.activities[1].estimate=241,'11:05');
assert.throws(()=>applyTracking(w,start,undefined,at('11:06')),/Dia preenchido/);
let next=confirmDayPlan(w,confirm,'Alice',at('11:10'));trackPlanChanges(w,next,at('11:10'));w=next;
assert.equal(planStatus(w,owner,day).minutes,481);assert.ok(leadershipAlerts(w,day,day,Date.parse(at('11:15'))).some(a=>a.owner===owner&&a.title.includes('Liberação concluída')));
w=applyTracking(w,start,undefined,at('12:00'));w=applyTracking(w,{type:'startActivity',id:'first',confirmedName:'Robson'},undefined,at('12:05'));
function complete(z,id,time){const a=z.activities.find(a=>a.id===id);a.deliveries=[productionDelivery(a,at(time))];a.status='ready';a.timer=null;reconcileTracking(z,{type:'ready',id},at(time));}
update(w=>complete(w,'first','12:30'),'12:30');assert.equal(planStatus(w,owner,day).minutes,481);
update(w=>w.activities[1].scheduled='2026-11-30','12:31');
assert.ok(!planStatus(w,owner,day).released);
assert.equal(scorecardReview(w,owner,day).receipt.minutes,481);
assert.equal(scorecardReview(w,owner,day).receipt.by,'Alice');
assert.throws(()=>applyTracking({...w,workDays:[]},start,undefined,at('12:32')),/Faltam/);
update(w=>w.activities[1].scheduled=day,'12:35');
assert.doesNotThrow(()=>applyTracking(w,{type:'startActivity',id:'second',confirmedName:'Robson'},undefined,at('12:36')));
next=confirmDayPlan(w,confirm,'Raquel',at('12:37'));trackPlanChanges(w,next,at('12:37'));w=next;
w=applyTracking(w,{type:'startBreak',ownerId:owner,reason:'Almoço'},undefined,at('12:40'));
w=applyTracking(w,{type:'endBreak',ownerId:owner,returnConfirmed:true},undefined,at('13:40'));
w=applyTracking(w,{type:'startActivity',id:'second',confirmedName:'Robson'},undefined,at('13:55'));
update(w=>complete(w,'second','14:30'),'14:30');
w=applyTracking(w,{type:'endDay',ownerId:owner},undefined,at('14:45'));
const review=dayReview(w,owner,day,at('15:00'));
assert.deepEqual([review.completed,review.produced,review.ideal,review.active,review.breaks,review.gap],[2,481,481,60,60,25]);
assert.equal(review.transitions.length,1);assert.ok(review.alerts.some(a=>a.text.includes('20 min')));
w.activities.push(task('old-plan',480,'2026-11-02'),task('blocked-plan',120,'2026-11-30'));
const period=journeyPeriod(w,owner,'2026-11-01','2026-11-30','all','2026-12-01',Date.parse('2026-12-01T12:00Z'));
assert.equal(period.first,day);assert.equal(period.productionAverage,481);assert.equal(period.days.length,1);assert.equal(period.actualAverage,60);
assert.ok(!leadershipAlerts(w,day,day,Date.parse(at('15:00'))).some(a=>a.owner==='rafael'));
assert.throws(()=>confirmDayPlan(w,{...confirm,ownerId:'rafael'},'Alice',at('15:00')),/colaborador/);
console.log('Passed: schedule floor, separate authorization, per-person releases, revalidation, support latency, completed credit, productive-day checks, transition gaps, individual reporting window and protected leader exception.');

// Thursday's work can be executed on Friday without releasing Friday's agenda.
const thursday='2026-11-26';
let backlog=seedWorkspace();
backlog.activities=[task('thursday',60,thursday),task('friday',60),{...task('magno-thursday',60,thursday),ownerId:'magno'}];
const launch=(id)=>({type:'startActivity',id,ownerId:owner,confirmedName:'Robson'});
assert.deepEqual(planStatus(backlog,owner,thursday),{minutes:60,remaining:420,exempt:true,released:false});
assert.throws(()=>confirmDayPlan(backlog,{...confirm,day:thursday},'Alice',at('10:00')),/dispensa/);
assert.throws(()=>applyTracking(backlog,{...start,ownerId:'magno',confirmedName:'Magno',productionDay:thursday},undefined,at('10:00')),/8h/);
const incidents=leadershipAlerts(backlog,thursday,day,Date.parse(at('10:00')));
assert.ok(!incidents.some(a=>a.owner===owner&&a.day===thursday&&a.source==='Suporte'));
assert.ok(incidents.some(a=>a.owner===owner&&a.day===day&&a.source==='Suporte'));
backlog=applyTracking(backlog,{...start,productionDay:thursday},undefined,at('10:01'));
assert.throws(()=>applyTracking(backlog,launch('friday'),undefined,at('10:02')),/encerre o dia/);
backlog=applyTracking(backlog,launch('thursday'),undefined,at('10:03'));
assert.throws(()=>applyTracking(backlog,{type:'endDay',ownerId:owner},undefined,at('10:04')),/pendentes/);
complete(backlog,'thursday','11:03');
backlog=applyTracking(backlog,{type:'endDay',ownerId:owner},undefined,at('11:04'));
assert.equal(backlog.workDays.at(-1).productionDay,thursday);
assert.ok(backlog.workDays.at(-1).endedAt);
assert.throws(()=>applyTracking(backlog,start,undefined,at('11:05')),/8h/);
backlog.activities.find(a=>a.id==='friday').estimate=480;
assert.throws(()=>applyTracking(backlog,start,undefined,at('11:06')),/Dia preenchido/);
backlog=confirmDayPlan(backlog,confirm,'Alice',at('11:07'));
backlog=applyTracking(backlog,start,undefined,at('11:08'));
assert.equal(backlog.workDays.at(-1).productionDay,day);

// Returned material no longer counts in the start requirement or the scorecard.
const friday=structuredClone(w),material=task('returned',20);
material.status='review';material.deliveries=[{...productionDelivery(material,at('15:30')),returnedAt:at('15:40')}];
friday.activities.push(material);
assert.equal(scorecardReview(friday,owner,day).superseded.returned,20);
assert.equal(dailyProduction(friday,owner,day).planned,planStatus(friday,owner,day).minutes);
assert.equal(scorecardReview(friday,owner,day,'2026-11-30T13:00:00Z').pendingAtClose,0);
const later=structuredClone(friday.workDays[0]);
later.id='later';later.day='2026-11-29';later.productionDay=day;later.startedAt='2026-11-29T13:00:00Z';later.endedAt='2026-11-29T13:20:00Z';
later.segments=[{id:'sunday',kind:'activity',label:'Tarefa de sexta',activityId:'second',startedAt:later.startedAt,endedAt:later.endedAt}];
friday.workDays.push(later);
assert.equal(scorecardReview(friday,owner,day).review.active,60);
assert.equal(scorecardReview(friday,owner,'2026-11-29').review.active,20);

// Magno's personal quota applies to the scheduled weekday, including when working through a backlog.
{
 const monday='2026-11-30',time=clock=>monday+'T'+clock+':00.000Z';
 const magnoStart={type:'startDay',ownerId:'magno',confirmedName:'Magno'};
 const magnoConfirm={type:'confirmDayPlan',ownerId:'magno',day:monday};
 const short=seedWorkspace();
 short.activities=[{...task('magno-work',299,monday),ownerId:'magno'},task('robson-work',300,monday)];
 for(const date of [monday,'2026-12-01','2026-12-02','2026-12-03','2026-12-04']){
   assert.equal(dailyProduction(short,'magno',date).target,300);
   assert.equal(dailyProduction(short,'robson',date).target,480);
 }
 assert.equal(dailyProduction(short,'magno',day).target,480);
 assert.equal(planStatus(short,'magno',monday).remaining,1);
 assert.equal(planStatus(short,'robson',monday).remaining,180);
 assert.throws(()=>applyTracking(short,magnoStart,undefined,time('12:00')),/5h.*1min/);
 assert.throws(()=>confirmDayPlan(short,magnoConfirm,'Alice',time('12:00')),/1min.*5h/);
 const full=structuredClone(short);
 full.activities[0].estimate=300;
 trackPlanChanges(short,full,time('12:01'));
 assert.equal(full.fillHistory['magno|'+monday][0].fullAt,time('12:01'));
 assert.throws(()=>applyTracking(full,magnoStart,undefined,time('12:02')),/Dia preenchido/);
 const ready=confirmDayPlan(full,magnoConfirm,'Alice',time('12:03'));
 trackPlanChanges(full,ready,time('12:03'));
 assert.equal(applyTracking(ready,magnoStart,undefined,time('12:04')).workDays.at(-1).productionDay,monday);
 const larger=structuredClone(ready);
 larger.activities[0].estimate=305;
 trackPlanChanges(ready,larger,time('12:05'));
 assert.equal(planStatus(larger,'magno',monday).released,true);
 const reduced=structuredClone(larger);
 reduced.activities[0].estimate=299;
 trackPlanChanges(larger,reduced,time('12:06'));
 assert.equal(planStatus(reduced,'magno',monday).released,false);
 assert.equal(leadershipAlerts(reduced,monday,monday,Date.parse(time('12:07'))).find(a=>a.owner==='magno'&&a.source==='Suporte').detail.includes('de 5h'),true);
 const done=structuredClone(ready);
 done.activities[0].deliveries=[productionDelivery(done.activities[0],time('17:00'))];
 done.activities[0].status='review';
 assert.equal(dailyProduction(done,'magno',monday,'all',monday).level.key,'vip');
 for(const off of ['2026-12-05','2026-12-06']){
   const result=dailyProduction(done,'magno',off,'all',off);
   assert.equal(result.state,'off');assert.equal(result.target,0);assert.equal(result.progress,0);
   assert.throws(()=>confirmDayPlan(done,{...magnoConfirm,day:off},'Alice',off+'T12:00:00Z'),/Nenhuma atividade/);
 }
}

{
 const {approveDayStart,releaseBlock}=await import('../lib/day-plan.ts');
 const {journeyReport}=await import('../lib/journey-report.ts');
 const date='2026-12-01',at=t=>date+'T'+t+':00.000Z',ownerId='robson',key=ownerId+'|'+date;
 const confirm={type:'confirmDayPlan',ownerId,day:date};
 let w=seedWorkspace();w.activities=[];
 const update=(next,when)=>{trackPlanChanges(w,next,at(when));w=next};
 const withFirst=structuredClone(w);
 withFirst.activities.push({...task('first',300,date),ownerId});
 update(withFirst,'10:00');
 assert.throws(()=>approveDayStart(w,confirm,'Rafael',at('10:10')),/Faltam 3h/);
 const full=structuredClone(w);full.activities.push({...task('second',180,date),ownerId});
 update(full,'10:20');
 assert.throws(()=>approveDayStart(w,confirm,'Rafael',at('10:22')),/suporte/);
 update(confirmDayPlan(w,confirm,'Alice',at('10:25')),'10:25');
 assert.match(releaseBlock(w,ownerId,date),/liderança/);
 const signed=approveDayStart(w,confirm,'Rafael',at('10:35'));
 assert.equal(approveDayStart(signed,confirm,'Outro',at('10:36')),signed);
 const revoked=structuredClone(signed);
 revoked.activities[1].estimate=170;
 trackPlanChanges(signed,revoked,at('10:37'));
 assert.equal(revoked.dayReleases[key],undefined);
 assert.equal(revoked.fillHistory[key][0].leaderApproval.by,'Rafael');
 revoked.activities[1].estimate=180;
 assert.equal(confirmDayPlan(revoked,confirm,'Alice',at('10:38')).dayReleases[key].leaderApproval,undefined);
 w=signed;
 // The allocation can increase between authorization and clock-in.
 const larger=structuredClone(w);larger.activities[1].estimate=200;update(larger,'10:40');
 const track=(type,t,id)=>w=applyTracking(w,{type,ownerId,confirmedName:'Robson',id},undefined,at(t));
 track('startDay','10:50');
 assert.equal(w.workDays[0].plannedAtStart,500);
 track('startActivity','10:55','first');
 assert.equal(w.workDays[0].segments[0].estimateAtStart,300);
 const finish=(id,t,real)=>{
  const a=w.activities.find(x=>x.id===id);
  a.deliveries=[{...productionDelivery(a,at(t)),executionMinutes:real}];a.status='ready';a.timer=null;
  reconcileTracking(w,{type:'ready',id},at(t));
 };
 finish('first','11:15',20);track('startActivity','11:25','second');finish('second','11:55',30);
 track('endDay','12:00');
 const report=journeyReport(w,ownerId,date,at('14:00'));
 assert.deepEqual([report.plannedAtStart,report.produced,report.ideal,report.active,report.deliveredActual,report.gaps,report.completed],[500,500,500,50,50,10,2]);
 assert.deepEqual([report.fillDuration,report.approvalWait,report.startWait,report.firstTaskWait],[25,10,15,5]);
 assert.equal(report.cycle.fullAt,at('10:20'));assert.equal(report.receipt.by,'Alice');assert.equal(report.approval.by,'Rafael');
 assert.deepEqual(report.events.filter(e=>e.kind==='completion').map(e=>e.at),[at('11:15'),at('11:55')]);
 assert.deepEqual(report.events.filter(e=>e.kind==='activity').map(e=>[e.at,e.end,e.estimate,e.actual]),[[at('10:55'),at('11:15'),300,20],[at('11:25'),at('11:55'),200,30]]);
 w.activities[0].estimate=650;
 assert.equal(journeyReport(w,ownerId,date).plannedAtStart,500);
 delete w.workDays[0].plannedAtStart;
 assert.equal(journeyReport(w,ownerId,date).reconstructed,true);
 delete w.planChanges;
 assert.equal(journeyReport(w,ownerId,date).plannedAtStart,null);
 // No clock-in or clock-out is inferred from a historical delivery.
 w.workDays=[];
 const legacy=journeyReport(w,ownerId,date);
 assert.equal(legacy.startedAt,undefined);assert.equal(legacy.endedAt,undefined);assert.equal(legacy.active,null);assert.equal(legacy.completed,2);
}
