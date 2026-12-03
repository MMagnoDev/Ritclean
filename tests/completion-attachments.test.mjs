import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {registerHooks} from 'node:module';
import {existsSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const sql=new DatabaseSync(':memory:');
for(const name of ['0000_oval_nextwave.sql','0001_sparkling_tyrannus.sql','0002_curious_frog_thor.sql'])sql.exec(readFileSync(new URL('../drizzle/'+name,import.meta.url),'utf8'));
const db={prepare(query){let args=[];const s={bind(...v){args=v;return s;},async first(){return sql.prepare(query).get(...args)??null;},async all(){return {results:sql.prepare(query).all(...args)};},async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}};}};return s;},async batch(statements){sql.exec('BEGIN');try{const results=[];for(const s of statements)results.push(await s.run());sql.exec('COMMIT');return results;}catch(e){sql.exec('ROLLBACK');throw e;}}};
const objects=new Map();let headHook=null,putHook=null;
globalThis.__testEnv={DB:db,BUCKET:{async put(key,stream){const bytes=new Uint8Array(await new Response(stream).arrayBuffer());if(putHook)await putHook();objects.set(key,bytes);},async head(key){if(headHook){const hook=headHook;headHook=null;hook();}return objects.has(key)?{size:objects.get(key).length}:null;},async get(key){return objects.has(key)?{size:objects.get(key).length,body:objects.get(key)}:null;},async delete(keys){for(const key of Array.isArray(keys)?keys:[keys])objects.delete(key);}}};
registerHooks({resolve(specifier,context,next){if(specifier==='cloudflare:workers')return {url:'data:text/javascript,export const env=globalThis.__testEnv',shortCircuit:true};if(specifier.startsWith('.')){const url=new URL(specifier,context.parentURL);if(existsSync(fileURLToPath(url)+'.ts'))return {url:url.href+'.ts',shortCircuit:true};}return next(specifier,context);}});
const {seedWorkspace,applyCommand}=await import('../lib/model.ts');
const {dailyProduction}=await import('../lib/performance.ts');
const workspace=await import('../app/api/workspace/route.ts');
const attachments=await import('../app/api/attachments/route.ts');
const downloads=await import('../app/api/attachments/[id]/route.ts');
const security=await import('../app/api/deletion-security/route.ts');
let seed=seedWorkspace();seed.projects[0].stages=[0];
const a=seed.activities[0],id=a.id,pid=a.projectId;
sql.prepare('INSERT INTO workspaces(id,data,version) VALUES(?,?,?)').run('main',JSON.stringify(seed),1);
const current=()=>sql.prepare('SELECT data,version FROM workspaces').get();
const state=()=>JSON.parse(current().data);
const req=(path,body)=>new Request('https://ritclean.test'+path,{method:'POST',headers:{'content-type':'application/json',origin:'https://ritclean.test'},body:JSON.stringify(body)});
const change=command=>workspace.POST(req('/api/workspace',{version:current().version,command:command.type==='ready'?{...command,confirmedName:'Rafael',pin:'246810'}:command}));
await security.POST(req('/api/deletion-security',{newPin:'246810',confirmation:'246810'}));
const leadership=await import('../app/api/leadership/route.ts');const login=await leadership.POST(req('/api/leadership',{pin:'246810',name:'Rafael'}));const cookie=login.headers.get('set-cookie').split(';')[0];
const move={type:'moveCard',id,performedBy:'Alice',pin:'246810',result:'none',note:'Entregas concluídas'};
for(const c of [{type:'ready',id,attachmentIds:['forged'],hasAttachment:true},{...move,destination:'ready'},{...move,destination:'review'},{...move,destination:'finished'},{...move,destination:'stage:1',result:'approved'},{type:'submit',id},{type:'approve',id},{type:'nextStep',id,result:'approved'}]){
 const before=current();const res=await change({...c,...(['submit','approve','nextStep'].includes(c.type)?{pin:'246810',performedBy:'Alice'}:{})});
 assert.equal(res.status,400);assert.equal((await res.json()).code,'attachment_required');assert.deepEqual(current(),before);
}
async function upload({activityId=id,projectId=pid,kind='deliverable',content='arquivo de teste',name='material.txt'}={}){
 const form=new FormData();form.append('projectId',projectId);form.append('kind',kind);if(activityId)form.append('activityId',activityId);form.append('uploadId',crypto.randomUUID());form.append('file',new File([content],name,{type:'text/plain'}));
 return attachments.POST(new Request('https://ritclean.test/api/attachments',{method:'POST',headers:{origin:'https://ritclean.test',...(kind==='briefing'?{cookie}:{})},body:form}));
}
assert.equal((await upload({kind:'briefing',activityId:null})).status,201);
assert.equal((await change({type:'ready',id})).status,400,'briefing cannot replace the deliverable');
let expanded=applyCommand(state(),{type:'create',packageName:'Vip',hasPromises:'no',firstDelivery:'2026-12-30',agreedDeadlines:'Prazo combinado em contrato',deliverables:'Identidade visual conforme contrato',name:'Outro cliente',agency:'Clean',stage:0,ownerId:'rafael',estimate:60,scheduled:'2026-11-10',due:'2026-11-10'});
const other=expanded.activities.at(-1);sql.prepare('UPDATE workspaces SET data=?').run(JSON.stringify(expanded));
assert.equal((await upload({projectId:other.projectId,activityId:other.id})).status,201);
assert.equal((await change({type:'ready',id})).status,400,'other card cannot unlock completion');
assert.equal((await upload({content:''})).status,400);
assert.equal((await change({type:'ready',id})).status,400);
// R2 upload in progress has no committed metadata and cannot count.
let release,started;const starting=new Promise(resolve=>started=resolve);const held=new Promise(resolve=>release=resolve);
putHook=async()=>{started();await held;};const pending=upload();await starting;
assert.equal((await change({type:'ready',id})).status,400);
release();const uploaded=await pending;putHook=null;assert.equal(uploaded.status,201);const file=(await uploaded.json()).file;
const key=sql.prepare('SELECT object_key FROM attachments WHERE id=?').get(file.id).object_key;
const data=objects.get(key);objects.delete(key);
assert.equal((await change({type:'ready',id})).status,400,'stale metadata is insufficient');objects.set(key,data);
headHook=()=>sql.prepare('UPDATE workspaces SET version=version+1').run();
assert.equal((await change({type:'ready',id})).status,409,'concurrent card update must abort');assert.equal(state().activities[0].status,'todo');
const success=await change({type:'ready',id});assert.equal(success.status,200);
assert.equal(state().activities[0].status,'ready');assert.deepEqual(state().activities[0].deliveries[0].attachmentIds,[file.id]);
assert.ok(state().events.at(-1).text.includes('material.txt'));
assert.equal(state().activities[0].deliveries[0].productionMinutes,a.estimate);
assert.equal((await downloads.GET(new Request('https://ritclean.test/api/attachments/'+file.id),{params:Promise.resolve({id:file.id})})).status,200);
// A normal deliverable alone cannot unlock stage changes, even with a valid PIN.
const next={...move,destination:'stage:1',plan:'queue',ownerId:'magno',estimate:120,due:'2026-12-30'};
async function logoDenied(command,code='approved_logo_required'){
 const before=current();const res=await change(command);assert.equal(res.status,400);assert.equal((await res.json()).code,code);assert.deepEqual(current(),before);
}
await logoDenied(next);
await logoDenied({...next,approvedLogoId:file.id});
await logoDenied({...next,approvedLogoId:file.id,logoApprovedConfirmed:'true'});
await logoDenied({...next,approvedLogoId:'forged',logoApprovedConfirmed:true});
const foreign=sql.prepare('SELECT id FROM attachments WHERE project_id=?').get(other.projectId).id;
await logoDenied({...next,approvedLogoId:foreign,logoApprovedConfirmed:true});
const briefing=sql.prepare("SELECT id FROM attachments WHERE kind='briefing'").get().id;
await logoDenied({...next,approvedLogoId:briefing,logoApprovedConfirmed:true});
objects.delete(key);await logoDenied({...next,approvedLogoId:file.id,logoApprovedConfirmed:true});objects.set(key,data);
objects.set(key,new Uint8Array(1));await logoDenied({...next,approvedLogoId:file.id,logoApprovedConfirmed:true});objects.set(key,data);
// A valid upload and a positive confirmation are both required. Client approval
// is recorded separately from the movement result; no implicit stage approval.
const logo={approvedLogoId:file.id,logoApprovedConfirmed:true};
// Same-stage delivery to the client remains possible before client approval.
assert.equal((await change({...move,destination:'review'})).status,200);
assert.equal((await change({...move,destination:'finished',result:'approved',...logo})).status,200);
assert.ok(state().projects[0].finished);
// Reusing an approved logo still requires a new explicit confirmation.
await logoDenied(next);
assert.equal(state().projects[0].approvedLogo.id,file.id);
assert.equal(state().projects[0].approvedLogo.confirmedBy,'Alice');
assert.equal((await change({...next,...logo})).status,200);
const stage=state().activities.at(-1);assert.equal(stage.stage,1);
assert.equal((await change({...move,id:stage.id,destination:'finished'})).status,400,'previous stage file cannot unlock current stage');
assert.equal(state().projects[0].finished,undefined);
assert.ok(state().events.some(e=>e.text.includes('Logo aprovado pelo cliente confirmado por Alice')));
// Legacy approval endpoints cannot bypass the approved-logo requirement.
await logoDenied({type:'approve',id,pin:'246810',performedBy:'Alice'});
await logoDenied({type:'nextStep',id,result:'approved',pin:'246810',performedBy:'Alice'});
assert.equal((await change({...move,id:stage.id,destination:'ready'})).status,400);
console.log('Passed: real upload/completion APIs, source stage scope, briefing/foreign/fake/missing files, empty and pending uploads, R2 availability, concurrent updates, unchanged status/production on failure, audit/download continuity, support bypass protection and successful completion.');

