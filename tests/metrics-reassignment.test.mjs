import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
registerHooks({resolve(s,c,next){if(s.startsWith('.')){const u=new URL(s,c.parentURL);if(existsSync(fileURLToPath(u)+'.ts'))return {url:u.href+'.ts',shortCircuit:true};}return next(s,c);}});
const {seedWorkspace,upgradeWorkspace,applyCommand,productionDelivery,dateKey,businessDate}=await import('../lib/model.ts');
const {executionAverages,completedMaterials}=await import('../lib/performance.ts');
const {applyMoveCommand}=await import('../lib/movement.ts');
const {reconcileTracking}=await import('../lib/day-tracking.ts');
let w=seedWorkspace();delete w.deliveryServiceVersion;
const at='2026-11-10T12:00:00.000Z';
w.activities=[44,44,15].map((n,i)=>{let a={...structuredClone(w.activities[0]),id:'a'+i,logs:[{id:'l'+i,at,minutes:n,kind:'initial',ownerId:'rafael'}],status:'ready'};a.deliveries=[productionDelivery(a,at)];if(i===2){delete a.deliveries[0].serviceId;delete a.deliveries[0].serviceLabel;delete a.deliveries[0].productionMinutes;delete a.deliveries[0].idealMinutes;}return a;});
assert.equal(executionAverages(w,'2026-11').length,2);
const before=structuredClone(w);w=upgradeWorkspace(w);const g=executionAverages(w,'2026-11')[0];assert.equal(g.count,3);assert.equal(g.total,103);assert.equal(g.idealTotal,180);assert.equal(g.balance,77);assert.equal(g.average,103/3);assert.deepEqual(w.activities.map(a=>a.logs),before.activities.map(a=>a.logs));assert.equal(w.activities[2].deliveries[0].productionMinutes,undefined);assert.equal(upgradeWorkspace(w),w);
let other=structuredClone(before);other.activities[2].serviceId='preview_sketch';assert.equal(upgradeWorkspace(other).activities[2].deliveries[0].serviceId,undefined);
let partial=structuredClone(w);delete partial.activities[2].deliveries[0].idealMinutes;const pg=executionAverages(partial,'2026-11')[0];assert.equal(pg.idealCount,2);assert.equal(pg.idealAverage,60);assert.equal(pg.averageBalance,16);assert.equal(pg.balance,32);
partial.activities[0].deliveries[0].executionMinutes=80;assert.equal(executionAverages(partial,'2026-11')[0].balance,-4);
// Reassignment neither re-completes nor re-attributes prior production.
const originalDelivery=structuredClone(w.activities[0].deliveries);let moved=applyCommand(w,{type:'reassign',id:'a0',ownerId:'robson',performedBy:'Alice'});assert.equal(moved.activities[0].ownerId,'robson');assert.deepEqual(moved.activities[0].deliveries,originalDelivery);assert.equal(completedMaterials(moved.activities).find(r=>r.activityId==='a0').ownerId,'rafael');assert.throws(()=>applyCommand(w,{type:'reassign',id:'a0',ownerId:'invalid',performedBy:'Alice'}));
// Active timer stops for old owner and stays stopped until new owner starts.
w.activities[0].status='doing';w.activities[0].timer={at:new Date(Date.now()-60000).toISOString(),kind:'initial'};
w.workDays=[{id:'day',ownerId:'rafael',day:dateKey(),startedAt:at,segments:[{id:'s',kind:'activity',activityId:'a0',startedAt:at,label:'Prévia'}]}];moved=applyCommand(w,{type:'reassign',id:'a0',ownerId:'robson',performedBy:'Alice'});reconcileTracking(moved,{type:'reassign',id:'a0'});assert.equal(moved.activities[0].timer,null);assert.equal(moved.activities[0].status,'todo');assert.equal(moved.activities[0].logs.at(-1).ownerId,'rafael');assert.ok(moved.workDays[0].segments[0].endedAt);
// Next service can be assigned to Gabriel; original delivery remains Rafael's.
const arts=await import('../lib/catalog.ts');moved=applyMoveCommand(w,{type:'moveCard',id:'a0',destination:'service:custom_arts',ownerId:'gabriel',artItems:[arts.ART_ITEMS[0].id],plan:'queue',due:businessDate(dateKey(),7),result:'none',performedBy:'Alice'});assert.equal(moved.activities.at(-1).ownerId,'gabriel');assert.equal(moved.activities.at(-1).serviceId,'custom_arts');assert.deepEqual(moved.activities[0].deliveries,originalDelivery);
// Status handoff captures production under original owner before assigning the receiver.
moved=applyMoveCommand(w,{type:'moveCard',id:'a0',destination:'review',targetOwnerId:'robson',result:'none',performedBy:'Alice'});assert.equal(moved.activities[0].ownerId,'robson');assert.equal(moved.activities[0].deliveries.at(-1).readyBy,'rafael');
console.log('Passed: legacy grouping repair, 3 previews / 103m actual / 180m ideal / +77m; incomplete ideal and negative balances; immutable production; reassignment, timer attribution and next-stage handoff.');
