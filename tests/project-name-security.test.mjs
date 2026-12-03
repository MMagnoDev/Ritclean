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
const state=seedWorkspace(),id=state.projects[0].id;
state.projects[0].briefing='Briefing anterior';state.projects[0].importantNotes='Nota original';state.projects[0].specialConditions='Promessa';
state.projects[0].noteAcknowledgements=[{ownerId:'rafael',name:'Rafael',at:'2026-11-01',text:'Nota original'}];
state.activities[0].logs=[{id:'l',at:'2026-11-01',minutes:10,kind:'initial',note:'Antes'}];
state.workDays=[{id:'day',ownerId:'rafael',day:'2026-11-16',startedAt:'2026-11-16T12:00:00Z',segments:[{id:'s',kind:'activity',activityId:state.activities[0].id,projectName:'texte',startedAt:'2026-11-16T12:00:00Z'}]}];
state.settings.metricsStartAt='2026-11-01';
state.projects.push({...structuredClone(state.projects[0]),id:'other',name:'Outro Cliente - 1234'});

sqlite.prepare('INSERT INTO workspaces(id,data,version) VALUES(?,?,?)').run('main',JSON.stringify(state),1);
function request(path,body,origin='https://ritclean.test'){return new Request('https://ritclean.test'+path,{method:'POST',headers:{'content-type':'application/json',origin,'oai-authenticated-user-id':'trusted-user',cookie:leaderCookie},body:JSON.stringify(body)});}
const config=(body)=>security.POST(request('/api/deletion-security',body));
const current=()=>sqlite.prepare('SELECT data,version FROM workspaces').get();
const change=(command,version=current().version)=>workspace.POST(request('/api/workspace',{version,command}));
const deletion=(pin='23456789')=>({type:'deleteCard',id,performedBy:'Rafael',pin});


const pin='23456789'; // Isolated test credential, never production.
assert.equal((await config({newPin:pin,confirmation:pin})).status,200);
await signIn(pin);
const cmd={type:'renameProject',id,previousName:'texte',name:'Nome corrigido',performedBy:'Alice'};
const before=JSON.parse(current().data);
async function denied(c,status=400,v=current().version){const original=current();assert.equal((await change(c,v)).status,status);assert.deepEqual(current(),original);}
// Even an active leadership session and clients scope must not replace the PIN.
await denied(cmd,403);await denied({...cmd,pin:'99999999'},403);
const scoped=await import('../lib/scoped-permissions.ts');
const grant=await scoped.grant(request('/api/permissions',{}),'clients',pin,'Alice');leaderCookie+='; '+grant.cookie.split(';')[0];
await denied(cmd,403);
await denied({...cmd,pin,performedBy:'Magno'});
await denied({...cmd,pin,name:''});await denied({...cmd,pin,name:'x'.repeat(91)});
await denied({...cmd,pin,name:'Bad\nName'});
await denied({...cmd,pin,name:'Outro Cliente - 5678'});
await denied({...cmd,pin,previousName:'desatualizado'});
await denied({...cmd,pin},409,0);
assert.equal((await change({...cmd,pin})).status,200);
let after=JSON.parse(current().data),p=after.projects[0];
assert.equal(p.name,'Nome corrigido');assert.equal(p.id,id);
assert.equal(p.nameChanges.length,1);assert.equal(p.nameChanges[0].from,'texte');assert.equal(p.nameChanges[0].by,'Alice');
const preserved=structuredClone(after);preserved.projects[0].name='texte';delete preserved.projects[0].nameChanges;
assert.deepEqual(preserved,before);assert.ok(!current().data.includes(pin));
// A second change requires a new PIN, too. No credential is retained by the server.
await denied({...cmd,previousName:p.name,name:'Segunda correção'},403);
assert.equal((await change({...cmd,pin,previousName:p.name,name:'Segunda correção',performedBy:'Raquel'})).status,200);
after=JSON.parse(current().data);assert.equal(after.projects[0].nameChanges.length,2);assert.equal(after.activities[0].projectId,id);
console.log('Passed: PIN required for every rename despite sessions; known leaders only; duplicate/stale/invalid names rejected; all prior data preserved, audit appended, no PIN persisted.');
