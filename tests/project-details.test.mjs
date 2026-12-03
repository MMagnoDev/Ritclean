import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
registerHooks({resolve(s,c,next){if(s.startsWith('.')){const u=new URL(s,c.parentURL);if(existsSync(fileURLToPath(u)+'.ts'))return {url:u.href+'.ts',shortCircuit:true};}return next(s,c);}});
const {PACKAGES,seedWorkspace,applyCommand,applyTrashCommand,businessDate,dateKey}=await import('../lib/model.ts');
const {applyMoveCommand}=await import('../lib/movement.ts');
let w=seedWorkspace(),id=w.activities[0].id,pid=w.projects[0].id;
assert.equal(w.projects[0].packageName,undefined,'existing clients must not receive invented packages');
assert.deepEqual(PACKAGES,['Basic','Vip','Nicho','Diamond','Branding','Branding com Rafael','Outros']);
const originalActivity=structuredClone(w.activities[0]);
for(const packageName of PACKAGES){
 w=applyCommand(w,{type:'projectPackage',id:pid,packageName,status:'approved',ownerId:'magno'});
 assert.equal(w.projects[0].packageName,packageName);
 assert.deepEqual(w.activities[0],originalActivity,'commercial package is independent of production and performance');
}
const original=JSON.stringify(w);
for(const command of [
 {type:'projectPackage',id:pid,packageName:'Gold'},
 {type:'projectPackage',id:pid,packageName:123},
 {type:'projectPackage',id:'missing',packageName:'Basic'},
 {type:'projectNotes',id:pid,section:'briefing',text:'Cannot overwrite briefing'},
 {type:'projectNotes',id:pid,section:'important',text:{status:'approved'}},
 {type:'projectNotes',id:pid,section:'promises',text:'x'.repeat(30001)},
 {type:'projectNotes',id:'missing',section:'important',text:'x'},
 ]){assert.throws(()=>applyCommand(w,command));assert.equal(JSON.stringify(w),original);}
w=applyCommand(w,{type:'briefing',id:pid,text:'Briefing original'});
const notes='Cliente prefere versão horizontal.\nPreservar detalhes do monograma.';
const promises='Foi combinado um material extra.\nPrazo a confirmar com o suporte.';
w=applyCommand(w,{type:'projectNotes',id:pid,section:'important',text:notes});
w=applyCommand(w,{type:'projectNotes',id:pid,section:'promises',text:promises});
assert.equal(w.projects[0].importantNotes,notes);
assert.equal(w.projects[0].specialConditions,promises);
assert.equal(w.projects[0].briefing,'Briefing original');
assert.ok(w.projects[0].importantNotesUpdatedAt);assert.ok(w.projects[0].specialConditionsUpdatedAt);
// Reassignment and skipping steps carry the same project details to the next card.
w=applyMoveCommand(w,{type:'moveCard',id,performedBy:'Alice',destination:'stage:14',result:'none',plan:'queue',ownerId:'magno',estimate:240,due:businessDate(dateKey(),4)});
const next=w.activities.at(-1);
assert.equal(next.projectId,pid);assert.equal(next.ownerId,'magno');
assert.equal(w.projects.find(p=>p.id===next.projectId).packageName,'Outros');
assert.equal(w.projects.find(p=>p.id===next.projectId).importantNotes,notes);
assert.equal(w.projects.find(p=>p.id===next.projectId).specialConditions,promises);
const beforeTrash=structuredClone(w.projects[0]);
w=applyTrashCommand(w,{type:'deleteCard',id:next.id,performedBy:'Alice'});
w=applyTrashCommand(w,{type:'restoreCard',id:next.id,performedBy:'Alice'});
assert.deepEqual(w.projects[0],beforeTrash);
w=applyCommand(w,{type:'projectNotes',id:pid,section:'important',text:''});
assert.equal(w.projects[0].importantNotes,'');assert.equal(w.projects[0].specialConditions,promises);
w=applyCommand(w,{type:'projectPackage',id:pid,packageName:''});
assert.equal(w.projects[0].packageName,undefined);assert.equal(w.projects[0].specialConditions,promises);
w=applyCommand(w,{type:'create',packageName:'Vip',hasPromises:'no',firstDelivery:'2026-12-30',agreedDeadlines:'Prazo combinado em contrato',deliverables:'Identidade visual conforme contrato',name:'Pacote definido na entrada',agency:'Clean',packageName:'Nicho',stage:0,ownerId:'rafael',estimate:120,due:businessDate(dateKey()),scheduled:businessDate(dateKey())});
assert.equal(w.projects.at(-1).packageName,'Nicho');
const roundTrip=JSON.parse(JSON.stringify(w));assert.equal(roundTrip.projects[0].specialConditions,promises);
console.log('Passed: package order/validation, no invented legacy package, separate notes/promises/briefing, multiline persistence, independent production metrics, stage/reassignment continuity, trash/restore, clearing fields and package on creation.');
