import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
registerHooks({resolve(s,c,next){if(s.startsWith('.')){const u=new URL(s,c.parentURL);if(existsSync(fileURLToPath(u)+'.ts'))return {url:u.href+'.ts',shortCircuit:true};}return next(s,c);}});
const {upgradeWorkspace,plannedService,productionDelivery}=await import('../lib/model.ts');
const {seedWorkspace}=await import('./employee-fixture.mjs');
const {servicePlan}=await import('../lib/catalog.ts');
const {activityClock,clockDuration}=await import('../lib/activity-clock.ts');
const {dailyTimeSummaries,dailyWorkedSeconds}=await import('../lib/daily-time.ts');
const {applyTracking,reconcileTracking}=await import('../lib/day-tracking.ts');
const at=t=>'2026-11-10T'+t+':00.000Z';

const old=seedWorkspace();delete old.activityPlanVersion;
const a=old.activities[0];delete a.serviceId;delete a.serviceComponents;delete a.workKind;
a.estimate=480;old.settings.estimates[0]=480;
a.timer={at:at('15:00'),kind:'initial'};a.logs=[{id:'saved',minutes:5,kind:'initial',at:at('14:00'),note:'Cronômetro'}];
old.projects[0].briefing='Preservar briefing';old.projects[0].importantNotes='Condições especiais';
a.deliveries=[{id:'old-credit',round:0,productionMinutes:480,readyAt:at('14:00'),readyBy:'designer-test',attachmentIds:['real-file']}];
const snapshot=structuredClone(old),migrated=upgradeWorkspace(old),fixed=migrated.activities[0];
assert.deepEqual(old,snapshot);assert.equal(fixed.estimate,60);assert.equal(fixed.serviceId,'preview_full');
assert.equal(fixed.deliveries[0].productionMinutes,60);assert.deepEqual(fixed.deliveries[0].attachmentIds,['real-file']);
assert.deepEqual(fixed.logs,a.logs);assert.deepEqual(fixed.timer,a.timer);assert.equal(fixed.id,a.id);assert.equal(fixed.due,a.due);assert.equal(fixed.scheduled,a.scheduled);
assert.deepEqual(migrated.projects,old.projects);assert.equal(migrated.events.length,old.events.length+1);assert.equal(migrated.settings.estimates[0],60);
assert.strictEqual(upgradeWorkspace(migrated),migrated);
const clock=activityClock({...fixed,logs:[]},Date.parse(at('15:37'))+7000);
assert.equal(clockDuration(clock.planned),'01:00:00');assert.equal(clockDuration(clock.elapsed),'00:37:07');assert.equal(clockDuration(clock.remaining),'00:22:53');
for(const patch of [{estimate:90},{serviceId:'preview_sketch',estimate:45},{serviceId:'preview_full',estimate:480},{workKind:'revision'},{status:'changes'},{decisions:[{type:'changes'}]},{stage:11}]){
 const candidate=structuredClone(old);Object.assign(candidate.activities[0],patch);
 assert.deepEqual(upgradeWorkspace(candidate).activities[0],candidate.activities[0]);
}
const override=structuredClone(old);override.settings.catalog={services:{preview_full:{minutes:75,days:7}}};assert.equal(upgradeWorkspace(override).activities[0].estimate,75);
const historic=structuredClone(old);historic.activities[0].deliveries.push({id:'explicit',round:0,serviceId:'preview_full',productionMinutes:480,readyAt:at('14:00'),readyBy:'designer-test'});
assert.deepEqual(upgradeWorkspace(historic).activities[0].deliveries[1],historic.activities[0].deliveries[1]);
assert.equal(seedWorkspace().activities[0].estimate,60);

