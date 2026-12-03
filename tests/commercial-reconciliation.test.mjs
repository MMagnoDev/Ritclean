import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

registerHooks({resolve(s,c,next){if(s.startsWith('.')){const u=new URL(s,c.parentURL);if(existsSync(fileURLToPath(u)+'.ts'))return {url:u.href+'.ts',shortCircuit:true};}return next(s,c);}});
const {emptyCommercial,saleDraft,saleNetCents,upgradeCommercial,commercialCommand,commercialTotals,saleRequiresDocuments,saleDocumentsComplete}=await import('../lib/commercial.ts');
const {periodResults}=await import('../lib/commercial-goals.ts');

const at='2026-11-25T17:30:00.000Z';
const command={type:'saveSale',day:'2026-11-25',client:'Cliente de teste',phone:'21999999999',agency:'Clean',clientType:'new',packageName:'Vip',packageValue:2000,gross:2000,method:'cash',installments:1,channel:'whatsapp',sellerId:'raquel',assistantId:'',hasSpecial:'no',hasSpecialDeadline:'no',deadlines:'',deliverables:''};
const makeSale=(id,changes={})=>({...saleDraft({...command,...changes},[],undefined,at),id});
const initial=emptyCommercial();
initial.sales=[
 makeSale('previous-day',{day:'2026-11-24',gross:1234.56,method:'credit',installments:2,sellerId:'gustavo',channel:'meeting'}),
 makeSale('already-today'),
 makeSale('prior-month',{day:'2026-10-30',gross:100,sellerId:'mariana'})
];
initial.monthlyAdjustments={'2026-10':{amountCents:500,registeredGrossCents:10000,targetGrossCents:10500,at:'2026-10-31T18:00:00.000Z',reason:'Ajuste anterior'}};
const before=structuredClone(initial),migrated=upgradeCommercial(initial,at);

// Existing registrations, including today's, are released without inventing files.
assert.deepEqual(initial,before);
assert.deepEqual(migrated.commercialReconciliation.exemptedSaleIds,initial.sales.map(s=>s.id));
assert.equal(migrated.commercialReconciliation.at,at);
for(const s of migrated.sales){
 assert.equal(saleRequiresDocuments(s),false);
 assert.equal(saleDocumentsComplete(s),true);
 assert.equal(s.documents,undefined);
 assert.equal(s.documentsConfirmedAt,undefined);
 assert.equal(s.documentsExemption.at,at);
}
assert.equal(migrated.feeReset,undefined);
assert.deepEqual(migrated.monthlyAdjustments['2026-10'],initial.monthlyAdjustments['2026-10']);
assert.equal(migrated.monthlyAdjustments['2026-11'].registeredGrossCents,323456);
assert.equal(migrated.monthlyAdjustments['2026-11'].targetGrossCents,6164683);
assert.equal(migrated.monthlyAdjustments['2026-11'].amountCents,5849869);
assert.equal(migrated.monthlyAdjustments['2026-11'].basis,'net');
assert.equal(migrated.monthlyAdjustments['2026-11'].registeredNetCents,314814);
assert.equal(migrated.monthlyAdjustments['2026-11'].netConversion.previousAmountCents,5841227);

// Net totals include the balance adjustment without inventing sales, fees or seller revenue.
const totals=commercialTotals(migrated,'2026-11-25'),month=periodResults(migrated,'2026-11-25','month');
assert.equal(totals.month.totalCents,6164683);
assert.equal(totals.month.grossCents,323456);
assert.equal(totals.month.registeredGrossCents,323456);
assert.equal(totals.month.registeredNetCents,314814);
assert.equal(totals.month.adjustmentCents,5849869);
assert.equal(totals.month.count,2);
assert.equal(totals.month.feesCents,8642);
assert.equal(totals.month.netCents,6164683);
assert.equal(totals.day.grossCents,200000);
assert.equal(totals.day.totalCents,200000);
assert.equal(totals.week.grossCents,323456);
assert.equal(totals.week.totalCents,314814);
assert.equal(totals.sellers.reduce((n,s)=>n+s.grossCents,0),323456);
assert.equal(totals.sellers.reduce((n,s)=>n+s.totalCents,0),314814);
assert.equal(month.net,6164683);
assert.equal(month.total,6164683);
assert.equal(month.gross,323456);
assert.equal(month.registered,323456);
assert.equal(month.registeredGross,323456);
assert.equal(month.registeredNet,314814);
assert.equal(month.fees,8642);
assert.equal(month.adjustmentCents,5849869);
assert.equal(month.sales.length,2);
assert.equal(month.ranking.reduce((n,s)=>n+s.gross,0),323456);
assert.equal(month.ranking.reduce((n,s)=>n+s.net,0),314814);
assert.equal(month.channels.reduce((n,s)=>n+s.gross,0),323456);
assert.equal(month.channels.reduce((n,s)=>n+s.net,0),314814);
for(const period of ['day','week'])assert.equal(periodResults(migrated,'2026-11-25',period).adjustmentCents,0);
assert.equal(periodResults(migrated,'2026-12-01','month').gross,0);
assert.equal(commercialTotals(migrated,'2026-12-01').month.adjustmentCents,0);

