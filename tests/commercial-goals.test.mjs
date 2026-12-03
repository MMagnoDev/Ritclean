import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
registerHooks({resolve(s,c,next){if(s.startsWith('.')){const u=new URL(s,c.parentURL);if(existsSync(fileURLToPath(u)+'.ts'))return {url:u.href+'.ts',shortCircuit:true};}return next(s,c);}});
const {monthCalendar,goalAmounts,businessDay,periodResults,GOAL_LEVELS}=await import('../lib/commercial-goals.ts');
const {commercialCommand,emptyCommercial,saleAmounts}=await import('../lib/commercial.ts');
const {dateKey}=await import('../lib/model.ts');
assert.equal(monthCalendar('2026-11-18').working.length,19);
assert.equal(businessDay('2026-11-20'),false);assert.equal(businessDay('2026-11-15'),false);
assert.equal(businessDay('2026-02-17'),true);assert.equal(businessDay('2026-06-04'),true);assert.equal(businessDay('2026-04-23'),true);assert.equal(businessDay('2026-04-03'),false);
for(const monthly of GOAL_LEVELS){const g=goalAmounts('2026-11-18',monthly*100);assert.equal(g.dailyAverage,monthly*100/8);assert.equal(g.workingDays,19);assert.equal(g.remainingWorkingDays,8);assert.equal(g.weekDays,2);assert.equal(g.week,Math.round(g.dailyAverage*2));assert.equal(g.weeks.reduce((n,w)=>n+w.requiredCents,0),monthly*100);}
assert.equal(goalAmounts('2026-11-20',10500000).day,0);
assert.equal(goalAmounts('2026-11-30',10500000).weekDays,1);
assert.equal(monthCalendar('2028-02-01').days.length,29);

// Owner's current balance is spread over today and the remaining business days.
const current=goalAmounts('2026-11-25',10500000,6164683);
assert.equal(current.month,10500000);
assert.equal(current.remainingCents,4335317);
assert.deepEqual(current.remainingDates,['2026-11-25','2026-11-26','2026-11-27','2026-11-30']);
assert.equal(current.remainingWorkingDays,4);
assert.equal(current.workingDays,19);
assert.equal(current.weekDays,3);
assert.equal(current.day,1083829);
assert.equal(current.week,3251488);
assert.equal(current.dailyAverage,1083829.25);
assert.deepEqual(current.weeks.filter(w=>w.remainingDays).map(w=>[w.start,w.remainingDays,w.requiredCents]),[['2026-11-23',3,3251488],['2026-11-30',1,1083829]]);
assert.equal(current.weeks.reduce((n,w)=>n+w.requiredCents,0),current.remainingCents);
assert.ok(current.weeks.filter(w=>w.end<'2026-11-25').every(w=>w.remainingDays===0&&w.requiredCents===0));

// Each selectable monthly scenario uses the same achieved balance and remaining dates.
assert.deepEqual(GOAL_LEVELS,[105000,115000,130000,150000]);
for(const [monthly,remainingCents,dayCents,weekCents] of [
 [105000,4335317,1083829,3251488],
 [115000,5335317,1333829,4001488],
 [130000,6835317,1708829,5126488],
 [150000,8835317,2208829,6626488]
]){
 const scenario=goalAmounts('2026-11-25',monthly*100,6164683);
 assert.equal(scenario.month,monthly*100);
 assert.equal(scenario.remainingCents,remainingCents);
 assert.equal(scenario.remainingWorkingDays,4);
 assert.equal(scenario.weekDays,3);
 assert.equal(scenario.day,dayCents);
 assert.equal(scenario.week,weekCents);
 assert.equal(scenario.weeks.reduce((n,w)=>n+w.requiredCents,0),remainingCents);
}

// Sales already counted in the month reduce the outstanding balance once.
const afterSale=goalAmounts('2026-11-25',10500000,6264683);
assert.equal(afterSale.remainingCents,4235317);
assert.equal(afterSale.day,1058829);
assert.equal(afterSale.week,3176488);
assert.equal(current.remainingCents-afterSale.remainingCents,100000);
assert.equal(afterSale.weeks.reduce((n,w)=>n+w.requiredCents,0),4235317);

const tomorrow=goalAmounts('2026-11-26',10500000,6164683);
assert.equal(tomorrow.remainingWorkingDays,3);
assert.equal(tomorrow.weekDays,2);
assert.equal(tomorrow.day,1445106);
assert.equal(tomorrow.week,2890211);
const holiday=goalAmounts('2026-11-20',10500000,6164683);
assert.equal(holiday.day,0);
assert.equal(holiday.week,0);
assert.equal(holiday.remainingWorkingDays,6);
assert.equal(holiday.remainingDates[0],'2026-11-23');
for(const today of ['2026-11-28','2026-11-29']){
 const weekend=goalAmounts(today,10500000,6164683);
 assert.deepEqual(weekend.remainingDates,['2026-11-30']);
 assert.equal(weekend.day,0);assert.equal(weekend.week,0);assert.equal(weekend.dailyAverage,4335317);
}
const last=goalAmounts('2026-11-30',10500000,6164683);
assert.equal(last.remainingWorkingDays,1);assert.equal(last.day,4335317);assert.equal(last.week,4335317);
const noDays=goalAmounts('2026-10-31',10500000,6164683);
assert.equal(noDays.remainingWorkingDays,0);assert.equal(noDays.remainingCents,4335317);
assert.equal(noDays.day,0);assert.equal(noDays.week,0);assert.equal(noDays.dailyAverage,0);
assert.ok(noDays.weeks.every(w=>w.remainingDays===0&&w.requiredCents===0));
for(const achieved of [10500000,10500001]){
 const met=goalAmounts('2026-11-25',10500000,achieved);
 assert.equal(met.remainingCents,0);assert.equal(met.day,0);assert.equal(met.week,0);
 assert.ok(met.weeks.every(w=>w.requiredCents===0));
}

