import {fillTestDay} from './day-plan-fixture.mjs';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
// Execute the real route handlers and D1 statements against an isolated SQLite DB.
const sqlite=new DatabaseSync(':memory:');
for(const name of ['0000_oval_nextwave.sql','0001_sparkling_tyrannus.sql','0002_curious_frog_thor.sql'])sqlite.exec(readFileSync(new URL('../drizzle/'+name,import.meta.url),'utf8'));
const db={prepare(sql){let values=[];const statement={bind(...v){values=v;return statement;},async first(){return sqlite.prepare(sql).get(...values)??null;},async all(){return {results:sqlite.prepare(sql).all(...values)};},async run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...values).changes)}};}};return statement;},async batch(statements){sqlite.exec('BEGIN');try{const results=[];for(const s of statements)results.push(await s.run());sqlite.exec('COMMIT');return results;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
const removed=[];globalThis.__testEnv={DB:db,BUCKET:{async delete(keys){removed.push(...keys);},async head(key){return key==='completion-proof'?{size:5}:null;}}};
registerHooks({resolve(specifier,context,next){if(specifier==='cloudflare:workers')return {url:'data:text/javascript,export const env=globalThis.__testEnv',shortCircuit:true};if(specifier.startsWith('.')){const url=new URL(specifier,context.parentURL);if(existsSync(fileURLToPath(url)+'.ts'))return {url:url.href+'.ts',shortCircuit:true};}return next(specifier,context);}});
const {seedWorkspace}=await import('../lib/model.ts');
const workspace=await import('../app/api/workspace/route.ts');
const security=await import('../app/api/deletion-security/route.ts');
const leadership=await import('../app/api/leadership/route.ts');let leaderCookie='';
async function signIn(pin){const r=await leadership.POST(request('/api/leadership',{pin,name:'Rafael'}));assert.equal(r.status,200);leaderCookie=r.headers.get('set-cookie').split(';')[0];}
const state=seedWorkspace(),id=state.activities[0].id;
sqlite.prepare('INSERT INTO workspaces(id,data,version) VALUES(?,?,?)').run('main',JSON.stringify(state),1);
function request(path,body,origin='https://ritclean.test'){return new Request('https://ritclean.test'+path,{method:'POST',headers:{'content-type':'application/json',origin,'oai-authenticated-user-id':'trusted-user',cookie:leaderCookie},body:JSON.stringify(body)});}
const config=(body)=>security.POST(request('/api/deletion-security',body));
const current=()=>sqlite.prepare('SELECT data,version FROM workspaces').get();
const change=(command,version=current().version)=>workspace.POST(request('/api/workspace',{version,command}));
const deletion=(pin='23456789')=>({type:'deleteCard',id,performedBy:'Rafael',pin});
assert.equal((await change({type:'setUrgency',id,urgent:true,performedBy:'Rafael',pin:'23456789'})).status,409);
assert.equal((await change(deletion())).status,409);assert.equal(current().version,1);
assert.equal((await config({newPin:'23456789',confirmation:'23456788'})).status,400);
assert.equal((await config({newPin:'23456789',confirmation:'23456789'})).status,200);await signIn('23456789');
const status=await (await security.GET()).json();assert.equal(status.configured,true);assert.equal(status.hash,undefined);assert.equal(status.salt,undefined);
assert.equal((await config({newPin:'34567890',confirmation:'34567890'})).status,403);
sqlite.prepare('UPDATE deletion_security SET attempts=0').run();
// Concurrent wrong guesses cannot bypass the shared reservation counter.
const attempts=await Promise.all(Array.from({length:6},(_,i)=>change(i%2?{type:'setUrgency',id,urgent:true,performedBy:'Rafael',pin:'11111111'}:deletion('11111111'))));
assert.equal(attempts.filter(r=>r.status===403).length,5);assert.equal(attempts.filter(r=>r.status===429).length,1);
assert.equal(current().version,1);assert.equal((await change(deletion())).status,429);
sqlite.prepare('UPDATE deletion_security SET window_start=0').run();
assert.equal((await change({...deletion(),performedBy:''})).status,400);assert.equal(current().version,1);
assert.equal((await workspace.POST(request('/api/workspace',{version:1,command:deletion()},'https://other.test'))).status,403);
assert.equal((await change(deletion(),0)).status,409);
// Urgency uses exactly the same configured PIN and mandatory server guard.
const urgency={type:'setUrgency',id,urgent:true,performedBy:'Rafael'};
assert.equal((await change(urgency)).status,403);
assert.equal((await change({...urgency,pin:'11111111'})).status,403);
assert.equal((await change({...urgency,pin:'23456789',performedBy:''})).status,400);
let urgentResponse=await change({...urgency,pin:'23456789',actorId:'forged'});assert.equal(urgentResponse.status,200);
let urgentPayload=await urgentResponse.json();assert.equal(urgentPayload.workspace.activities[0].urgent.actorId,'trusted-user');assert.equal(urgentPayload.workspace.events.at(-1).actorId,'trusted-user');assert.equal(JSON.stringify(urgentPayload).includes('23456789'),false);
const a=urgentPayload.workspace.activities[0],edit={type:'edit',id,ownerId:a.ownerId,estimate:a.estimate,scheduled:a.scheduled,due:a.due,priority:a.priority};
assert.equal((await change({...edit,urgent:false})).status,400);
assert.equal((await change(edit)).status,200);assert.ok(JSON.parse(current().data).activities[0].urgent);
assert.equal((await change({...urgency,urgent:false})).status,403);
assert.equal((await change({...urgency,urgent:false,pin:'23456789'})).status,200);
assert.equal(JSON.parse(current().data).activities[0].urgent,undefined);
let response=await change({...deletion(),actorId:'forged'});assert.equal(response.status,200);
let payload=await response.json();assert.equal(payload.workspace.deletionHistory[0].actorId,'trusted-user');assert.ok(payload.workspace.activities[0].deleted);assert.equal(JSON.stringify(payload).includes('23456789'),false);
assert.equal((await change({type:'timer',id})).status,403);
assert.equal((await change({type:'restoreCard',id,performedBy:'Magno'})).status,200);
assert.equal((await config({currentPin:'23456789',newPin:'34567890',confirmation:'34567890'})).status,200);await signIn('34567890');
assert.equal((await change({...urgency,pin:'23456789'})).status,403);assert.equal((await change({...urgency,pin:'34567890'})).status,200);
assert.equal((await change(deletion())).status,403);assert.equal((await change(deletion('34567890'))).status,200);
// Expiration is enforced on reads, removes stage files via durable cleanup,
// preserves the client/briefing and keeps the minimal audit record.
let row=current(),w=JSON.parse(row.data);w.activities[0].deleted.expiresAt=new Date(Date.now()-1).toISOString();
sqlite.prepare('UPDATE workspaces SET data=?').run(JSON.stringify(w));
sqlite.prepare('INSERT INTO attachments(id,project_id,activity_id,kind,name,size,mime,object_key,created_at) VALUES(?,?,?,?,?,?,?,?,?)').run('file',state.projects[0].id,id,'deliverable','test.pdf',5,'application/pdf','test-stage-object',new Date().toISOString());
response=await workspace.GET(request('/api/workspace',{}));assert.equal(response.status,200);payload=await response.json();assert.equal(payload.workspace.activities.length,0);assert.equal(payload.workspace.projects.length,1);assert.ok(payload.workspace.deletionHistory.at(-1).purgedAt);assert.deepEqual(removed,['test-stage-object']);assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM attachments').get().n,0);assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM trash_cleanup').get().n,0);
assert.equal((await change({type:'restoreCard',id,performedBy:'Rafael'})).status,400);
console.log('Passed: real API + SQLite integration, setup/rotation, no secret leaks, shared deletion/urgency PIN, parallel PIN throttling, origin/version guards, actor spoof prevention, deletion/restore, 15-day expiry and R2 cleanup.');
// Every support path is PIN-protected, including legacy API aliases.
const created=await change({type:'create',packageName:'Vip',hasPromises:'no',firstDelivery:'2026-12-30',agreedDeadlines:'Prazo combinado em contrato',deliverables:'Identidade visual conforme contrato',name:'Security move fixture',agency:'Clean',stage:0,ownerId:'rafael',estimate:60,due:'2026-12-30',scheduled:'2026-12-01'});
assert.equal(created.status,200);const moveId=(await created.json()).workspace.activities.at(-1).id;
const move={type:'moveCard',id:moveId,destination:'stage:14',result:'none',performedBy:'Alice',plan:'queue',ownerId:'magno',estimate:120,due:'2026-12-30'};
for(const type of ['moveCard','submit','returnProduction','nextStep','approve','changes']){
 sqlite.prepare('UPDATE deletion_security SET attempts=0').run();
 assert.equal((await change({...move,type,pin:undefined})).status,403);
}
sqlite.prepare('UPDATE deletion_security SET attempts=0').run();
const untouched=current();
assert.equal((await change({...move,pin:'11111111'})).status,403);assert.deepEqual(current(),untouched);
assert.equal((await change({...move,pin:'34567890',performedBy:''})).status,400);
const logoSource=JSON.parse(current().data).activities.find(a=>a.id===moveId);sqlite.prepare('INSERT INTO attachments(id,project_id,activity_id,kind,name,size,mime,object_key,created_at) VALUES(?,?,?,?,?,?,?,?,?)').run('logo-proof',logoSource.projectId,moveId,'deliverable','logo.pdf',5,'application/pdf','completion-proof',new Date().toISOString());
assert.equal((await change({...move,pin:'34567890',actorId:'spoofed',approvedLogoId:'logo-proof',logoApprovedConfirmed:true})).status,200);
const moved=JSON.parse(current().data);assert.equal(moved.movements.at(-1).actorId,'trusted-user');assert.equal(moved.activities.at(-1).stage,14);assert.equal(moved.activities.at(-1).status,'queued');assert.equal(JSON.stringify(moved).includes('34567890'),false);
assert.equal((await change({...move,pin:'34567890'},untouched.version)).status,409);
assert.equal((await change({type:'reschedule',id:moved.activities.at(-1).id,scheduled:'2026-12-01'})).status,200);
const prepared=JSON.parse(current().data);fillTestDay(prepared,'magno','2026-12-01');
sqlite.prepare('UPDATE workspaces SET data=?,version=version+1 WHERE id=?').run(JSON.stringify(prepared),'main');
const {createEmployeePins,pinPeople}=await import('../lib/employee-pins.ts');const magnoPin=(await createEmployeePins(pinPeople(moved))).find(p=>p.key==='design:magno').pin;
assert.equal((await change({type:'ready',id:moved.activities.at(-1).id,confirmedName:'Magno',pin:magnoPin})).status,400);
sqlite.prepare('INSERT INTO attachments(id,project_id,activity_id,kind,name,size,mime,object_key,created_at) VALUES(?,?,?,?,?,?,?,?,?)').run('proof',moved.activities.at(-1).projectId,moved.activities.at(-1).id,'deliverable','material.pdf',5,'application/pdf','completion-proof',new Date().toISOString());
assert.equal((await change({type:'startDay',ownerId:'magno',confirmedName:'Magno',pin:magnoPin})).status,200);
assert.equal((await change({type:'startActivity',id:moved.activities.at(-1).id,confirmedName:'Magno',pin:magnoPin})).status,200);
assert.equal((await change({type:'ready',id:moved.activities.at(-1).id,confirmedName:'Magno',pin:magnoPin})).status,200);
console.log('Passed: all support transitions require the same PIN, valid move audit, no client actor spoofing or secret leakage, version checks and collaborator completion with personal PIN.');
sqlite.close();
