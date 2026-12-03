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

assert.equal((await config({newPin:'23456789',confirmation:'23456789'})).status,200);
const reassign={type:'reassign',id,ownerId:'robson',performedBy:'Alice'};
assert.equal((await change(reassign)).status,403);
assert.equal((await change({...reassign,pin:'99999999'})).status,403);
assert.equal((await change({...reassign,pin:'23456789',performedBy:'Unknown'})).status,400);
assert.equal((await change({...reassign,pin:'23456789'})).status,200);
const after=JSON.parse(current().data);assert.equal(after.activities[0].ownerId,'robson');assert.match(after.events.at(-1).text,/Alice/);assert.ok(!current().data.includes('23456789'));
console.log('Passed: reassignment API requires PIN and recognized leader, persists correct owner and audit without credentials.');