// November's manual reconciliation cannot leak into a new month's planning.
const nextMonthData={...emptyCommercial(),monthlyAdjustments:{'2026-11':{amountCents:6164683,registeredGrossCents:0,targetGrossCents:6164683,at:'2026-11-25T17:30:00.000Z',reason:'Fixture'}}};
const decemberResult=periodResults(nextMonthData,'2026-12-01','month');
assert.equal(decemberResult.gross,0);assert.equal(decemberResult.net,0);assert.equal(decemberResult.total,0);
assert.equal(goalAmounts('2026-12-01',10500000,decemberResult.net).remainingCents,10500000);
assert.equal(dateKey(new Date('2026-11-26T02:59:59.000Z')),'2026-11-25');
assert.equal(dateKey(new Date('2026-11-26T03:00:00.000Z')),'2026-11-26');

// Awkward cent balances remain exact through week and month boundaries.
for(const today of ['2026-11-01','2026-11-18','2026-11-25','2026-11-28','2026-12-01']){
 for(const remaining of [1,2,7,101,4335317]){
  const g=goalAmounts(today,10500000,10500000-remaining);
  assert.equal(g.weeks.reduce((n,w)=>n+w.requiredCents,0),remaining);
  assert.ok(g.weeks.every(w=>Number.isInteger(w.requiredCents)&&w.requiredCents>=0));
 }
}
let w=emptyCommercial();assert.throws(()=>commercialCommand(w,{type:'setGoal',month:'2026-11',monthly:105000},null),/liderança/);
for(const monthly of ['',-1,'NaN'])assert.throws(()=>commercialCommand(w,{type:'setGoal',month:'2026-11',monthly},'Raquel'));
assert.throws(()=>commercialCommand(w,{type:'setGoal',month:'2026-13',monthly:105000},'Raquel'));
w=commercialCommand(w,{type:'setGoal',month:'2026-11',monthly:115000},'Raquel');assert.equal(w.goals['2026-11'].monthlyCents,11500000);
const fake=(id,day,sellerId,grossCents,channel,method='cash',installments=1)=>({id,day,sellerId,grossCents,channel,method,installments,createdAt:day+'T12:00:00.000Z',assistantId:'raquel',...saleAmounts(grossCents,method,installments)});
w.sales=[fake('1','2026-11-18','gustavo',10000,'whatsapp'),fake('2','2026-11-18','mariana',10000,'meeting'),fake('3','2026-11-19','stefanie',5000,'meeting'),fake('4','2026-12-01','gustavo',99999,'meeting')];w.closed=[{day:'2026-11-18',sellerId:'gustavo'},{day:'2026-11-18',sellerId:'mariana'},{day:'2026-12-01',sellerId:'gustavo'}];
const r=periodResults(w,'2026-11-18','week');assert.equal(r.gross,25000);assert.equal(r.registered,25000);assert.equal(r.pending,0);assert.deepEqual(r.ranking.slice(0,2).map(p=>p.rank),[1,1]);assert.equal(r.ranking.reduce((n,p)=>n+p.gross,0),25000);assert.equal(r.channels.reduce((n,p)=>n+p.gross,0),25000);assert.equal(periodResults(w,'2026-11-30','week').gross,0);
// R$499 in two installments earns R$464.07 after one 7% fee deduction.
const creditSale=fake('credit-499','2026-11-25','gustavo',49900,'whatsapp','credit',2);
const creditData={...emptyCommercial(),sales:[creditSale]};
assert.equal(creditSale.feeCents,3493);assert.equal(creditSale.netCents,46407);
for(const period of ['day','week','month']){
 const result=periodResults(creditData,'2026-11-25',period);
 assert.equal(result.gross,49900);assert.equal(result.registered,49900);assert.equal(result.registeredGross,49900);
 assert.equal(result.registeredNet,46407);assert.equal(result.net,46407);assert.equal(result.total,46407);assert.equal(result.fees,3493);
 assert.equal(result.adjustmentCents,0);assert.equal(result.sales.length,1);assert.equal(result.pending,0);
 const ranked=result.ranking.find(p=>p.id==='gustavo');assert.equal(ranked.rank,1);assert.equal(ranked.gross,49900);assert.equal(ranked.net,46407);assert.equal(ranked.total,46407);
 const channel=result.channels.find(c=>c.channel==='whatsapp');assert.equal(channel.count,1);assert.equal(channel.gross,49900);assert.equal(channel.net,46407);assert.equal(channel.total,46407);
 assert.equal(result.ranking.reduce((n,p)=>n+p.net,0),46407);assert.equal(result.channels.reduce((n,p)=>n+p.net,0),46407);
}
// The actual net receipt reduces the monthly balance once, without another fee.
const creditGoal=goalAmounts('2026-11-25',10500000,periodResults(creditData,'2026-11-25','month').net);
assert.equal(creditGoal.remainingCents,10453593);assert.equal(creditGoal.day,2613398);assert.equal(creditGoal.week,7840195);
assert.equal(10500000-creditGoal.remainingCents,46407);

