import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
registerHooks({resolve(s,c,next){if(s.startsWith('.')){const u=new URL(s,c.parentURL);if(existsSync(fileURLToPath(u)+'.ts'))return {url:u.href+'.ts',shortCircuit:true};}return next(s,c);}});
const {productionDelivery}=await import('../lib/model.ts');
const {seedWorkspace}=await import('./employee-fixture.mjs');
const {executionAverages,executionTotals,monthlySpotlight,monthProduction}=await import('../lib/performance.ts');
const w=seedWorkspace();w.activities=[];
function add(ownerId,ideal,actual,serviceId='preview_full',day='2026-11-09'){
 const a={...structuredClone(seedWorkspace().activities[0]),id:crypto.randomUUID(),ownerId,estimate:ideal,serviceId,status:'ready',scheduled:day,logs:[{id:crypto.randomUUID(),at:day+'T18:00:00Z',minutes:actual,kind:'initial',ownerId}]};a.deliveries=[productionDelivery(a,day+'T18:00:00Z')];w.activities.push(a);return a;
}
add('designer-test',60,30);add('designer-test',60,30);add('designer-test',15,30,'preview_assembly');
let t=executionTotals(executionAverages(w,'2026-11','designer-test'));assert.equal(t.idealTotal,135);assert.equal(t.actualTotal,90);assert.equal(t.efficiency,150);assert.equal(t.average,30);assert.equal(t.idealAverage,45);assert.equal(t.balance,45);assert.equal(t.comparableCount,3);
// Must not average service ratios (200% + 50%) / 2 = 125%, or service means.
assert.notEqual(t.efficiency,125);
add('magno',60,120);assert.equal(executionTotals(executionAverages(w,'2026-11','magno')).efficiency,50);
t=executionTotals(executionAverages(w,'2026-11'));assert.equal(t.idealTotal,195);assert.equal(t.actualTotal,210);assert.equal(t.balance,-15);assert.equal(t.average,52.5);
assert.equal(executionTotals([]).efficiency,null);assert.equal(executionTotals([]).average,null);
let a=add('robson',60,0);assert.equal(executionTotals(executionAverages(w,'2026-11','robson')).efficiency,null);
a=add('gabriel',60,10);delete a.deliveries[0].idealMinutes;delete a.deliveries[0].productionMinutes;
t=executionTotals(executionAverages(w,'2026-11','gabriel'));assert.equal(t.comparableCount,0);assert.equal(t.count,1);assert.equal(t.actualTotal,0);assert.equal(t.measuredTotal,10);assert.equal(t.efficiency,null);
let spotlight=monthlySpotlight(w,'2026-11-10');assert.equal(spotlight.status,'ready');assert.equal(spotlight.winners[0].id,'designer-test');assert.equal(spotlight.comparisonIncomplete,true);assert.ok(!spotlight.winners.some(p=>p.id.startsWith('holding-')));
// Low output is eligible, missing historical weights do not block other measured people.
const only=seedWorkspace();only.activities=[w.activities[0]];delete only.activities[0].deliveries[0].productionMinutes;
assert.equal(monthlySpotlight(only,'2026-11-10').winners.length,0);
only.activities.push(w.activities[1]);spotlight=monthlySpotlight(only,'2026-11-10');assert.equal(spotlight.winners[0].id,'designer-test');assert.equal(spotlight.winners[0].average,60);assert.equal(spotlight.winners[0].limitedHistory,true);assert.equal(monthProduction(only,'designer-test','2026-11','all','2026-11-10').average,null);
// Future entries, no data, holding sectors, and absent measurement do not create speed/grade.
assert.equal(executionTotals(executionAverages(w,'2026-12')).count,0);assert.equal(monthlySpotlight({...w,activities:[]},'2026-11-10').status,'awaiting');
console.log('Passed: weighted designer/team totals; comparable subsets; missing/zero duration; 150% weighted ratio; provisional spotlight, missing history and unchanged official graduation.');