// A newly entered, backdated sale cannot claim the grandfather exemption or old timestamps.
const withNew=commercialCommand(migrated,{...command,day:'2026-11-23',gross:1000,documentsExemption:migrated.sales[0].documentsExemption,createdAt:'2026-11-01T00:00:00.000Z'},null,'2026-11-25T18:00:00.000Z');
const added=withNew.sales.at(-1);
assert.equal(added.documentsExemption,undefined);
assert.equal(added.createdAt,'2026-11-25T18:00:00.000Z');
assert.equal(saleRequiresDocuments(added),true);
assert.equal(saleDocumentsComplete(added),false);
assert.equal(saleRequiresDocuments(),true);
assert.equal(commercialTotals(withNew,'2026-11-25').month.totalCents,6264683);
assert.equal(commercialTotals(withNew,'2026-11-25').month.grossCents,423456);
assert.equal(periodResults(withNew,'2026-11-25','month').net,6264683);
assert.deepEqual(withNew.monthlyAdjustments,migrated.monthlyAdjustments);
assert.strictEqual(upgradeCommercial(withNew,'2026-12-01T10:00:00.000Z'),withNew);
assert.equal(saleRequiresDocuments(withNew.sales.at(-1)),true);

// Editing an old sale preserves its explicit exemption and keeps the fixed adjustment.
const edited=commercialCommand(migrated,{...command,id:'already-today',gross:2500},null,'2026-11-25T18:00:00.000Z');
assert.equal(saleRequiresDocuments(edited.sales.find(s=>s.id==='already-today')),false);
assert.deepEqual(edited.monthlyAdjustments,migrated.monthlyAdjustments);
assert.equal(periodResults(edited,'2026-11-25','month').net,6214683);

const doc={key:'fixture',name:'teste.pdf',size:7,mime:'application/pdf',at};
assert.equal(saleDocumentsComplete({...added,documents:{contract:doc}}),false);
assert.equal(saleDocumentsComplete({...added,documents:{contract:doc,receipt:doc}}),true);
assert.equal(saleDocumentsComplete({...added,documentsExemption:{policy:'unrecognized',at,reason:'not authorized'}}),false);

// Negative differences remain exact; neither the adjustment nor the fee reset repeats.
const aboveTarget={...emptyCommercial(),sales:[makeSale('above-target',{gross:70000})]};
const decreased=upgradeCommercial(aboveTarget,at);
assert.equal(decreased.monthlyAdjustments['2026-11'].amountCents,-835317);
assert.equal(commercialTotals(decreased,'2026-11-25').month.totalCents,6164683);
assert.equal(commercialTotals(decreased,'2026-11-25').month.grossCents,7000000);
const oldFees={...structuredClone(withNew),feePolicyVersion:undefined,fees:[{installments:2,percent:10,fixedCents:500}]};
const repaired=upgradeCommercial(oldFees,'2026-11-26T12:00:00.000Z');
assert.equal(repaired.feePolicyVersion,2);
assert.deepEqual(repaired.feeReset.previousFees,oldFees.fees);
assert.deepEqual(repaired.commercialReconciliation,withNew.commercialReconciliation);
assert.deepEqual(repaired.monthlyAdjustments,withNew.monthlyAdjustments);
assert.equal(saleRequiresDocuments(repaired.sales.at(-1)),true);
assert.strictEqual(upgradeCommercial(repaired),repaired);

// Recorded net is authoritative; missing legacy amounts use a single safe deduction.
const credit499=makeSale('net-helper',{gross:499,method:'credit',installments:2});
assert.equal(saleNetCents(credit499),46407);
assert.equal(saleNetCents({...credit499,netCents:46000,feeCents:0}),46000);
assert.equal(saleNetCents({...credit499,netCents:0}),0);
assert.equal(saleNetCents({...credit499,netCents:null}),46407);
assert.equal(saleNetCents({...credit499,netCents:50000}),46407);
assert.equal(saleNetCents({...credit499,netCents:null,feeCents:null}),46407);
assert.equal(saleNetCents({...credit499,method:'cash',netCents:null,feeCents:null}),49900);
assert.equal(saleNetCents({...credit499,netCents:null,feeCents:null,installments:0}),0);
assert.equal(saleNetCents({...credit499,grossCents:NaN,netCents:null,feeCents:null}),0);