// Reconciliation contributes only to the monthly net, not sales, gross, fees or seller/channel credit.
const adjustedCredit={...creditData,monthlyAdjustments:{'2026-11':{basis:'net',amountCents:6118276,registeredGrossCents:49900,registeredNetCents:46407,targetGrossCents:6164683,targetNetCents:6164683,at:'2026-11-25T17:30:00.000Z',reason:'Net balance fixture'}}};
const adjusted=periodResults(adjustedCredit,'2026-11-25','month');
assert.equal(adjusted.net,6164683);assert.equal(adjusted.total,6164683);assert.equal(adjusted.gross,49900);assert.equal(adjusted.registeredGross,49900);assert.equal(adjusted.registeredNet,46407);assert.equal(adjusted.fees,3493);assert.equal(adjusted.adjustmentCents,6118276);assert.equal(adjusted.sales.length,1);
assert.equal(adjusted.ranking.reduce((n,p)=>n+p.count,0),1);assert.equal(adjusted.ranking.reduce((n,p)=>n+p.net,0),46407);assert.equal(adjusted.channels.reduce((n,p)=>n+p.net,0),46407);assert.equal(adjusted.ranking.reduce((n,p)=>n+p.fees,0),3493);
for(const period of ['day','week']){const result=periodResults(adjustedCredit,'2026-11-25',period);assert.equal(result.net,46407);assert.equal(result.gross,49900);assert.equal(result.adjustmentCents,0);}
assert.equal(periodResults(adjustedCredit,'2026-12-01','month').net,0);
const adjustedGoal=goalAmounts('2026-11-25',10500000,adjusted.net);assert.equal(adjustedGoal.remainingCents,4335317);assert.equal(adjustedGoal.day,1083829);assert.equal(adjustedGoal.week,3251488);
// A later R$499 sale adds its R$464.07 net to the confirmed R$61,646.83 base.
const laterCredit={...adjustedCredit,sales:[creditSale,{...creditSale,id:'later-credit-499'}]};
const actualToday=periodResults(laterCredit,'2026-11-25','month');assert.equal(actualToday.net,6211090);assert.equal(actualToday.fees,6986);assert.equal(actualToday.gross,99800);assert.equal(actualToday.adjustmentCents,adjusted.adjustmentCents);
const actualGoal=goalAmounts('2026-11-25',10500000,actualToday.net);
assert.equal(actualGoal.remainingCents,4288910);assert.equal(actualGoal.remainingWorkingDays,4);assert.equal(actualGoal.day,1072228);assert.equal(actualGoal.weekDays,3);assert.equal(actualGoal.week,3216683);
assert.deepEqual(actualGoal.weeks.filter(w=>w.remainingDays).map(w=>w.requiredCents),[3216683,1072227]);assert.equal(actualGoal.weeks.reduce((n,w)=>n+w.requiredCents,0),4288910);


// A larger gross sale may rank lower when its fees leave a smaller net receipt.
const rankData={...emptyCommercial(),sales:[fake('larger-gross','2026-11-25','gustavo',100000,'whatsapp','credit',24),fake('higher-net','2026-11-25','mariana',75000,'meeting'),fake('tied-net','2026-11-25','stefanie',75000,'meeting')]};
const netRanking=periodResults(rankData,'2026-11-25','day');
assert.deepEqual(netRanking.ranking.map(p=>[p.id,p.rank,p.gross,p.net]),[['mariana',1,75000,75000],['stefanie',1,75000,75000],['gustavo',3,100000,71000],['raquel',4,0,0]]);
assert.equal(netRanking.gross,250000);assert.equal(netRanking.net,221000);assert.equal(netRanking.fees,29000);
assert.equal(netRanking.channels.find(c=>c.channel==='whatsapp').net,71000);assert.equal(netRanking.channels.find(c=>c.channel==='meeting').net,150000);
assert.equal(netRanking.ranking.reduce((n,p)=>n+p.net,0),netRanking.registeredNet);
assert.equal(netRanking.channels.reduce((n,p)=>n+p.net,0),netRanking.registeredNet);
console.log('Commercial goals verified: four monthly scenarios, remaining business days, exact weekly cents, net day/week/month totals, R$499 to R$464.07 once, net seller/channel ranking, separate monthly reconciliation, month isolation and Sao Paulo rollover.');
