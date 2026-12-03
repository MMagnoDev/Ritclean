import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,next){if(['./model','./performance','./production-day'].includes(s))return {url:new URL('../lib/'+s.slice(2)+'.ts',import.meta.url).href,shortCircuit:true};return next(s,c);}});
const {repairDecemberProduction}=await import('../lib/december-production-repair.ts');
const {seedWorkspace}=await import('../lib/model.ts');
const {dailyProduction}=await import('../lib/performance.ts');
const day='2026-12-03',owner='gabriel',w=seedWorkspace();
const examples=[
 ['87d022c6-22d9-42ef-abff-3a1428a8bb85','a5d933e8-83ff-4eef-814b-11ba5577e71b','outdoor',45,'2026-12-03T14:35:33.376Z'],
 ['82823abf-3fde-4886-bbf8-7dd57d68b5f7','3f7c0612-2ef5-4c92-bf10-220068206973','business_card',15,'2026-12-03T15:40:36.468Z'],
];
w.activities=examples.map(([id,completion,item,minutes,readyAt])=>{
 const component={id:item,label:item,minutes,days:7,quantity:1};
 const delivery={id:completion+'-delivery',round:0,readyAt,readyBy:owner,scheduled:day,countsAsProduction:true,productionMinutes:minutes,idealMinutes:minutes,executionMinutes:32,productionKey:id+':round:0',serviceComponents:[component]};
 return {...w.activities[0],id,ownerId:owner,stage:3,scheduled:day,status:'ready',estimate:minutes,serviceId:'custom_arts',artItems:[item],serviceComponents:[component],timeAudit:[{id:completion,ownerId:owner,at:readyAt,action:'complete'}],deliveries:[delivery]};
});
const outdoor=w.activities[0];
outdoor.deliveries.unshift({...outdoor.deliveries[0],id:'previous',scheduled:'2026-11-30',readyAt:'2026-11-30T14:54:47.750Z',productionMinutes:20});
w.workDays=[{id:'day',ownerId:owner,day,startedAt:day+'T12:00:00Z',endedAt:day+'T20:00:00Z',segments:[],closedProduction:{minutes:15,count:1,unknown:0}}];
const original=structuredClone(w);
const fixed=repairDecemberProduction(w);
assert.deepEqual(w,original);
assert.equal(dailyProduction(fixed,owner,day).produced,75);
assert.equal(dailyProduction(fixed,owner,day).planned,75);
assert.equal(dailyProduction(fixed,owner,'2026-11-30').produced,20);
assert.deepEqual(fixed.activities[0].deliveries[0],outdoor.deliveries[0]);
assert.equal(fixed.activities[1].estimate,30);
assert.equal(fixed.activities[1].serviceComponents[0].minutes,30);
assert.deepEqual(fixed.workDays[0].closedProduction,{minutes:75,count:2,unknown:0});
assert.deepEqual(fixed.activities.map(a=>a.timeAudit),w.activities.map(a=>a.timeAudit));
assert.deepEqual(fixed.activities.map(a=>a.deliveries.map(d=>d.executionMinutes)),w.activities.map(a=>a.deliveries.map(d=>d.executionMinutes)));
assert.strictEqual(repairDecemberProduction(fixed),fixed);
const missing=structuredClone(w);missing.activities[0].timeAudit=[];
assert.strictEqual(repairDecemberProduction(missing),missing);
