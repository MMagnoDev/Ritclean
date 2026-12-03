import assert from 'node:assert/strict';
import {seedWorkspace as catalogSeedWorkspace,applyCommand,applyTrashCommand,deliveryBuckets,isProjectFinalized,movementSummary,firstPass,revisions,awaitingPlan,inProduction,dateKey,businessDate} from '../lib/model.ts';
// Legacy workflow coverage uses cards created before catalog service IDs.
function seedWorkspace(){const w=catalogSeedWorkspace();delete w.activities[0].serviceId;delete w.activities[0].serviceComponents;return w;}
import {attachmentScope} from '../lib/attachments.ts';

const today=dateKey(),month=today.slice(0,7),approval={type:'nextStep',result:'approved',nextMode:'queue',nextLeadDays:4,nextOwnerId:'magno',nextEstimate:240};
function send(w,id){
 const a=w.activities.find(a=>a.id===id);
 if(awaitingPlan(a))w=applyCommand(w,{type:'reschedule',id,scheduled:today});
 return applyCommand(applyCommand(w,{type:'ready',id}),{type:'submit',id,sentBy:'Suporte'});
}
let w=seedWorkspace();const id=w.activities[0].id,pid=w.projects[0].id;
w=applyCommand(w,{type:'briefing',id:pid,text:'Briefing preservado durante todo o percurso.'});
for(const command of [{type:'nextStep'},approval,{type:'nextStep',result:'changes',feedback:'Ajustar composição'}])assert.throws(()=>applyCommand(w,{...command,id}));
w=applyCommand(w,{type:'ready',id});
assert.deepEqual(Object.keys(deliveryBuckets(w)),['ready','review','finished']);
assert.deepEqual(deliveryBuckets(w).ready.map(a=>a.id),[id]);
w=applyCommand(w,{type:'submit',id,sentBy:'Suporte'});
assert.equal(deliveryBuckets(w).ready.length,0);assert.equal(deliveryBuckets(w).review.length,1);
const before=JSON.stringify(w);
for(const command of [
 {type:'nextStep',result:'invalid'},
 {type:'nextStep',result:'changes',feedback:''},
 {type:'nextStep',result:'changes',feedback:'Ajustar',revisionMode:'schedule'},
 {type:'nextStep',result:'changes',feedback:'Ajustar',revisionMode:'invalid'},
 {...approval,nextLeadDays:1.5},
 {...approval,nextOwnerId:'unknown'},
 {...approval,nextMode:'schedule',nextScheduled:businessDate(today,5)},
 {...approval,urgent:true},
]){assert.throws(()=>applyCommand(w,{...command,id}));assert.equal(JSON.stringify(w),before);}

// A rejection is one atomic movement on the same card. Client destinations cannot override it.
w=applyCommand(w,{type:'nextStep',id,result:'changes',feedback:'Ajustar tipografia',revisionMode:'queue',scheduled:today,due:businessDate(today,2),destination:{kind:'finished',stage:6}});
let a=w.activities[0];
assert.equal(w.activities.length,1);assert.equal(a.id,id);assert.equal(a.projectId,pid);assert.equal(a.stage,0);
assert.equal(a.scheduled,'');assert.equal(awaitingPlan(a),true);assert.equal(revisions(a),1);
assert.deepEqual(a.decisions[0].destination,{kind:'revision',stage:0,ownerId:'rafael',scheduled:'',due:businessDate(today,2)});
assert.deepEqual(deliveryBuckets(w),{ready:[],review:[],finished:[]});
assert.deepEqual(firstPass(w.activities,month),{total:1,approved:0,rate:0});
assert.throws(()=>applyCommand(w,{type:'nextStep',id,result:'changes',feedback:'Clique repetido'}));
attachmentScope(w,pid,'deliverable',id);attachmentScope(w,pid,'briefing',null);

