import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(specifier,context,next){if(specifier==='./model')return {url:new URL('../lib/model.ts',import.meta.url).href,shortCircuit:true};return next(specifier,context);}});
const {applyCommand,applyTrashCommand,dateKey,businessDate,firstPass,productionDelivery,stopTimer}=await import('../lib/model.ts');
const {seedWorkspace}=await import('./employee-fixture.mjs');
const {applyMoveCommand}=await import('../lib/movement.ts');
const {productionLevel,completedMaterials,deliveryPerformance,dailyProduction,monthProduction}=await import('../lib/performance.ts');

for(const [minutes,key] of [[0,'irregular'],[300,'irregular'],[359,'irregular'],[360,'regular'],[479,'regular'],[480,'vip'],[539,'vip'],[540,'star'],[599,'star'],[600,'diamond'],[900,'diamond']])assert.equal(productionLevel(minutes).key,key);
const today=dateKey(),due=businessDate(today,4),scheduled=businessDate(today,1);
let w=seedWorkspace(),id=w.activities[0].id;
// This fixture exercises explicit legacy weights. Catalog services use their
// own production time (the seeded preview is now correctly one hour).
delete w.activities[0].serviceId;delete w.activities[0].serviceComponents;
w=applyCommand(w,{type:'edit',id,ownerId:'designer-test',estimate:480,scheduled:today,due});
w.activities[0].timer={at:new Date(Date.now()-12*60000).toISOString(),kind:'initial'};stopTimer(w.activities[0],new Date().toISOString());
w=applyCommand(w,{type:'ready',id});
let a=w.activities[0],delivery=a.deliveries[0];
assert.equal(delivery.productionMinutes,480);assert.equal(delivery.readyBy,'designer-test');
assert.equal(dailyProduction(w,'designer-test',today).produced,480);
assert.equal(dailyProduction(w,'designer-test',today).level.key,'vip');
assert.throws(()=>applyCommand(w,{type:'ready',id}));
const frozen=structuredClone(delivery);
w=applyCommand(w,{type:'edit',id,ownerId:'magno',estimate:60,scheduled,due:businessDate(due,1)});
assert.deepEqual(w.activities[0].deliveries[0],frozen);
assert.equal(dailyProduction(w,'designer-test',today).produced,480);
assert.equal(dailyProduction(w,'magno',today).produced,0);

const move={type:'moveCard',id,performedBy:'Alice',result:'none',ownerId:'magno',estimate:60,scheduled,due,plan:'schedule'};
w=applyMoveCommand(w,{...move,destination:'review'});
assert.equal(completedMaterials(w.activities).length,1);
w=applyMoveCommand(w,{...move,destination:'revision:0',result:'changes',note:'Corrigir contraste'});
w=applyCommand(w,{type:'ready',id});
assert.equal(completedMaterials(w.activities).length,2);
assert.equal(dailyProduction(w,'magno',today).produced,60);
assert.equal(firstPass(w.activities).rate,0);
// An internal return invalidates the unfinished attempt, then credits its real completion once.
w=applyCommand(w,{type:'returnProduction',id});
assert.equal(completedMaterials(w.activities).length,1);
w=applyCommand(w,{type:'ready',id});
assert.equal(completedMaterials(w.activities).length,2);
w=applyMoveCommand(w,{...move,destination:'review'});
w=applyMoveCommand(w,{...move,destination:'stage:0'});
w=applyCommand(w,{type:'ready',id});
assert.equal(completedMaterials(w.activities).length,2,'reopening the same round must not multiply credit');
assert.equal(dailyProduction(w,'magno',today).produced,60);
// Pure transport of closed/sent material must not create production.
w=applyMoveCommand(w,{...move,destination:'finished',note:'Encerrado'});
w=applyMoveCommand(w,{...move,destination:'ready'});
assert.equal(w.activities[0].deliveries.at(-1).countsAsProduction,false);
assert.equal(completedMaterials(w.activities).length,2);

// Explicit feedback before support records the send still preserves completed work.
let beforeSend=seedWorkspace(),bid=beforeSend.activities[0].id;
beforeSend=applyCommand(beforeSend,{type:'ready',id:bid});
beforeSend=applyMoveCommand(beforeSend,{...move,id:bid,destination:'revision:0',result:'changes',note:'Cliente pediu uma versão alternativa'});
assert.equal(completedMaterials(beforeSend.activities).length,1);

// Email resends are independent operational cycles, without client rejection.
let email=seedWorkspace(),eid=email.activities[0].id;
email=applyMoveCommand(email,{...move,id:eid,destination:'resend:13'});
eid=email.activities.at(-1).id;
email=applyCommand(email,{type:'ready',id:eid});
email=applyMoveCommand(email,{...move,id:eid,destination:'review'});
email=applyMoveCommand(email,{...move,id:eid,destination:'resend:13'});
email=applyCommand(email,{type:'ready',id:eid});
assert.equal(completedMaterials(email.activities).length,2);
assert.equal(firstPass(email.activities).total,0);
assert.notEqual(email.activities.at(-1).deliveries[0].productionKey,email.activities.at(-1).deliveries[1].productionKey);

