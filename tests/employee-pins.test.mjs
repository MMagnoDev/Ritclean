import {fillTestDay} from './day-plan-fixture.mjs';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {registerHooks} from 'node:module';
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const sql=new DatabaseSync(':memory:');for(const n of readdirSync(new URL('../drizzle/',import.meta.url)).filter(n=>n.endsWith('.sql')).sort())sql.exec(readFileSync(new URL('../drizzle/'+n,import.meta.url),'utf8'));
const db={prepare(q){let a=[];const s={bind(...v){a=v;return s;},async first(){return sql.prepare(q).get(...a)??null;},async all(){return {results:sql.prepare(q).all(...a)};},async run(){return {meta:{changes:Number(sql.prepare(q).run(...a).changes)}};}};return s;},async batch(stmts){sql.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
globalThis.__testEnv={DB:db,BUCKET:{async put(){},async delete(){}}};
registerHooks({resolve(s,c,next){if(s==='cloudflare:workers')return {url:'data:text/javascript,export const env=globalThis.__testEnv',shortCircuit:true};if(s.startsWith('.')){const u=new URL(s,c.parentURL);if(existsSync(fileURLToPath(u)+'.ts'))return {url:u.href+'.ts',shortCircuit:true};}return next(s,c);}});
const {seedWorkspace,dateKey}=await import('../lib/model.ts');
const {configureDeletionPin}=await import('../lib/deletion-security.ts');
const {pinPeople,createEmployeePins,employeePinStatus,authorizePersonPin}=await import('../lib/employee-pins.ts');
const workspace=await import('../app/api/workspace/route.ts'),commercial=await import('../app/api/commercial/route.ts'),admin=await import('../app/api/employee-pins/route.ts'),provision=await import('../app/api/employee-pins/provision/route.ts');
const {unlockLeader}=await import('../lib/leadership.ts');
const {readBusiness,writeBusiness}=await import('../lib/business-store.ts');
const req=(path,body,headers={})=>new Request('https://local.test/api/'+path,{...(body?{method:'POST',body:JSON.stringify(body)}:{}),headers:{'content-type':'application/json',...headers}});
const w=seedWorkspace();fillTestDay(w,'magno');sql.prepare('INSERT INTO workspaces(id,data,version) VALUES(?,?,?)').run('main',JSON.stringify(w),1);
await configureDeletionPin('246810',null);
const people=pinPeople(w),person=key=>people.find(p=>p.key===key);
assert.equal((await admin.GET(req('employee-pins'))).status,403);
assert.equal((await admin.POST(req('employee-pins',{action:'create-missing'}))).status,403);
assert.equal((await provision.POST(req('employee-pins/provision',{action:'create-missing'},{'oai-authenticated-user-id':'other','oai-authenticated-user-email':'other@example.com'}))).status,403);
assert.equal((await provision.POST(req('employee-pins/provision',{action:'create-missing'},{origin:'https://evil.test'}))).status,403);
const result=await provision.POST(req('employee-pins/provision',{action:'create-missing'}));assert.equal(result.status,200);
const created=(await result.json()).created,pins=Object.fromEntries(created.map(p=>[p.key,p.pin]));
assert.equal(created.length,7);assert.equal(new Set(created.map(p=>p.pin)).size,7);assert.equal(sql.prepare('SELECT count(*) n FROM employee_pins').get().n,7);
assert.ok(created.every(p=>/^\d{8}$/.test(p.pin)));assert.equal(pins['design:rafael'],undefined);assert.equal(pins['commercial:raquel'],undefined);
const before=sql.prepare('SELECT * FROM employee_pins ORDER BY id').all();assert.deepEqual(await createEmployeePins(people),[]);assert.deepEqual(sql.prepare('SELECT * FROM employee_pins ORDER BY id').all(),before);
for(const p of created){assert.ok(!JSON.stringify(before).includes(p.pin));assert.ok(!JSON.stringify(await employeePinStatus(people)).includes(p.pin));}
const leader=await unlockLeader(req('leadership'),'246810','Rafael'),cookie=leader.cookie.split(';')[0];
assert.equal((await admin.GET(req('employee-pins',undefined,{cookie}))).status,200);
for(const [name,pin] of [['Mariana',pins['commercial:gustavo']],['Gustavo',pins['commercial:mariana']],['Gustavo','246810']])await assert.rejects(authorizePersonPin(person('commercial:gustavo'),name,pin),e=>e.status===403);
assert.ok((await authorizePersonPin(person('commercial:gustavo'),'Gustavo',pins['commercial:gustavo'])).employee);
assert.ok((await authorizePersonPin(person('commercial:raquel'),'Raquel','246810')).leaderRevision);
const wc=()=>sql.prepare('SELECT * FROM workspaces WHERE id=?').get('main');
const change=command=>workspace.POST(req('workspace',{version:wc().version,command}));
let pre=wc();assert.equal((await change({type:'startDay',ownerId:'magno',confirmedName:'Magno'})).status,403);assert.deepEqual(wc(),pre);
assert.equal((await change({type:'startDay',ownerId:'magno',confirmedName:'Magno',pin:pins['design:robson']})).status,403);assert.deepEqual(wc(),pre);
assert.equal((await change({type:'startDay',ownerId:'magno',confirmedName:'Magno',pin:'246810'})).status,403);assert.deepEqual(wc(),pre);
let r=await change({type:'startDay',ownerId:'magno',confirmedName:'Magno',pin:pins['design:magno']});assert.equal(r.status,200);let payload=await r.json();assert.equal(payload.workspace.workDays[0].ownerId,'magno');
assert.ok(!JSON.stringify(payload).includes(pins['design:magno']));assert.ok(!wc().data.includes(pins['design:magno']));assert.equal(payload.access.leader,false);
const reviews=await import('../app/api/day-review/route.ts');
const week=w.activities.find(a=>a.ownerId==='magno').scheduled;
assert.equal((await reviews.POST(req('day-review',{ownerId:'magno',week,pin:pins['design:robson']}))).status,403);
const reviewResponse=await reviews.POST(req('day-review',{ownerId:'magno',week,pin:pins['design:magno']}));
assert.equal(reviewResponse.status,200);assert.equal((await reviewResponse.json()).days.length,7);
assert.equal((await reviews.POST(req('day-review',{ownerId:'rafael',week,pin:'246810'}))).status,403);
const activity=w.activities[0].id;pre=wc();assert.equal((await change({type:'timer',id:activity,confirmedName:'Rafael'})).status,403);assert.deepEqual(wc(),pre);
r=await change({type:'timer',id:activity,confirmedName:'Rafael',pin:'246810'});assert.equal(r.status,200);assert.ok(JSON.parse(wc().data).activities[0].timer);assert.equal(JSON.parse(wc().data).workDays.some(d=>d.ownerId==='rafael'),false);
// Important-note consent is authenticated and committed atomically with start.
// A client-supplied acknowledgement record, old text or another designer's PIN
// cannot satisfy the server gate (including the legacy timer command).
{
 const restore=wc(),fixture=seedWorkspace();fixture.activities[0].ownerId='magno';
 fillTestDay(fixture,'magno');
 fixture.projects[0].importantNotes='Não usar símbolos de odontologia.\nConferir a grafia da marca.';
 fixture.projects[0].importantNotesUpdatedAt='2026-11-01T12:00:00Z';
 sql.prepare('UPDATE workspaces SET data=?,version=version+1 WHERE id=?').run(JSON.stringify(fixture),'main');
 const id=fixture.activities[0].id,projectId=fixture.projects[0].id;
 const current=()=>JSON.parse(wc().data),consent=()=>({notesRead:true,notesReadText:current().projects[0].importantNotes,notesReadUpdatedAt:current().projects[0].importantNotesUpdatedAt??''});
 const start={type:'startActivity',id,confirmedName:'Magno'};
 const unchanged=async(c,status)=>{const before=wc();const response=await change(c);assert.equal(response.status,status,await response.clone().text());assert.deepEqual(wc(),before);return response;};
 // Even a valid confirmation must not persist if the day cannot start the task.
 await unchanged({...start,...consent(),pin:pins['design:magno']},400);
 assert.equal((await change({type:'startDay',ownerId:'magno',confirmedName:'Magno',pin:pins['design:magno']})).status,200);
 assert.equal((await unchanged(start,400)).headers.get('cache-control'),'private, no-store');
 await unchanged({...start,noteAcknowledgements:[{ownerId:'magno'}]},400);
 await unchanged({...start,...consent(),notesReadText:'outdated',pin:pins['design:magno']},400);
 await unchanged({...start,...consent(),confirmedName:'Robson',pin:pins['design:robson']},403);
 await unchanged({...start,...consent(),pin:pins['design:robson']},403);
 await unchanged({...start,...consent(),pin:'246810'},403);
 await unchanged({...start,...consent()},403);
 const approved=await change({...start,...consent(),pin:pins['design:magno'],at:'1900-01-01',name:'forged'});assert.equal(approved.status,200,await approved.clone().text());
 let record=current().projects[0].noteAcknowledgements[0];assert.equal(record.ownerId,'magno');assert.equal(record.name,'Magno');assert.equal(record.text,fixture.projects[0].importantNotes);assert.ok(record.at.startsWith(new Date().toISOString().slice(0,10)));assert.ok(current().activities[0].timer);assert.equal(current().projects[0].noteAcknowledgements.length,1);
 assert.ok(!wc().data.includes(pins['design:magno']));
 assert.equal((await change({type:'pauseActivity',id,reason:'intervalo',confirmedName:'Magno',pin:pins['design:magno']})).status,200);
 assert.equal((await change({type:'endBreak',ownerId:'magno',returnConfirmed:true,confirmedName:'Magno',pin:pins['design:magno']})).status,200);
 // Every resume requires the responsible designer's PIN, even after note consent.
 await unchanged(start,403);assert.equal((await change({...start,pin:pins['design:magno']})).status,200);assert.equal(current().projects[0].noteAcknowledgements.length,1);
 assert.equal((await change({type:'pauseActivity',id,reason:'atualização',confirmedName:'Magno',pin:pins['design:magno']})).status,200);
 assert.equal((await change({type:'endBreak',ownerId:'magno',returnConfirmed:true,confirmedName:'Magno',pin:pins['design:magno']})).status,200);
 const oldConsent=consent(),staleVersion=wc().version;
 assert.equal((await change({type:'projectNotes',id:projectId,section:'important',text:'Nova orientação: usar apenas tipografia.',pin:'246810',performedBy:'Rafael'})).status,200);
 await unchanged(start,400);
 await unchanged({...start,...oldConsent,pin:pins['design:magno']},400);
 const beforeConflict=wc();assert.equal((await workspace.POST(req('workspace',{version:staleVersion,command:{...start,...oldConsent,pin:pins['design:magno']}}))).status,409);assert.deepEqual(wc(),beforeConflict);
 assert.equal((await change({...start,...consent(),pin:pins['design:magno']})).status,200);assert.equal(current().projects[0].noteAcknowledgements.length,2);
 // Reassignment preserves Magno's evidence but Robson must read for himself.
 let reassigned=current();reassigned.activities[0].ownerId='robson';fillTestDay(reassigned,'robson');reassigned.activities[0].timer=null;
 sql.prepare('UPDATE workspaces SET data=?,version=version+1 WHERE id=?').run(JSON.stringify(reassigned),'main');
 assert.equal((await change({type:'startDay',ownerId:'robson',confirmedName:'Robson',pin:pins['design:robson']})).status,200);
 await unchanged({type:'timer',id,confirmedName:'Robson'},400);
 assert.equal((await change({type:'timer',id,confirmedName:'Robson',...consent(),pin:pins['design:robson']})).status,200);
 assert.equal(current().projects[0].noteAcknowledgements.at(-1).ownerId,'robson');
 // Whitespace needs no note consent; the personal PIN is still required.
 reassigned=current();reassigned.activities[0].timer=null;reassigned.workDays=[];reassigned.projects[0].importantNotes='  \n';
 sql.prepare('UPDATE workspaces SET data=?,version=version+1 WHERE id=?').run(JSON.stringify(reassigned),'main');
 assert.equal((await change({type:'startDay',ownerId:'robson',confirmedName:'Robson',pin:pins['design:robson']})).status,200);
 assert.equal((await change({type:'startActivity',id,confirmedName:'Robson',pin:pins['design:robson']})).status,200);
 // The production model's legacy path also refuses an unreviewed note.
 const {applyCommand}=await import('../lib/model.ts');const legacy=seedWorkspace();legacy.projects[0].importantNotes='Obrigatório';assert.throws(()=>applyCommand(legacy,{type:'timer',id:legacy.activities[0].id}),/anotações/);
 sql.prepare('UPDATE workspaces SET data=?,version=? WHERE id=?').run(restore.data,restore.version,'main');
 console.log('Important notes: authenticated consent, no side effects on failure, all start paths, stale-version rejection, per-designer identity, changed-note invalidation, exact text/server timestamp and whitespace verified.');
}
const sale={type:'saveSale',day:dateKey(),client:'Cliente de teste',phone:'21999999999',agency:'Clean',clientType:'new',packageName:'Vip',packageValue:1000,gross:900,method:'cash',installments:1,channel:'whatsapp',sellerId:'gustavo',assistantId:'mariana',hasSpecial:'no',hasSpecialDeadline:'no',deadlines:'7 dias',deliverables:'Prévia registrada',confirmedName:'Gustavo'};
const bc=()=>sql.prepare('SELECT * FROM business_records WHERE id=?').get('commercial');await commercial.GET();
const sell=c=>{const form=new FormData();form.set('payload',JSON.stringify({version:bc().version,command:{...c,documentsConfirmed:true}}));for(const kind of ['contract','receipt'])form.set(kind,new File(['test'],kind+'.pdf',{type:'application/pdf'}));return commercial.POST(new Request('https://local.test/api/commercial',{method:'POST',body:form}));};
let prev=bc();assert.equal((await sell(sale)).status,403);assert.deepEqual(bc(),prev);
assert.equal((await sell({...sale,pin:pins['commercial:mariana']})).status,403);assert.deepEqual(bc(),prev);
r=await sell({...sale,pin:pins['commercial:gustavo']});assert.equal(r.status,200);const saved=(await r.json()).data.sales[0];assert.equal(saved.sellerId,'gustavo');assert.equal(saved.assistantId,'mariana');assert.ok(!bc().data.includes(pins['commercial:gustavo']));
prev=bc();assert.equal((await sell({...sale,id:saved.id,sellerId:'mariana',confirmedName:'Mariana',pin:pins['commercial:mariana']})).status,403);assert.deepEqual(bc(),prev);
assert.equal((await sell({...sale,id:saved.id,pin:undefined})).status,403);
const closing={type:'closeDay',sellerId:'gustavo',day:dateKey(),count:1,attested:true,confirmedName:'Gustavo'};assert.equal((await sell(closing)).status,403);assert.equal((await sell({...closing,pin:pins['commercial:gustavo']})).status,403);
assert.equal((await sell({...sale,sellerId:'raquel',confirmedName:'Raquel',pin:'246810'})).status,200);
// Per-person atomic throttle: concurrent attempts cannot bypass five guesses;
// another collaborator and the universal leadership credential remain usable.
const blocked=await Promise.all(Array.from({length:7},()=>authorizePersonPin(person('design:gabriel'),'Gabriel','000000000000').then(()=>0,e=>e.status)));
assert.equal(blocked.filter(x=>x===403).length,5);assert.equal(blocked.filter(x=>x===429).length,2);
assert.equal(sql.prepare('SELECT attempts FROM employee_pins WHERE id=?').get('design:gabriel').attempts,5);
await assert.rejects(authorizePersonPin(person('design:gabriel'),'Gabriel',pins['design:gabriel']),e=>e.status===429);
await authorizePersonPin(person('design:murillo'),'Murillo',pins['design:murillo']);await authorizePersonPin(person('design:rafael'),'Rafael','246810');
r=await admin.POST(req('employee-pins',{action:'reset',key:'design:gabriel',revision:1},{cookie}));assert.equal(r.status,200);const replacement=(await r.json()).created[0];assert.notEqual(replacement.pin,pins['design:gabriel']);
await assert.rejects(authorizePersonPin(person('design:gabriel'),'Gabriel',pins['design:gabriel']),e=>e.status===403);await authorizePersonPin(person('design:gabriel'),'Gabriel',replacement.pin);
assert.equal((await admin.POST(req('employee-pins',{action:'reset',key:'design:gabriel',revision:1},{cookie}))).status,409);
assert.equal((await admin.POST(req('employee-pins',{action:'reset',key:'design:rafael',revision:1},{cookie}))).status,400);
// Credential rotation between authorization and persistence invalidates the write.
const proof=(await authorizePersonPin(person('commercial:stefanie'),'Stefanie',pins['commercial:stefanie'])).employee;
await createEmployeePins(people,{key:'commercial:stefanie',revision:1});const business=await readBusiness('commercial');assert.equal(await writeBusiness('commercial',business.data,business.version,null,proof),false);
for(const p of [...created,replacement]){assert.ok(!wc().data.includes(p.pin));assert.ok(!bc().data.includes(p.pin));}
const originalPeople=w.people;w.people=w.people.filter(p=>p.id!=='magno');assert.equal(pinPeople(w).some(p=>p.id==='magno'),false);w.people=originalPeople;
console.log('Personal PINs: 7 unique credentials, idempotent provisioning, leader exclusion, owner/admin guards, name/sector binding, per-sale and day-start enforcement, universal leader access, throttling, reset, race guard and no credential leakage verified.');
