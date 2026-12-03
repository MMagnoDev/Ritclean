import {fillTestDay} from './day-plan-fixture.mjs';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {registerHooks} from 'node:module';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const sql=new DatabaseSync(':memory:');for(const n of readdirSync(new URL('../drizzle/',import.meta.url)).filter(n=>n.endsWith('.sql')).sort())sql.exec(readFileSync(new URL('../drizzle/'+n,import.meta.url),'utf8'));
let race=null;
const DB={prepare(q){let args=[];const s={bind(...v){args=v;return s;},async first(){return sql.prepare(q).get(...args)??null;},async all(){return {results:sql.prepare(q).all(...args)};},async run(){return {meta:{changes:Number(sql.prepare(q).run(...args).changes)}};}};return s;},async batch(stmts){if(race){const f=race;race=null;f();}sql.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
const objects=new Map();let putHook=null;
globalThis.__testEnv={DB,BUCKET:{async put(k,s){objects.set(k,new Uint8Array(await new Response(s).arrayBuffer()));if(putHook){const f=putHook;putHook=null;f();}},async head(k){return objects.has(k)?{size:objects.get(k).length}:null;},async get(k){return objects.has(k)?{body:objects.get(k),size:objects.get(k).length}:null;},async delete(keys){for(const k of Array.isArray(keys)?keys:[keys])objects.delete(k);}}};
registerHooks({resolve(s,c,next){if(s==='cloudflare:workers')return {url:'data:text/javascript,export const env=globalThis.__testEnv',shortCircuit:true};if(s.startsWith('.')){const u=new URL(s,c.parentURL);if(existsSync(fileURLToPath(u)+'.ts'))return {url:u.href+'.ts',shortCircuit:true};}return next(s,c);}});
const {seedWorkspace,dateKey,shiftDate}=await import('../lib/model.ts');
const {emptyCommercial,upgradeCommercial,saleAmounts,saleDraft,saleRequiresDocuments,saleDocumentsComplete}=await import('../lib/commercial.ts');
const {periodResults}=await import('../lib/commercial-goals.ts');
const {configureDeletionPin}=await import('../lib/deletion-security.ts');
const {pinPeople,createEmployeePins}=await import('../lib/employee-pins.ts');
const {unlockLeader}=await import('../lib/leadership.ts');
const api=await import('../app/api/commercial/route.ts'),workspaceApi=await import('../app/api/workspace/route.ts'),resetApi=await import('../app/api/metrics-reset/route.ts');
const download=await import('../app/api/commercial/documents/[id]/[kind]/route.ts');
const w=seedWorkspace();sql.prepare('INSERT INTO workspaces VALUES(?,?,?)').run('main',JSON.stringify(w),1);
const req=(body,cookie='')=>new Request('https://test.local/api/commercial',{method:'POST',headers:{'content-type':'application/json',origin:'https://test.local',cookie},body:JSON.stringify(body)});
await configureDeletionPin('246810',null);const pins=Object.fromEntries((await createEmployeePins(pinPeople(w))).map(p=>[p.key,p.pin]));const cookie=(await unlockLeader(req({}),'246810','Raquel')).cookie.split(';')[0];
const bc=()=>sql.prepare("SELECT * FROM business_records WHERE id='commercial'").get(),wc=()=>sql.prepare("SELECT * FROM workspaces WHERE id='main'").get();
await api.GET();
for(let n=1;n<=24;n++){const a=saleAmounts(100000,'credit',n);assert.equal(a.feeCents,(5+n)*1000);assert.equal(a.feeSnapshot.fixedCents,0);}assert.equal(saleAmounts(100000,'cash',1).feeCents,0);
const legacy={...emptyCommercial(),feePolicyVersion:undefined,fees:[{installments:3,percent:8,fixedCents:500}],sales:[{id:'legacy',day:'2026-11-16',createdAt:'2026-11-16T12:00:00.000Z',grossCents:133000,method:'credit',installments:3,feeCents:null,netCents:null,feeSnapshot:null}]};const migrated=upgradeCommercial(legacy);assert.equal(migrated.sales[0].feeCents,10640);assert.equal(migrated.sales[0].netCents,122360);assert.equal(migrated.feeReset.previousFees[0].fixedCents,500);assert.strictEqual(upgradeCommercial(migrated),migrated);assert.equal(legacy.sales[0].feeCents,null);
const sale={type:'saveSale',day:dateKey(),client:'Cliente teste isolado',phone:'21999999999',agency:'Minimum',clientType:'new',packageName:'Vip',packageValue:1330,gross:1330,method:'credit',installments:3,channel:'whatsapp',sellerId:'gustavo',assistantId:'',hasSpecial:'yes',special:'Entrega extra acordada',hasSpecialDeadline:'no',deadlines:'',deliverables:'',confirmedName:'Gustavo',pin:pins['commercial:gustavo'],documentsConfirmed:true};
const post=(command,parts=[],auth=cookie)=>{const form=new FormData();form.set('payload',JSON.stringify({version:bc().version,command}));for(const [kind,type='application/pdf',bytes='fixture'] of parts)form.set(kind,new File([bytes],kind+'.pdf',{type}));return api.POST(new Request('https://test.local/api/commercial',{method:'POST',headers:{cookie:auth,origin:'https://test.local'},body:form}));};
const files=[['contract'],['receipt']];
let before=bc();assert.equal((await post({...sale,documents:{contract:{key:'forged'},receipt:{key:'forged'}}})).status,400);assert.deepEqual(bc(),before);assert.equal(objects.size,0);
assert.equal((await post(sale,[['contract']],'')).status,400);assert.equal(objects.size,0);
assert.equal((await post(sale,[['contract','text/html'],['receipt']],'')).status,400);assert.equal(objects.size,0);
assert.equal((await post({...sale,documentsConfirmed:false},files,'')).status,400);
assert.equal((await post({...sale,pin:undefined},files,'')).status,403);
putHook=()=>sql.prepare("UPDATE business_records SET version=version+1 WHERE id='commercial'").run();assert.equal((await post(sale,files,'')).status,409);assert.equal(objects.size,0);assert.equal(JSON.parse(bc().data).sales.length,0);
let r=await post(sale,files,'');assert.equal(r.status,200,await r.clone().text());let data=(await r.json()).data,s=data.sales[0];assert.equal(objects.size,2);assert.equal(s.feeCents,10640);assert.equal(s.documents.contract.size,7);assert.ok(s.documentsConfirmedAt);assert.equal(s.deliverables,'');assert.equal(s.projectId,undefined);
for(const period of ['day','week','month']){const result=periodResults(data,dateKey(),period);assert.equal(result.sales.length,1);assert.equal(result.ranking.find(p=>p.id==='gustavo').gross,133000);assert.equal(result.ranking.find(p=>p.id==='gustavo').net,122360);assert.equal(result.registeredNet,122360);assert.equal(result.net,122360+result.adjustmentCents);assert.equal(result.pending,0);}
r=await download.GET(new Request('https://test.local'),{params:Promise.resolve({id:s.id,kind:'contract'})});assert.equal(r.status,200);assert.equal(await r.text(),'fixture');
let scheduled=dateKey();while([0,6].includes(new Date(scheduled+'T12:00:00Z').getUTCDay()))scheduled=shiftDate(scheduled,1);
const handoff={type:'handoffSale',id:s.id,ownerId:'magno',serviceId:'preview_full',scheduled,due:shiftDate(scheduled,10),firstDelivery:shiftDate(scheduled,10),agreedDeadlines:'Primeira entrega em dez dias',deliverables:'Logo e paleta conforme contrato',attested:true};
assert.equal((await post(handoff,[],'')).status,403);assert.equal((await post({...handoff,deliverables:''})).status,400);assert.equal((await post({...handoff,attested:false})).status,400);
const key=s.documents.receipt.key,bytes=objects.get(key);objects.delete(key);assert.equal((await post(handoff)).status,400);objects.set(key,bytes);
before=bc();const priorW=wc();race=()=>sql.prepare("UPDATE workspaces SET version=version+1 WHERE id='main'").run();assert.equal((await post(handoff)).status,409);assert.deepEqual(bc(),before);assert.equal(wc().data,priorW.data);assert.equal(sql.prepare('SELECT COUNT(*) n FROM attachments').get().n,0);
r=await post(handoff);assert.equal(r.status,200,await r.clone().text());data=(await r.json()).data;s=data.sales[0];const project=JSON.parse(wc().data).projects.find(p=>p.id===s.projectId);assert.equal(project.name,s.client);assert.equal(project.specialConditions,'Entrega extra acordada');assert.equal(project.deliverables,handoff.deliverables);assert.equal(project.agency,'Minimum');assert.equal(sql.prepare('SELECT COUNT(*) n FROM attachments WHERE project_id=?').get(s.projectId).n,2);
before=wc();assert.equal((await post(handoff)).status,400);assert.deepEqual(wc(),before);assert.equal((await post({...sale,id:s.id},files)).status,400);
// Leadership sessions and other designers cannot start the assigned activity.
const activity=JSON.parse(wc().data).activities.find(a=>a.projectId===s.projectId),change=command=>workspaceApi.POST(req({version:wc().version,command:{notesRead:true,notesReadText:project.importantNotes,notesReadUpdatedAt:project.importantNotesUpdatedAt,...command}},cookie));
assert.equal((await change({type:'startActivity',id:activity.id,confirmedName:'Magno'})).status,403);
assert.equal((await change({type:'startActivity',id:activity.id,confirmedName:'Magno',pin:'246810'})).status,403);
// Exact recoverable reset through the actual route and D1 archive.
const original=wc();r=await resetApi.POST(req({action:'reset-execution-2026-11-24'}));assert.equal(r.status,200);assert.equal(sql.prepare('SELECT data FROM workspace_archives WHERE id=?').get('execution-reset-2026-11-24:'+original.version).data,original.data);
const after=wc();await resetApi.POST(req({action:'reset-execution-2026-11-24'}));assert.deepEqual(wc(),after);assert.equal((await (await resetApi.GET(new Request('https://test.local'))).json()).nonRafaelLogs,0);
const underfilled=await change({type:'startDay',ownerId:'magno',confirmedName:'Magno',pin:pins['design:magno']});
assert.equal(underfilled.status,400);assert.match((await underfilled.json()).error,scheduled>='2026-11-30'?/5h/:/8h/);
const preparedDay=JSON.parse(wc().data);fillTestDay(preparedDay,'magno',scheduled);delete preparedDay.dayReleases;
sql.prepare('UPDATE workspaces SET data=?,version=version+1 WHERE id=?').run(JSON.stringify(preparedDay),'main');
const approveDay={type:'confirmDayPlan',ownerId:'magno',day:scheduled};
assert.equal((await workspaceApi.POST(req({version:wc().version,command:approveDay},''))).status,403);
assert.equal((await change({type:'startDay',ownerId:'magno',confirmedName:'Magno',pin:pins['design:magno']})).status,400);
assert.equal((await change(approveDay)).status,200);
if(scheduled>='2026-12-01'){
 const approval={...approveDay,type:'approveDayStart',performedBy:'Nome forjado'};
 assert.equal((await workspaceApi.POST(req({version:wc().version,command:approval},''))).status,403);
 assert.equal((await change({type:'startDay',ownerId:'magno',confirmedName:'Magno',pin:pins['design:magno']})).status,400);
 assert.equal((await change(approval)).status,200);
 const receipt=JSON.parse(wc().data).dayReleases['magno|'+scheduled];
 assert.notEqual(receipt.leaderApproval.by,approval.performedBy);
}
assert.equal((await change({type:'startDay',ownerId:'magno',confirmedName:'Magno',pin:pins['design:magno']})).status,200);
assert.equal((await change({type:'ready',id:activity.id,confirmedName:'Magno',pin:pins['design:magno']})).status,400);
assert.equal((await change({type:'startActivity',id:activity.id,confirmedName:'Magno',pin:pins['design:magno']})).status,200);
const incomplete=wc();assert.equal((await change({type:'endDay',ownerId:'magno',confirmedName:'Magno',pin:pins['design:magno']})).status,400);assert.deepEqual(wc(),incomplete);
// Existing sales are exempted only by the persisted, one-time reconciliation.
const priorDay=shiftDate(dateKey(),-1),legacyAt=priorDay+'T12:00:00.000Z';
const previousSale=saleDraft({...sale,day:priorDay,method:'cash',client:'Venda anterior sem documentos'},[],undefined,legacyAt);
const todaySale=saleDraft({...sale,method:'cash',client:'Venda já cadastrada hoje'},[]);
const optionalSale=saleDraft({...sale,method:'cash',client:'Cadastro legado para complemento'},[]);
const priorKey='commercial/documents/existing-contract',priorBytes=new TextEncoder().encode('existing contract');objects.set(priorKey,priorBytes);
todaySale.documents={contract:{key:priorKey,name:'contrato-anterior.pdf',size:priorBytes.length,mime:'application/pdf',at:todaySale.createdAt}};
const priorCommercial={...emptyCommercial(),sales:[previousSale,todaySale,optionalSale]};
const versionBeforeReconciliation=bc().version;
sql.prepare("UPDATE business_records SET data=? WHERE id='commercial'").run(JSON.stringify(priorCommercial));
r=await api.GET();assert.equal(r.status,200);data=(await r.json()).data;
assert.equal(bc().version,versionBeforeReconciliation+1);
assert.deepEqual(new Set(data.commercialReconciliation.exemptedSaleIds),new Set(priorCommercial.sales.map(s=>s.id)));
for(const record of data.sales){assert.equal(saleRequiresDocuments(record),false);assert.equal(saleDocumentsComplete(record),true);assert.ok(record.documentsExemption.at);}
const persisted=bc();await api.GET();assert.deepEqual(bc(),persisted,'Repeated reads must not reapply reconciliation.');
// Editing an exempt old record neither requires missing files nor claims they were confirmed.
r=await post({...sale,id:previousSale.id,day:priorDay,method:'cash',client:previousSale.client,documentsConfirmed:false});
assert.equal(r.status,200,await r.clone().text());data=(await r.json()).data;
const editedLegacy=data.sales.find(s=>s.id===previousSale.id);assert.equal(saleRequiresDocuments(editedLegacy),false);assert.equal(editedLegacy.documentsConfirmedAt,undefined);
assert.equal(editedLegacy.documents?.contract,undefined);assert.equal(editedLegacy.documents?.receipt,undefined);
const objectCountBeforeOptional=objects.size,optionalCommand={type:'attachSaleDocuments',id:optionalSale.id,documentsConfirmed:false};
before=bc();assert.equal((await post(optionalCommand,[['contract']])).status,400);assert.deepEqual(bc(),before);assert.equal(objects.size,objectCountBeforeOptional);
assert.equal((await post({...optionalCommand,documentsConfirmed:true},[['contract','text/html']])).status,400);assert.deepEqual(bc(),before);assert.equal(objects.size,objectCountBeforeOptional);
r=await post({...optionalCommand,documentsConfirmed:true},[['contract']]);assert.equal(r.status,200,await r.clone().text());data=(await r.json()).data;
const supplemented=data.sales.find(s=>s.id===optionalSale.id);assert.ok(supplemented.documents.contract);assert.equal(supplemented.documents.receipt,undefined);assert.ok(supplemented.documentsConfirmedAt);assert.equal(saleRequiresDocuments(supplemented),false);
// New and backdated registrations cannot request the old-record exemption.
const forgedExemption={policy:'existing-sales-2026-11-25',at:legacyAt,reason:'forged'};
for(const day of [dateKey(),priorDay]){
 before=bc();const objectCount=objects.size;
 r=await post({...sale,day,method:'cash',documentsExemption:forgedExemption,createdAt:legacyAt,documentsConfirmed:false});assert.equal(r.status,400);assert.deepEqual(bc(),before);assert.equal(objects.size,objectCount);
 r=await post({...sale,day,method:'cash',documentsExemption:forgedExemption,createdAt:legacyAt},[['contract']]);assert.equal(r.status,400);assert.deepEqual(bc(),before);assert.equal(objects.size,objectCount);
}
r=await post({...sale,day:priorDay,method:'cash',documentsExemption:forgedExemption,createdAt:legacyAt},files);assert.equal(r.status,200,await r.clone().text());data=(await r.json()).data;
const newSale=data.sales.at(-1);assert.equal(newSale.documentsExemption,undefined);assert.equal(saleRequiresDocuments(newSale),true);
await api.GET();const reloaded=JSON.parse(bc().data).sales.find(s=>s.id===newSale.id);assert.equal(reloaded.documentsExemption,undefined,'Later reads must not exempt a newly inserted sale.');
// Handoff keeps optimistic transactions and only copies real attachments.
const noDocsHandoff={...handoff,id:previousSale.id};before=bc();const beforeLegacyWorkspace=wc(),attachmentsBeforeLegacy=sql.prepare('SELECT COUNT(*) n FROM attachments').get().n;
race=()=>sql.prepare("UPDATE workspaces SET version=version+1 WHERE id='main'").run();
assert.equal((await post(noDocsHandoff)).status,409);assert.deepEqual(bc(),before);assert.equal(wc().data,beforeLegacyWorkspace.data);assert.equal(sql.prepare('SELECT COUNT(*) n FROM attachments').get().n,attachmentsBeforeLegacy);
r=await post(noDocsHandoff);assert.equal(r.status,200,await r.clone().text());data=(await r.json()).data;
const handedLegacy=data.sales.find(s=>s.id===previousSale.id);assert.ok(handedLegacy.projectId);assert.equal(sql.prepare('SELECT COUNT(*) n FROM attachments WHERE project_id=?').get(handedLegacy.projectId).n,0);
const partialHandoff={...handoff,id:todaySale.id};objects.delete(priorKey);before=bc();assert.equal((await post(partialHandoff)).status,400);assert.deepEqual(bc(),before);objects.set(priorKey,priorBytes);
r=await post(partialHandoff);assert.equal(r.status,200,await r.clone().text());data=(await r.json()).data;
const handedToday=data.sales.find(s=>s.id===todaySale.id);assert.ok(handedToday.projectId);assert.equal(sql.prepare('SELECT COUNT(*) n FROM attachments WHERE project_id=?').get(handedToday.projectId).n,1);assert.equal(sql.prepare('SELECT object_key FROM attachments WHERE project_id=?').get(handedToday.projectId).object_key,priorKey);
// Every commercial role records and edits installments using only its own name
// and PIN. No leadership session cookie is supplied for any request below.
const commercialPeople=[
 {id:'gustavo',name:'Gustavo',pin:pins['commercial:gustavo']},
 {id:'mariana',name:'Mariana',pin:pins['commercial:mariana']},
 {id:'stefanie',name:'Stefanie',pin:pins['commercial:stefanie']},
 {id:'raquel',name:'Raquel',pin:'246810'}
];
for(const person of commercialPeople){
 const credit={...sale,client:'Crédito isolado de '+person.name,sellerId:person.id,confirmedName:person.name,pin:person.pin,packageValue:1000,gross:1000,installments:1,
  // Client-supplied totals must never override the automatic fee policy.
  feeCents:0,netCents:100000,feeSnapshot:{installments:1,percent:0,fixedCents:0}};
 const wrongPin=(person.pin[0]==='0'?'1':'0')+person.pin.slice(1),unchanged=bc(),objectCount=objects.size;
 for(const invalid of [{pin:undefined},{pin:wrongPin},{confirmedName:'Nome incorreto'}]){
  r=await post({...credit,...invalid},files,'');assert.equal(r.status,403,person.name+': invalid identity must fail');
  assert.deepEqual(bc(),unchanged);assert.equal(objects.size,objectCount);
 }
 for(const installments of [0,25,1.5,'invalid']){
  r=await post({...credit,installments},files,'');assert.equal(r.status,400,person.name+': invalid installments must fail');
  assert.deepEqual(bc(),unchanged);assert.equal(objects.size,objectCount);
 }
 r=await post(credit,files,'');assert.equal(r.status,200,await r.clone().text());data=(await r.json()).data;
 const created=data.sales.at(-1);
 assert.equal(created.sellerId,person.id);assert.equal(created.installments,1);
 assert.equal(created.feeCents,6000);assert.equal(created.netCents,94000);
 assert.deepEqual(created.feeSnapshot,{installments:1,percent:6,fixedCents:0});
 assert.equal(saleRequiresDocuments(created),true);assert.ok(created.documents.contract&&created.documents.receipt);
 assert.equal(objects.size,objectCount+2);

 const other=commercialPeople.find(candidate=>candidate.id!==person.id),beforeEdit=bc();
 r=await post({...credit,id:created.id,sellerId:other.id,confirmedName:other.name,pin:other.pin,installments:24},[],'');
 assert.equal(r.status,403,'Another seller cannot take ownership when editing installments');assert.deepEqual(bc(),beforeEdit);
 r=await post({...credit,id:created.id,installments:24},[],'');assert.equal(r.status,200,await r.clone().text());data=(await r.json()).data;
 const edited=data.sales.find(record=>record.id===created.id);
 assert.equal(edited.sellerId,person.id);assert.equal(edited.installments,24);
 assert.equal(edited.feeCents,29000);assert.equal(edited.netCents,71000);
 assert.deepEqual(edited.feeSnapshot,{installments:24,percent:29,fixedCents:0});
 assert.deepEqual(edited.documents,created.documents);assert.equal(objects.size,objectCount+2);
}
console.log('Commercial API: all four sellers create/edit credit without a leader session, own PIN and seller ownership retained, automatic fees immune to client totals, invalid installments rejected, mandatory uploads, legacy exemptions, version guards, atomic handoffs and recoverable reset verified.');

const split={...sale,packageName:'Outros',method:'mixed',gross:'1000',pix:'400',installments:3,hasDeposit:'yes',deposit:'250'};
r=await post(split,[...files,['creditReceipt']],'');assert.equal(r.status,200,await r.clone().text());
const splitSale=(await r.json()).data.sales.at(-1);
assert.equal(splitSale.pixCents,40000);assert.equal(splitSale.feeCents,4800);assert.equal(splitSale.netCents,95200);
assert.equal(splitSale.depositCents,25000);assert.equal(splitSale.documents.creditReceipt.size,7);
assert.equal((await download.GET(new Request('https://test.local'),{params:Promise.resolve({id:splitSale.id,kind:'creditReceipt'})})).status,200);
assert.equal((await post({...split,pix:'1000'},files,'')).status,400);
assert.equal((await post({...split,deposit:'1100'},files,'')).status,400);
assert.equal((await post({...split,method:'cash'},[...files,['creditReceipt']],'')).status,400);
r=await post({...split,documentsConfirmed:true,type:'attachSaleDocuments',id:splitSale.id,balancePaid:true},[],'');
assert.equal(r.status,200);assert.ok((await r.json()).data.sales.at(-1).balancePaidAt);