// Deterministic São Paulo day boundaries, deadlines and daily/monthly summaries.
const fixed=seedWorkspace();fixed.activities=[];
function material(ownerId,minutes,at,dueDate='2026-11-06',stage=0){
 const base=structuredClone(seedWorkspace().activities[0]);
 Object.assign(base,{id:crypto.randomUUID(),ownerId,estimate:minutes,stage,status:'ready',due:dueDate,scheduled:'2026-11-06',deliveries:[]});
 base.deliveries.push(productionDelivery(base,at));fixed.activities.push(base);return base;
}
const r=material('designer-test',480,'2026-11-07T02:59:59Z');
const m=material('magno',360,'2026-11-07T03:00:00Z');
const late=material('robson',300,'2026-11-06T18:00:00Z','2026-11-05');
material('gabriel',540,'2026-11-06T18:00:00Z');
material('murillo',600,'2026-11-06T18:00:00Z');
assert.equal(completedMaterials([r])[0].day,'2026-11-06');
assert.equal(completedMaterials([m])[0].day,'2026-11-07');
const day='2026-11-06',now='2026-11-09';
assert.equal(dailyProduction(fixed,'designer-test',day,'all',now).level.key,'vip');
assert.equal(dailyProduction(fixed,'robson',day,'all',now).level.key,'irregular');
assert.equal(dailyProduction(fixed,'gabriel',day,'all',now).level.key,'star');
assert.equal(dailyProduction(fixed,'murillo',day,'all',now).level.key,'diamond');
assert.equal(dailyProduction(fixed,'magno','2026-11-07','all',now).state,'off');
assert.equal(dailyProduction(fixed,'designer-test','2026-11-10','all',now).state,'future');
assert.equal(dailyProduction(fixed,'designer-test','2026-11-05','all',now).state,'empty');
assert.equal(dailyProduction(fixed,'designer-test',now,'all',now).provisional,true);
let stats=deliveryPerformance(fixed,'2026-11','all','all',now);
assert.equal(stats.onTime.length,3);assert.equal(stats.late.length,2);assert.equal(stats.rate,60);
assert.equal(monthProduction(fixed,'designer-test','2026-11','all',now).goalDays,1);
assert.equal(monthProduction(fixed,'designer-test','2026-11','all',now).levels.find(l=>l.key==='vip').count,1);
assert.equal(deliveryPerformance(fixed,'2026-10','all','all',now).completed.length,0);
assert.equal(deliveryPerformance(fixed,'2026-11','designer-test','all',now).completed.length,1);
assert.equal(deliveryPerformance(fixed,'2026-11','all','14',now).completed.length,0);

// Pending overdue includes queued revisions but not support/client wait or deleted cards.
for(const status of ['todo','doing','changes','queued','ready','review','approved','archived']){
 const pending=structuredClone(r);pending.id=crypto.randomUUID();pending.deliveries=[];pending.status=status;pending.due='2026-10-30';pending.scheduled=day;fixed.activities.push(pending);
}
assert.equal(deliveryPerformance(fixed,'2026-11','all','all',now).overdue.length,4);
const assigned=structuredClone(r);Object.assign(assigned,{id:crypto.randomUUID(),ownerId:'magno',deliveries:[],status:'todo',scheduled:'2026-11-05'});fixed.activities.push(assigned);
assert.equal(dailyProduction(fixed,'magno','2026-11-05','all',now).state,'rated');
assert.equal(dailyProduction(fixed,'magno','2026-11-05','all',now).level.key,'irregular');

// Historical records remain visible but never receive invented weights/deadlines.
const old=material('designer-test',180,'2026-11-06T16:00:00Z');
delete old.deliveries[0].productionMinutes;delete old.deliveries[0].due;
assert.equal(dailyProduction(fixed,'designer-test',day,'all',now).state,'incomplete');
assert.equal(dailyProduction(fixed,'designer-test',day,'all',now).produced,480);
assert.equal(deliveryPerformance(fixed,'2026-11','all','all',now).unknownDeadline.length,1);
assert.equal(monthProduction(fixed,'designer-test','2026-11','all',now).evaluatedDays,0);
const deleted=applyTrashCommand(fixed,{type:'deleteCard',id:late.id,performedBy:'Gestor'});
assert.equal(completedMaterials(deleted.activities).some(d=>d.activityId===late.id),false);
const restored=applyTrashCommand(deleted,{type:'restoreCard',id:late.id,performedBy:'Gestor'});
assert.equal(completedMaterials(restored.activities).some(d=>d.activityId===late.id),true);

// Reused or reassigned cards with a prior sent delivery (or different owner/day) must keep distinct keys.
let reused=seedWorkspace();const rid=reused.activities[0].id;
reused.activities[0].ownerId='magno';reused.activities[0].scheduled='2026-12-07';reused.activities[0].estimate=60;
reused=applyCommand(reused,{type:'ready',id:rid});
reused.activities[0].deliveries[0].readyAt='2026-12-07T17:00:00Z';
reused.activities[0].deliveries[0].sentAt='2026-12-07T18:00:00Z';
reused.activities[0].ownerId='gabriel';reused.activities[0].scheduled='2026-12-17';reused.activities[0].status='doing';reused.activities[0].estimate=45;
reused=applyCommand(reused,{type:'ready',id:rid});
assert.equal(completedMaterials(reused.activities).length,2);
assert.notEqual(reused.activities[0].deliveries[0].productionKey,reused.activities[0].deliveries[1].productionKey);
assert.equal(dailyProduction(reused,'magno','2026-12-07','all','2026-12-17').produced,60);
assert.equal(dailyProduction(reused,'gabriel','2026-12-17','all','2026-12-17').planned,45);
assert.equal(dailyProduction(reused,'gabriel','2026-12-17','all','2026-12-17').produced,45);

console.log('Passed: production thresholds, frozen weights/owners/deadlines, timer independence, round deduplication, internal returns, support transport, feedback, email resends, São Paulo dates, punctuality, daily/monthly grades, filters, missing historical data and trash restoration.');