const perms=await import('../app/api/permissions/route.ts');
const removalReq=(body,cookie='')=>new Request('https://ritclean.test/api/attachments/'+file.id,{method:'DELETE',headers:{origin:'https://ritclean.test','content-type':'application/json',cookie},body:JSON.stringify(body)});
assert.equal((await downloads.DELETE(removalReq({}),{params:Promise.resolve({id:file.id})})).status,403);
let g=await perms.POST(req('/api/permissions',{scope:'move',name:'Alice',pin:'246810'}));
assert.equal((await downloads.DELETE(removalReq({},g.headers.get('set-cookie').split(';')[0]),{params:Promise.resolve({id:file.id})})).status,403);
g=await perms.POST(req('/api/permissions',{scope:'files',name:'Raquel',pin:'246810'}));
assert.equal((await downloads.DELETE(removalReq({},g.headers.get('set-cookie').split(';')[0]),{params:Promise.resolve({id:file.id})})).status,200);
assert.equal(sql.prepare('SELECT * FROM attachments WHERE id=?').get(file.id),undefined);
assert.equal(sql.prepare('SELECT removed_by FROM removed_attachments WHERE id=?').get(file.id).removed_by,'Raquel');
assert.ok(objects.has(key));assert.ok(state().events.at(-1).text.includes('Raquel'));
assert.equal((await downloads.GET(new Request('https://ritclean.test/api/attachments/'+file.id),{params:Promise.resolve({id:file.id})})).status,404);
await logoDenied({...next,id:stage.id,destination:'stage:2',...logo});
sql.close();