w=send(w,id);
w=applyCommand(w,{type:'nextStep',id,result:'changes',feedback:'Segunda rodada',revisionMode:'schedule',scheduled:businessDate(today,1),due:businessDate(today,3)});
a=w.activities[0];assert.equal(inProduction(a),true);assert.equal(revisions(a),2);
assert.equal(a.decisions[1].destination.scheduled,businessDate(today,1));
w=send(w,id);
const sourceDeliveries=structuredClone(w.activities[0].deliveries);
w=applyCommand(w,{...approval,id,destination:{kind:'finished',stage:6},nextStage:6});
a=w.activities[0];const next=w.activities[1];
assert.equal(a.status,'approved');assert.equal(next.stage,1);assert.equal(next.status,'queued');
assert.deepEqual(a.deliveries,sourceDeliveries);assert.equal(a.decisions.length,3);
assert.deepEqual(a.decisions.at(-1).destination,{kind:'stage',stage:1,ownerId:'magno',due:businessDate(today,4),scheduled:''});
assert.equal(next.ownerId,'magno');assert.equal(next.due,businessDate(today,4));
assert.equal(isProjectFinalized(w,pid),false);assert.equal(deliveryBuckets(w,[a]).finished.length,0);
assert.equal(w.projects[0].briefing,'Briefing preservado durante todo o percurso.');
attachmentScope(w,pid,'deliverable',id);assert.throws(()=>applyCommand(w,{...approval,id}));
assert.deepEqual(firstPass(w.activities,month),{total:1,approved:0,rate:0});
assert.deepEqual(movementSummary(w.activities,month).map(r=>[r.key,r.approved,r.changes]),[['0',0,2],['1',1,0]]);

// Complete the remaining process; all stages are retained but the final project appears once.
for(let stage=1;stage<7;stage++){
 const current=w.activities.find(a=>a.projectId===pid&&a.stage===stage);
 w=send(w,current.id);
 if(stage===6){
  const deleted=applyTrashCommand(w,{type:'deleteCard',id,performedBy:'Rafael'});
  assert.throws(()=>applyCommand(deleted,{...approval,id:current.id}),/restaure/);
  assert.equal(isProjectFinalized(deleted,pid),false);
  w=applyTrashCommand(deleted,{type:'restoreCard',id,performedBy:'Rafael'});
 }
 w=applyCommand(w,{...approval,id:current.id,nextMode:'schedule',nextScheduled:businessDate(today,1)});
}
assert.equal(w.activities.length,7);assert.equal(isProjectFinalized(w,pid),true);
assert.equal(deliveryBuckets(w).finished.length,1);assert.equal(deliveryBuckets(w).finished[0].stage,6);
assert.equal(deliveryBuckets(w,w.activities.filter(a=>a.ownerId==='rafael')).finished.length,1);
assert.equal(deliveryBuckets(w,[]).finished.length,0);
assert.equal(w.activities.at(-1).decisions.at(-1).destination.kind,'finished');
const rows=movementSummary(w.activities,month);
assert.equal(rows.reduce((n,r)=>n+r.approved+r.changes,0),9);
assert.equal(rows.find(r=>r.key==='finished').approved,1);
assert.deepEqual(firstPass(w.activities,month),{total:7,approved:6,rate:86});
assert.equal(deliveryBuckets(applyTrashCommand(w,{type:'deleteCard',id,performedBy:'Rafael'})).finished.length,0);

// Existing records keep their original first-pass result and are not given invented destinations.
const legacy={...structuredClone(w.activities[0]),id:'legacy',decisions:[{type:'approved',at:new Date().toISOString(),feedback:''}]};
assert.equal(movementSummary([legacy],month)[0].key,'unrecorded');
legacy.decisions[0].at='2020-01-15T12:00:00Z';assert.deepEqual(movementSummary([legacy],month),[]);
assert.equal(movementSummary([legacy],'2020-01')[0].approved,1);
const deletedLegacy=applyTrashCommand({...w,activities:[legacy]},{type:'deleteCard',id:'legacy',performedBy:'Rafael'});
assert.deepEqual(movementSummary(deletedLegacy.activities,'2020-01'),[]);

// Projects that intentionally start at the final stage need only their configured stages.
let short=applyCommand(seedWorkspace(),{type:'create',packageName:'Vip',hasPromises:'no',firstDelivery:'2026-12-30',agreedDeadlines:'Prazo combinado em contrato',deliverables:'Identidade visual conforme contrato',name:'Consultoria avulsa',agency:'Clean',stage:6,ownerId:'rafael',estimate:120,due:businessDate(today,2),scheduled:today});
const last=short.activities.at(-1);short=send(short,last.id);short=applyCommand(short,{type:'nextStep',id:last.id,result:'approved'});
assert.equal(isProjectFinalized(short,last.projectId),true);assert.equal(deliveryBuckets(short).finished.length,1);
console.log('Passed: three delivery sectors, atomic next-step validation, revision scheduling, destination history, attachment continuity, one-time metrics, complete-project counting, collaborator filters, deletion/restore guards and legacy records.');
