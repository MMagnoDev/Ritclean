import assert from 'node:assert/strict';
import {seedWorkspace,applyCommand,applyTrashCommand,expireTrash,TRASH_RETENTION_MS,firstPass,revisions,inProduction,awaitingPlan,dateKey,businessDate,deliveryBuckets,isProjectFinalized,metricActivities,movementSummary,ACTIVE_STAGES,STAGES,activityLabel,minutes,stopTimer} from '../lib/model.ts';
import {registerHooks} from 'node:module';
registerHooks({resolve(specifier,context,next){if(specifier==='./model')return {url:new URL('../lib/model.ts',import.meta.url).href,shortCircuit:true};return next(specifier,context);}});
const {applyMoveCommand,parseDestination,destinationLabel}=await import('../lib/movement.ts');
import {attachmentScope} from '../lib/attachments.ts';
const today=dateKey(),month=today.slice(0,7),due=businessDate(today,4),scheduled=businessDate(today,1);
let w=seedWorkspace();const id=w.activities[0].id,pid=w.projects[0].id;
const defaults={type:'moveCard',id,performedBy:'Alice',result:'none',destination:'stage:14',plan:'schedule',ownerId:'magno',estimate:240,due,scheduled};
assert.equal(new Set(ACTIVE_STAGES).size,ACTIVE_STAGES.length);
for(const stage of [0,1,2,3,6,20])assert.ok(ACTIVE_STAGES.includes(stage));
for(const stage of ACTIVE_STAGES){assert.equal(parseDestination('stage:'+stage).stage,stage);assert.ok(destinationLabel(parseDestination((stage===13?'resend:':'revision:')+stage)));}
for(const invalid of ['stage:999','revision:13','resend:0','approved','changes','stage:-1','stage:1.5'])assert.throws(()=>parseDestination(invalid));
const initial=JSON.stringify(w);
for(const c of [{...defaults,performedBy:''},{...defaults,performedBy:'A\nB'},{...defaults,destination:'stage:100'},{...defaults,ownerId:'invalid'},{...defaults,result:'wrong'},{...defaults,result:'changes',note:'x'},{...defaults,due:'2026-02-30'},{...defaults,scheduled:businessDate(today,5)},{...defaults,destination:'finished'}]){assert.throws(()=>applyMoveCommand(w,c));assert.equal(JSON.stringify(w),initial);}
assert.throws(()=>applyCommand(w,defaults));
w.activities[0].timer={at:new Date(Date.now()-30*60000).toISOString(),kind:'initial'};stopTimer(w.activities[0],new Date().toISOString());
w=applyCommand(w,{type:'briefing',id:pid,text:'Briefing original preservado.'});
w=applyCommand(w,{type:'timer',id});
// Skip directly from preview to mini site without manufacturing an approval.
w=applyMoveCommand(w,{...defaults,pin:'test-secret',actorId:'forged'},'trusted-account');
let mini=w.activities.at(-1);
assert.equal(mini.stage,14);assert.equal(mini.ownerId,'magno');assert.equal(mini.status,'todo');
assert.equal(w.activities[0].status,'archived');assert.equal(w.activities[0].timer,null);assert.equal(minutes(w.activities[0]),0);assert.ok(w.activities[0].logs.reduce((n,l)=>n+l.minutes,0)>=30);
assert.equal(firstPass(w.activities).total,0);assert.equal(w.projects[0].briefing,'Briefing original preservado.');
assert.deepEqual(w.projects[0].stages,[0,14]);assert.deepEqual(w.projects[0].originalStages,[0,1,2,3,4,5,6]);
assert.equal(w.movements[0].actorId,'trusted-account');assert.equal(w.events.at(-1).actorId,'trusted-account');assert.equal(JSON.stringify(w).includes('test-secret'),false);
attachmentScope(w,pid,'deliverable',id);attachmentScope(w,pid,'deliverable',mini.id);
assert.equal(w.activities.filter(inProduction).length,1);
assert.equal(movementSummary(w.activities,month,w.movements).find(r=>r.key==='14').moved,1);

// Collaborators can conclude into the ready queue; support records the send.
w=applyCommand(w,{type:'ready',id:mini.id});assert.equal(deliveryBuckets(w).ready.length,1);
w=applyMoveCommand(w,{...defaults,id:mini.id,destination:'review',note:'WhatsApp'});
mini=w.activities.find(a=>a.id===mini.id);assert.equal(mini.status,'review');assert.equal(mini.deliveries.at(-1).sentBy,'Alice');
assert.equal(mini.decisions.length,0);assert.equal(deliveryBuckets(w).review.length,1);
assert.throws(()=>applyMoveCommand(w,{...defaults,id:mini.id,destination:'review'}));