// Simulate the already-published gross reconciliation with a later R$499 credit sale.
// Synthetic baseline records reproduce the financial aggregate without operational IDs.
const baselineSales=[
 makeSale('baseline-cash',{day:'2026-11-24',gross:9518.25}),
 makeSale('baseline-credit',{day:'2026-11-24',gross:7826.43,method:'credit',installments:2,sellerId:'gustavo'})
];
for(const s of baselineSales)s.documentsExemption={policy:'existing-sales-2026-11-25',at,reason:'Original snapshot fixture'};
baselineSales[0].documents={contract:doc};
const laterSale=makeSale('later-credit',{gross:499,method:'credit',installments:2,sellerId:'mariana'});
const grossReconciled={...emptyCommercial(),sales:[...baselineSales,laterSale],commercialReconciliation:{version:1,at,exemptedSaleIds:baselineSales.map(s=>s.id)},monthlyAdjustments:{
 '2026-10':structuredClone(initial.monthlyAdjustments['2026-10']),
 '2026-11':{amountCents:4430215,registeredGrossCents:1734468,targetGrossCents:6164683,at,reason:'Confirmed original monthly balance'}
}};
const grossBefore=structuredClone(grossReconciled),netReconciled=upgradeCommercial(grossReconciled,'2026-11-25T21:00:00.000Z');
assert.deepEqual(grossReconciled,grossBefore);
assert.deepEqual(netReconciled.sales,grossBefore.sales,'Conversion cannot change gross, fees, net amounts, attachments, dates or exemptions.');
assert.deepEqual(netReconciled.commercialReconciliation,grossBefore.commercialReconciliation);
assert.deepEqual(netReconciled.monthlyAdjustments['2026-10'],grossBefore.monthlyAdjustments['2026-10']);
const adjusted=netReconciled.monthlyAdjustments['2026-11'];
assert.equal(adjusted.amountCents,4485000);
assert.equal(adjusted.basis,'net');
assert.equal(adjusted.registeredGrossCents,1734468);
assert.equal(adjusted.registeredNetCents,1679683);
assert.equal(adjusted.targetGrossCents,6164683);
assert.equal(adjusted.targetNetCents,6164683);
assert.equal(adjusted.netConversion.version,1);
assert.equal(adjusted.netConversion.previousAmountCents,4430215);
assert.deepEqual(adjusted.netConversion.baselineSaleIds,baselineSales.map(s=>s.id));
assert.equal(adjusted.netConversion.baselineGrossCents,1734468);
assert.equal(adjusted.netConversion.baselineNetCents,1679683);
assert.equal(adjusted.netConversion.baselineFeeCents,54785);
const netTotals=commercialTotals(netReconciled,'2026-11-25');
assert.equal(netTotals.day.grossCents,49900);assert.equal(netTotals.day.feesCents,3493);
assert.equal(netTotals.day.totalCents,46407);assert.equal(netTotals.day.netCents,46407);
assert.equal(netTotals.week.totalCents,1726090);
assert.equal(netTotals.month.totalCents,6211090);assert.equal(netTotals.month.netCents,6211090);
assert.equal(netTotals.month.grossCents,1784368);assert.equal(netTotals.month.registeredNetCents,1726090);
assert.equal(netTotals.month.feesCents,58278);assert.equal(netTotals.month.count,3);
assert.equal(periodResults(netReconciled,'2026-11-25','month').net,6211090);
assert.equal(saleRequiresDocuments(netReconciled.sales.at(-1)),true);
assert.strictEqual(upgradeCommercial(netReconciled),netReconciled);

// Edits after conversion change revenue by the net difference, never reset the balance.
const changedLater=commercialCommand(netReconciled,{...command,id:laterSale.id,client:laterSale.client,gross:499,method:'credit',installments:3,sellerId:'mariana'},null,'2026-11-25T21:30:00.000Z');
assert.equal(changedLater.sales.at(-1).netCents,45908);
assert.equal(commercialTotals(changedLater,'2026-11-25').month.totalCents,6210591);
assert.deepEqual(changedLater.monthlyAdjustments,netReconciled.monthlyAdjustments);
assert.equal(saleRequiresDocuments(changedLater.sales.at(-1)),true);
assert.strictEqual(upgradeCommercial(changedLater),changedLater);
const changedBaseline=commercialCommand(netReconciled,{...command,id:baselineSales[1].id,day:'2026-11-24',gross:7826.43,method:'credit',installments:3,sellerId:'gustavo'},null,'2026-11-25T21:30:00.000Z');
assert.equal(commercialTotals(changedBaseline,'2026-11-25').month.totalCents,6203264);
assert.deepEqual(changedBaseline.monthlyAdjustments,netReconciled.monthlyAdjustments);
const anotherSale=commercialCommand(netReconciled,{...command,gross:499,method:'credit',installments:2},null,'2026-11-25T21:30:00.000Z');
assert.equal(commercialTotals(anotherSale,'2026-11-25').month.totalCents,6257497);
assert.equal(saleRequiresDocuments(anotherSale.sales.at(-1)),true);
assert.deepEqual(anotherSale.commercialReconciliation,netReconciled.commercialReconciliation);

console.log('Net revenue, safe legacy fallback, exact gross-to-net balance migration, later credit sales, immutable snapshot IDs, preserved source amounts/documents, net edit deltas, month isolation and idempotence verified.');
