import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
registerHooks({resolve(s,c,next){if(s.startsWith('.')){const u=new URL(s,c.parentURL);if(existsSync(fileURLToPath(u)+'.ts'))return {url:u.href+'.ts',shortCircuit:true};}return next(s,c);}});
const {productionDelivery,upgradeWorkspace}=await import('../lib/model.ts');
const {seedWorkspace}=await import('./employee-fixture.mjs');
const {monthProduction,monthlySpotlight,executionAverages}=await import('../lib/performance.ts');
const today='2026-11-10',month='2026-11';
const empty=()=>({...seedWorkspace(),activities:[]});
function add(w,ownerId,minutes,day,status='ready'){
 const a=structuredClone(seedWorkspace().activities[0]);
 Object.assign(a,{id:crypto.randomUUID(),ownerId,estimate:minutes,scheduled:day,status,deliveries:[],logs:[]});
 if(status==='ready')a.deliveries=[productionDelivery(a,day+'T18:00:00Z')];
 w.activities.push(a);return a;
}
let w=empty();add(w,'designer-test',360,'2026-11-05');add(w,'designer-test',600,'2026-11-06');
let m=monthProduction(w,'designer-test',month,'all',today);
assert.equal(m.average,480);assert.equal(m.level.key,'vip');assert.equal(m.evaluatedDays,2);assert.equal(m.provisional,true);
assert.equal(monthProduction(w,'designer-test',month,'all','2026-12-01').provisional,false);
// Zero-output assigned days count; future, weekend and no-demand days do not.
add(w,'designer-test',300,'2026-11-09','todo');add(w,'designer-test',900,'2026-11-07');add(w,'designer-test',900,'2026-11-11');
m=monthProduction(w,'designer-test',month,'all',today);assert.equal(m.average,320);assert.equal(m.evaluatedDays,3);
assert.equal(monthProduction(w,'magno',month,'all',today).average,null);
assert.equal(monthProduction(w,'designer-test','2026-12','all',today).average,null);
const unknown=add(w,'designer-test',60,'2026-11-10');delete unknown.deliveries[0].productionMinutes;
assert.equal(monthProduction(w,'designer-test',month,'all',today).level,null);assert.equal(monthlySpotlight(w,today).status,'ready');assert.equal(monthlySpotlight(w,today).comparisonIncomplete,true);assert.equal(monthlySpotlight(w,today).winners[0].id,'designer-test');assert.equal(monthlySpotlight(w,today).winners[0].limitedHistory,true);
// Rank by graduation first, then uncapped ratio to that individual's tier.
w=empty();add(w,'designer-test',660,'2026-11-05');add(w,'magno',462,'2026-11-05');
let spotlight=monthlySpotlight(w,today);assert.equal(spotlight.winners.length,2);assert.equal(spotlight.winners[0].ratio,1.1);
assert.equal(spotlight.winners.find(p=>p.id==='magno').baseline,420);
add(w,'magno',468,'2026-11-06');spotlight=monthlySpotlight(w,today);assert.equal(spotlight.winners.length,1);assert.equal(spotlight.winners[0].id,'magno');
add(w,'robson',599,'2026-11-06');assert.equal(monthlySpotlight(w,today).winners[0].id,'magno');
const before=monthlySpotlight(w,today).winners[0].id;w.activities.reverse();assert.equal(monthlySpotlight(w,today).winners[0].id,before);
w=empty();add(w,'magno',239,'2026-11-05');assert.equal(monthlySpotlight(w,today).status,'ready');assert.equal(monthlySpotlight(w,today).winners[0].level.key,'irregular');assert.equal(monthlySpotlight(w,today).winners[0].baseline,300);
for(const [minutes,key] of [[240,'regular'],[300,'vip'],[360,'star'],[420,'diamond']]){const x=empty();add(x,'magno',minutes,'2026-11-05');assert.equal(monthProduction(x,'magno',month,'all',today).level.key,key);}
// A missing stopwatch measurement is not zero and does not remove production credit.
w=empty();add(w,'designer-test',60,'2026-11-05');let a=add(w,'designer-test',60,'2026-11-06');a.deliveries[0].executionMinutes=20;
const average=executionAverages(w,month,'designer-test')[0];assert.equal(average.missing,1);assert.equal(average.count,1);assert.equal(average.average,20);assert.equal(monthProduction(w,'designer-test',month,'all',today).produced,120);
// Capacity correction runs once, preserves operational history and later leader edits.
w=seedWorkspace();delete w.weeklyCapacityVersion;w.people.find(p=>p.id==='magno').capacity=40;
const previous=structuredClone(w),upgraded=upgradeWorkspace(w);assert.equal(upgraded.people.find(p=>p.id==='magno').capacity,25);assert.deepEqual(w,previous);assert.deepEqual(upgraded.activities,w.activities);assert.deepEqual(upgraded.projects,w.projects);assert.deepEqual(upgraded.events,w.events);assert.equal(upgradeWorkspace(upgraded),upgraded);
upgraded.people.find(p=>p.id==='magno').capacity=45;assert.equal(upgradeWorkspace(upgraded).people.find(p=>p.id==='magno').capacity,45);
console.log('Passed: monthly compensation, zero-output days, missing data, month boundaries, custom grades, proportional spotlight/ties, missing clock measurement and one-time 40h capacity migration.');
{
 const existing=seedWorkspace();
 existing.weeklyCapacityVersion=2;
 existing.people.find(p=>p.id==='magno').capacity=40;
 existing.people.find(p=>p.id==='robson').capacity=42;
 const migrated=upgradeWorkspace(existing),expected=structuredClone(existing);
 expected.weeklyCapacityVersion=3;
 expected.people.find(p=>p.id==='magno').capacity=25;
 assert.deepEqual(migrated,expected);
 assert.equal(upgradeWorkspace(migrated),migrated);
}