// Rejection goes to the same stage, with one revision and preserved stage ID/files.
w=applyMoveCommand(w,{...defaults,id:mini.id,destination:'revision:14',result:'changes',ownerId:'rafael',plan:'queue',note:'Ajustar capa'});
mini=w.activities.find(a=>a.id===mini.id);
assert.equal(w.activities.length,2);assert.equal(awaitingPlan(mini),true);assert.equal(revisions(mini),1);
assert.equal(activityLabel(mini),'Alteração de mini site');assert.equal(mini.scheduled,'');
assert.equal(mini.decisions[0].ownerId,'magno');assert.equal(firstPass(metricActivities(w.activities,'magno')).rate,0);
assert.equal(firstPass(metricActivities(w.activities,'rafael')).total,0);
assert.throws(()=>applyMoveCommand(w,{...defaults,id:mini.id,destination:'revision:14',result:'changes',note:'Repeated decision'}));
w=applyMoveCommand(w,{...defaults,id:mini.id,destination:'revision:14',ownerId:'rafael',result:'none'});
mini=w.activities.find(a=>a.id===mini.id);assert.equal(revisions(mini),1);assert.equal(inProduction(mini),true);
w.activities.find(a=>a.id===mini.id).timer={at:new Date(Date.now()-45*60000).toISOString(),kind:'revision'};stopTimer(w.activities.find(a=>a.id===mini.id),new Date().toISOString());
assert.equal(w.activities.find(a=>a.id===mini.id).logs.at(-1).kind,'revision');
w=applyCommand(w,{type:'ready',id:mini.id});w=applyMoveCommand(w,{...defaults,id:mini.id,destination:'review'});
w=applyMoveCommand(w,{...defaults,id:mini.id,destination:'stage:19',result:'approved',ownerId:'gabriel'});
mini=w.activities.find(a=>a.id===mini.id);let bio=w.activities.at(-1);
assert.equal(mini.status,'approved');assert.equal(bio.stage,19);assert.equal(bio.decisions.length,0);
assert.equal(firstPass(w.activities).rate,0);assert.equal(firstPass(metricActivities(w.activities,'rafael')).total,0);
assert.equal(metricActivities(w.activities,'rafael').flatMap(a=>a.logs).reduce((n,l)=>n+l.minutes,0)>=75,true);
assert.equal(movementSummary(w.activities,month,w.movements).find(r=>r.key==='19').approved,1);

// Explicit closure can skip uncontracted stages and does not approve them.
w=applyMoveCommand(w,{...defaults,id:bio.id,destination:'finished',note:'Entregas contratadas concluídas. Sem outras etapas.'});
assert.equal(isProjectFinalized(w,pid),true);assert.equal(deliveryBuckets(w).finished.length,1);
assert.equal(w.activities.find(a=>a.id===bio.id).status,'archived');assert.equal(bio.decisions.length,0);
assert.equal(deliveryBuckets(w,w.activities.filter(a=>a.ownerId==='magno')).finished.length,0);
assert.equal(deliveryBuckets(w,w.activities.filter(a=>a.ownerId==='rafael')).finished.length,1);
assert.equal(w.projects[0].finished.by,'Alice');
// Reopening returns to an existing stage, preserving approvals and attachments.
w=applyMoveCommand(w,{...defaults,id:bio.id,destination:'stage:14'});
assert.equal(w.activities.length,3);assert.equal(isProjectFinalized(w,pid),false);assert.equal(w.projects[0].finished,undefined);
assert.equal(w.activities.find(a=>a.id===mini.id).decisions.length,2);assert.equal(w.activities.filter(inProduction).length,1);
attachmentScope(w,pid,'deliverable',mini.id);
assert.equal(firstPass(metricActivities(w.activities,'magno')).rate,0);

// Deleted destinations must be restored instead of silently duplicated.
const deleted=applyTrashCommand(w,{type:'deleteCard',id,performedBy:'Rafael'});
assert.throws(()=>applyMoveCommand(deleted,{...defaults,id:mini.id,destination:'stage:0'}),/lixeira/);
assert.throws(()=>applyMoveCommand(deleted,{...defaults,id}));
const expired=expireTrash(deleted,Date.now()+TRASH_RETENTION_MS+1000).workspace;
assert.equal(expired.movements.some(m=>m.sourceId===id||m.targetId===id),false);
assert.ok(expired.activities.some(a=>a.id===mini.id));

// Resending email is an operational action, not a rejected creative delivery.
w=applyMoveCommand(w,{...defaults,id:mini.id,destination:'resend:13',plan:'queue'});
const email=w.activities.at(-1);assert.equal(activityLabel(email),'Reenviar e-mail');assert.equal(revisions(email),0);assert.equal(awaitingPlan(email),true);
assert.equal(w.activities.filter(inProduction).length,0);
assert.equal(w.activities.filter(a=>awaitingPlan(a)).length,1);
const created=applyCommand(w,{type:'create',packageName:'Vip',hasPromises:'no',firstDelivery:'2026-12-30',agreedDeadlines:'Prazo combinado em contrato',deliverables:'Identidade visual conforme contrato',name:'Avulso',agency:'Clean',stage:19,ownerId:'rafael',estimate:60,due,scheduled});
assert.deepEqual(created.projects.at(-1).stages,[19]);
assert.equal(STAGES[5],'Site');assert.equal(STAGES[2],'Apresentação');
console.log('Passed: full catalog, optional stages, arbitrary protected movement, no fabricated results, revision/owner attribution, stopped timers, delivery queues, closure/reopening, attachment continuity, deleted destinations, resend semantics, and flexible new projects.');
