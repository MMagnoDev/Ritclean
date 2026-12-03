import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
registerHooks({resolve(s,c,next){if(s.startsWith('.')){const u=new URL(s,c.parentURL);if(existsSync(fileURLToPath(u)+'.ts'))return {url:u.href+'.ts',shortCircuit:true};}return next(s,c);}});
const {applyCommand,stopTimer}=await import('../lib/model.ts');
const {seedWorkspace}=await import('./employee-fixture.mjs');
const {applyTracking,activeDay,dayTotals,reconcileTracking,annotateGap}=await import('../lib/day-tracking.ts');
const {timeAnalysis,analysisCSV}=await import('../lib/time-analysis.ts');
const at=h=>'2026-11-09T'+h+':00.000Z';
let w=seedWorkspace();w.activities[0].scheduled='2026-11-09';w.activities[0].due='2026-11-10';const first=w.activities[0].id;
w=applyCommand(w,{type:'create',packageName:'Vip',hasPromises:'no',firstDelivery:'2026-12-30',agreedDeadlines:'Prazo combinado em contrato',deliverables:'Identidade visual conforme contrato',name:'=HYPERLINK("malicious")',agency:'Clean',serviceId:'palette',ownerId:'designer-test',due:'2026-11-18',scheduled:'2026-11-09'});const second=w.activities.at(-1).id;
assert.throws(()=>applyTracking(w,{type:'startActivity',confirmedName:'Rafael',id:first},'actor',at('15:00')),/Iniciar/);
w=applyTracking(w,{type:'startDay',confirmedName:'Rafael',ownerId:'designer-test'},'trusted-account',at('15:00'));
assert.throws(()=>applyTracking(w,{type:'startDay',confirmedName:'Rafael',ownerId:'designer-test'},'actor',at('15:00')),/já/);
w=applyTracking(w,{type:'startActivity',confirmedName:'Rafael',id:first,at:'1900-01-01'},'actor',at('15:00'));
assert.equal(w.activities[0].timer.at,at('15:00'));assert.equal(w.workDays[0].actorId,'trusted-account');
assert.throws(()=>applyTracking(w,{type:'startActivity',confirmedName:'Rafael',id:first,ownerId:'magno'},'actor',at('15:10')),/outro/);
assert.throws(()=>applyTracking(w,{type:'startActivity',confirmedName:'Rafael',id:first},'actor',at('15:10')),/já/);
// Finish at 12:30 São Paulo, next start at 13:00 = 30-minute visible gap.
stopTimer(w.activities[0],at('15:30'));w.activities[0].status='ready';reconcileTracking(w,{type:'ready',id:first},at('15:30'));
w=applyTracking(w,{type:'startActivity',confirmedName:'Rafael',id:second},'actor',at('16:00'));
w=applyTracking(w,{type:'startBreak',ownerId:'designer-test',reason:'Reunião'},'actor',at('16:20'));
assert.equal(w.activities.at(-1).timer,null);
w=applyTracking(w,{type:'endBreak',ownerId:'designer-test',returnConfirmed:true},'actor',at('16:30'));
w=applyTracking(w,{type:'startActivity',confirmedName:'Rafael',id:second},'actor',at('16:30'));
w=applyTracking(w,{type:'endDay',ownerId:'designer-test'},'actor',at('17:00'));
let d=w.workDays[0],totals=dayTotals(d,at('20:00'));
assert.equal(totals.active,80);assert.equal(totals.breaks,10);assert.equal(totals.gaps,30);assert.equal(totals.elapsed,120);assert.equal(totals.rows[1].kind,'gap');assert.equal(totals.rows[1].start,at('15:30'));assert.equal(totals.rows[1].end,at('16:00'));assert.equal(d.completions[0].tracked,true);
assert.equal(w.activities.every(a=>!a.timer),true);
assert.throws(()=>applyTracking(w,{type:'startActivity',confirmedName:'Rafael',id:second},'actor',at('17:01')),/Iniciar/);
const gap=totals.rows.find(r=>r.kind==='gap');w=annotateGap(w,{type:'gapNote',dayId:d.id,gapId:gap.id,reason:'Atendimento a cliente'},'Rafael',at('18:00'));assert.equal(dayTotals(w.workDays[0]).rows[1].reason,'Atendimento a cliente');assert.equal(dayTotals(w.workDays[0]).gaps,30);
const summary=timeAnalysis(w,'2026-11-09','2026-11-09','designer-test',at('20:00'));assert.equal(summary.rows.length,1);assert.equal(summary.rows[0].active,80);assert.equal(summary.people[0].gaps,30);
assert.equal(timeAnalysis(w,'2026-11-09','2026-11-09','magno').rows.length,0);
const csv=analysisCSV(w,'2026-11-09','2026-11-09','designer-test',true,at('20:00'));assert.ok(csv.includes("'=HYPERLINK"));assert.ok(csv.includes('Atendimento a cliente'));assert.ok(csv.includes('09/11/2026, 12:30:00'));
// Switching active tasks closes the old one; no simultaneous timers per person.
w=applyTracking(w,{type:'startDay',confirmedName:'Rafael',ownerId:'designer-test'},'actor',at('18:00'));
w=applyTracking(w,{type:'startActivity',confirmedName:'Rafael',id:second},'actor',at('18:00'));
w=applyTracking(w,{type:'pauseActivity',reason:'Reunião',id:second},'actor',at('18:15'));
assert.equal(w.activities.at(-1).logs.at(-1).minutes,15);
// Forgotten days are marked incomplete; overnight gaps/clock time are not invented.
w=applyTracking(w,{type:'startDay',confirmedName:'Rafael',ownerId:'designer-test'},'actor','2026-11-10T15:00:00.000Z');
assert.ok(w.workDays[1].incomplete);assert.equal(w.workDays[1].endedAt,at('18:15'));assert.equal(dayTotals(w.workDays[1]).gaps,0);assert.equal(activeDay(w,'designer-test','2026-11-10').startedAt,'2026-11-10T15:00:00.000Z');
console.log('Passed: daily start/resume/end, explicit pause, task switch, server timestamps, exact 12:30–13:00 gap, no overlapping clocks, completion reconciliation, context audit, per-person filters, CSV injection safety and incomplete overnight days.');

// The public timer exposes only accumulated minutes, with the same elapsed total
// as the leader view. Pauses freeze it; active sessions retain seconds after reload.
const {activityClock,clockDuration}=await import('../lib/activity-clock.ts');
const clockTask={...w.activities[0],status:'doing',deliveries:[],executionCycleStartedAt:at('14:00'),estimate:60,logs:[{minutes:30,at:at('15:00')}],timer:{at:at('15:30'),kind:'initial'}};
const fullClock=activityClock(clockTask,Date.parse(at('15:40'))+23000);
assert.equal(fullClock.elapsed,2423);assert.equal(fullClock.remaining,1177);assert.equal(clockDuration(fullClock.elapsed),'00:40:23');
assert.deepEqual(activityClock({...clockTask,recordedMinutes:30,logs:[]},Date.parse(at('15:40'))+23000),fullClock);
assert.equal(activityClock({...clockTask,timer:null},Date.parse(at('18:00'))).elapsed,1800);
assert.equal(activityClock(clockTask,Date.parse(at('15:50'))).tone,'near');
assert.equal(activityClock(clockTask,Date.parse(at('16:00'))).remaining,0);
assert.equal(activityClock(clockTask,Date.parse(at('16:01'))).overtime,60);
assert.equal(clockDuration(48*3600+1),'48:00:01');
