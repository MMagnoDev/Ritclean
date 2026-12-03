import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {registerHooks} from 'node:module';
import {readFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const sql=new DatabaseSync(':memory:');for(const name of ['0000_oval_nextwave.sql','0001_sparkling_tyrannus.sql','0002_curious_frog_thor.sql'])sql.exec(readFileSync(new URL('../drizzle/'+name,import.meta.url),'utf8'));
const db={prepare(query){let args=[];const s={bind(...v){args=v;return s;},async first(){return sql.prepare(query).get(...args)??null;},async all(){return {results:sql.prepare(query).all(...args)};},async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}};}};return s;},async batch(statements){return Promise.all(statements.map(s=>s.run()));}};
globalThis.__testEnv={DB:db,BUCKET:{async head(){return null;},async delete(){}}};
registerHooks({resolve(s,c,next){if(s==='cloudflare:workers')return {url:'data:text/javascript,export const env=globalThis.__testEnv',shortCircuit:true};if(s.startsWith('.')){const u=new URL(s,c.parentURL);if(existsSync(fileURLToPath(u)+'.ts'))return {url:u.href+'.ts',shortCircuit:true};}return next(s,c);}});

const {seedWorkspace,productionDelivery}=await import('../lib/model.ts');
const api=await import('../app/api/metrics-reset/route.ts');
let w=seedWorkspace();const at='2026-11-10T12:00:00.000Z';
w.activities=[44,43.65,15].map((n,i)=>{let a={...structuredClone(w.activities[0]),id:'a'+i,scheduled:'2026-11-10',logs:[{id:'l'+i,at,minutes:n,kind:'initial',ownerId:'rafael',note:'Cronômetro'}],status:'ready',decisions:[{type:'approved',at,feedback:''}]};a.deliveries=[productionDelivery(a,at)];return a;});
const other={...structuredClone(w.activities[0]),id:'other',ownerId:'robson',logs:[{id:'test',at,minutes:500,ownerId:'robson',kind:'initial',note:'teste'}],timer:{at,kind:'initial'}};other.deliveries=[productionDelivery(other,at)];w.activities.push(other);w.workDays=[{id:'test',ownerId:'robson',day:'2026-11-10',startedAt:at,segments:[]}];

sql.prepare('INSERT INTO workspaces(id,data,version) VALUES(?,?,?)').run('main',JSON.stringify(w),1);
const request=(action,headers={})=>new Request('https://test.local/api/metrics-reset',{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify({action})});
assert.equal((await api.POST(request('reset-tests-2026-11-12',{'oai-authenticated-user-id':'other','oai-authenticated-user-email':'other@example.com'}))).status,403);
assert.equal((await api.POST(request('wrong'))).status,400);
const original=sql.prepare('SELECT * FROM workspaces').get();
let r=await api.POST(request('reset-tests-2026-11-12'));assert.equal(r.status,200);let report=await r.json();assert.equal(report.retainedSeconds,6159);assert.equal(report.spotlight.status,'awaiting');
const archive=sql.prepare('SELECT * FROM workspace_archives WHERE id=?').get('metrics-reset-2026-11-12:1');assert.equal(archive.data,original.data);
const after=sql.prepare('SELECT * FROM workspaces').get();assert.equal(after.version,2);assert.equal((await api.POST(request('reset-tests-2026-11-12'))).status,200);assert.deepEqual(sql.prepare('SELECT * FROM workspaces').get(),after);
console.log('Reset API: owner boundary, exact preservation, archived original, version guard and idempotent repeat verified.');