// Two tasks, pauses, resumed day and completion: daily actual time is different
// from each card's lifetime clock and from the fixed production credit.
let w=seedWorkspace();w.activities[0].scheduled='2026-11-10';w.activities[0].logs=[];
const first=w.activities[0].id;
const second={...structuredClone(w.activities[0]),id:'second',...plannedService(servicePlan(undefined,'palette')),stage:1,estimate:3};w.activities.push(second);
w=applyTracking(w,{type:'startDay',confirmedName:'Rafael',ownerId:'designer-test'},undefined,at('15:00'));
w=applyTracking(w,{type:'startActivity',confirmedName:'Rafael',id:first},undefined,at('15:00'));
w=applyTracking(w,{type:'pauseActivity',reason:'Reunião',id:first},undefined,at('15:30'));
w.activities[0].status='ready';w.activities[0].deliveries=[productionDelivery(w.activities[0],at('15:30'))];reconcileTracking(w,{type:'ready',id:first},at('15:30'));
w=applyTracking(w,{type:'endBreak',ownerId:'designer-test',returnConfirmed:true},undefined,at('16:00'));
w=applyTracking(w,{type:'startActivity',confirmedName:'Rafael',id:'second'},undefined,at('16:00'));
let s=dailyTimeSummaries(w,Date.parse(at('16:02')))['designer-test'];
assert.equal(s.workedSeconds,32*60);assert.equal(s.producedMinutes,60);assert.equal(s.plannedMinutes,63);assert.equal(s.targetMinutes,480);
assert.equal(dailyWorkedSeconds(s,Date.parse(at('16:02'))+7000),32*60+7);
assert.equal(dailyTimeSummaries(w,Date.parse(at('16:02'))).magno.workedSeconds,0);
w=applyTracking(w,{type:'endDay',ownerId:'designer-test'},undefined,at('16:03'));
s=dailyTimeSummaries(w,Date.parse(at('17:00')))['designer-test'];assert.equal(s.workedSeconds,33*60);assert.equal(s.runningTimers,0);assert.equal(dailyWorkedSeconds(s,Date.parse(at('18:00'))),33*60);
w=applyTracking(w,{type:'startDay',confirmedName:'Rafael',ownerId:'designer-test'},undefined,at('18:00'));
w=applyTracking(w,{type:'startActivity',confirmedName:'Rafael',id:'second'},undefined,at('18:00'));
s=dailyTimeSummaries(w,Date.parse(at('18:01')))['designer-test'];assert.equal(s.workedSeconds,34*60);assert.equal(s.producedMinutes,60);
// Previous-day work stays in the activity clock, not today's total; manual
// entries keep their recorded owner and do not drift when reassigned.
w.activities[0].logs.push({id:'yesterday',minutes:60,at:'2026-11-09T18:00:00Z',note:'Cronômetro',kind:'initial'},{id:'manual',minutes:7,at:at('14:00'),note:'Ajuste manual',kind:'initial',ownerId:'magno'});
assert.equal(dailyTimeSummaries(w,Date.parse(at('18:01')))['designer-test'].workedSeconds,34*60);
assert.equal(dailyTimeSummaries(w,Date.parse(at('18:01'))).magno.workedSeconds,0);
assert.equal(activityClock(w.activities[0]).elapsed,0);
// Clock intervals crossing local midnight are split, not attributed in full to
// the finish date. São Paulo midnight is 03:00 UTC.
const midnight=seedWorkspace();midnight.activities[0].logs=[{id:'overnight',minutes:20,at:'2026-11-10T03:10:00Z',note:'Cronômetro',kind:'initial'}];
assert.equal(dailyTimeSummaries(midnight,Date.parse(at('04:00')))['designer-test'].workedSeconds,600);
midnight.activities[0].logs=[];midnight.activities[0].timer={at:'2026-11-10T02:50:00Z',kind:'initial'};
assert.equal(dailyTimeSummaries(midnight,Date.parse('2026-11-10T03:10:00Z'))['designer-test'].workedSeconds,600);
console.log('Passed: safe legacy preview repair, immutable unrelated history, 37:07 / 1h, task/day separation, pause/resume/reload arithmetic, production credit independent of actual time, owner attribution and midnight boundaries.');
