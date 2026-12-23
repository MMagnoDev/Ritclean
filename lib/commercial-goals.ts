import {dateKey,shiftDate,weekStart,validDate} from './model';
import {SALES_TEAM,saleNetCents,type Commercial} from './commercial';
export const GOAL_LEVELS=[105000,115000,130000,150000];
export type SalesPeriod='day'|'week'|'month';
export function nationalHolidays(year:number){
 const fixed:Record<string,string>={'01-01':'Confraternização Universal','04-21':'Tiradentes','05-01':'Dia do Trabalho','09-07':'Independência do Brasil','10-12':'Nossa Senhora Aparecida','11-02':'Finados','11-15':'Proclamação da República','12-25':'Natal'};
 if(year>=2024)fixed['11-20']='Consciência Negra';
 // Gregorian Easter: Good Friday is two days earlier. Federal calendar MGI 11.460/2025.
 const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),n=h+l-7*m+114;
 const easter=year+'-'+String(Math.floor(n/31)).padStart(2,'0')+'-'+String(n%31+1).padStart(2,'0');
 return {...Object.fromEntries(Object.entries(fixed).map(([date,name])=>[year+'-'+date,name])),[shiftDate(easter,-2)]:'Paixão de Cristo'};
}
export function businessDay(day:string){const weekday=new Date(day+'T12:00:00Z').getUTCDay();return weekday!==0&&weekday!==6&&!nationalHolidays(Number(day.slice(0,4)))[day];}
export function monthCalendar(day:string){
 validDate(day);const month=day.slice(0,7),days:string[]=[];for(let date=month+'-01';date.startsWith(month);date=shiftDate(date,1))days.push(date);
 const working=days.filter(businessDay),holidays=nationalHolidays(Number(month.slice(0,4)));
 const weeks=Array.from(new Set(days.map(d=>weekStart(d)))).map(start=>({start,end:shiftDate(start,6),days:working.filter(d=>d>=start&&d<=shiftDate(start,6)).length}));
 return {month,days,working,weeks,holidays:Object.entries(holidays).filter(([d])=>d.startsWith(month)).sort(([a],[b])=>a.localeCompare(b))};
}
export function periodBounds(day:string,period:SalesPeriod){const cal=monthCalendar(day);return period==='day'?{start:day,end:day}:period==='week'?{start:weekStart(day)>cal.days[0]?weekStart(day):cal.days[0],end:shiftDate(weekStart(day),6)<cal.days.at(-1)!?shiftDate(weekStart(day),6):cal.days.at(-1)!}:{start:cal.days[0],end:cal.days.at(-1)!};}
export function goalAmounts(today:string,monthlyCents:number,achievedCents=0){
 const cal=monthCalendar(today),remainingCents=Math.max(0,monthlyCents-achievedCents),remainingDates=cal.working.filter(day=>day>=today),remainingWorkingDays=remainingDates.length;
 const dailyAverage=remainingWorkingDays?remainingCents/remainingWorkingDays:0;
 let allocatedDays=0;
 const weeks=cal.weeks.map(({start,end})=>{
  const remainingDays=remainingDates.filter(day=>day>=start&&day<=end).length,previousDays=allocatedDays;
  allocatedDays+=remainingDays;
  // Round cumulative boundaries, so every cent is assigned exactly once across
  // the remaining weeks instead of accumulating per-day rounding differences.
  const requiredCents=remainingWorkingDays?Math.round(remainingCents*allocatedDays/remainingWorkingDays)-Math.round(remainingCents*previousDays/remainingWorkingDays):0;
  return {start,end,remainingDays,requiredCents};
 });
 const week=weeks.find(w=>w.start===weekStart(today))!;
 return {month:monthlyCents,remainingCents,remainingDates,remainingWorkingDays,workingDays:cal.working.length,weekDays:week.remainingDays,day:businessDay(today)?Math.round(dailyAverage):0,week:week.requiredCents,dailyAverage,weeks};
}
export function periodResults(w:Commercial,day:string,period:SalesPeriod){
 const bounds=periodBounds(day,period),sales=w.sales.filter(s=>s.day>=bounds.start&&s.day<=bounds.end).sort((a,b)=>b.day.localeCompare(a.day)||b.createdAt.localeCompare(a.createdAt)),closed=sales;
 const paidBalances=w.sales.filter(s=>{if(!((s.remainingCents??0)>0&&s.balancePaidAt))return false;const d=s.balancePaidDay??dateKey(new Date(s.balancePaidAt));return d>=bounds.start&&d<=bounds.end;});
 const sum=(items:typeof sales,balances:typeof paidBalances=[])=>{
  const base=items.reduce((totals,s)=>{
   const net=saleNetCents(s);
   return {gross:totals.gross+s.grossCents,net:totals.net+net,fees:totals.fees+(s.feeCents??s.grossCents-net)};
  },{gross:0,net:0,fees:0});
  return balances.reduce((totals,s)=>{
   const gross=s.remainingCents??0,fees=s.balancePaidFeeCents??0,net=s.balancePaidNetCents??gross;
   return {gross:totals.gross+gross,net:totals.net+net,fees:totals.fees+fees};
  },base);
 };
 const ordered=SALES_TEAM.map(p=>{const owned=closed.filter(s=>s.sellerId===p.id),ownedBalances=paidBalances.filter(s=>s.sellerId===p.id),amounts=sum(owned,ownedBalances);return {...p,count:owned.length,...amounts,total:amounts.net,whatsapp:owned.filter(s=>s.channel==='whatsapp').length,meeting:owned.filter(s=>s.channel==='meeting').length};}).sort((a,b)=>b.net-a.net||a.name.localeCompare(b.name));
 const amounts=sum(sales,paidBalances),adjustmentCents=period==='month'?(w.monthlyAdjustments?.[day.slice(0,7)]?.amountCents??0):0,net=amounts.net+adjustmentCents;
 return {...bounds,sales,closed,gross:amounts.gross,registered:amounts.gross,registeredGross:amounts.gross,registeredNet:amounts.net,fees:amounts.fees,net,total:net,adjustmentCents,pending:sales.length-closed.length,ranking:ordered.map(p=>({...p,rank:1+ordered.filter(o=>o.net>p.net).length})),channels:['whatsapp','meeting'].map(channel=>{const items=closed.filter(s=>s.channel===channel),chBalances=paidBalances.filter(s=>s.channel===channel),amounts=sum(items,chBalances);return {channel,count:items.length,...amounts,total:amounts.net};})};
}
