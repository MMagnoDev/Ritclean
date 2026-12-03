import type {Activity} from './model';
import {currentExecutionMinutes} from './execution-cycle';

export function activityClock(a:Activity,now=Date.now()){
 const elapsed=Math.max(0,Math.floor(currentExecutionMinutes(a,now)*60));
 const planned=Math.max(0,Math.round(a.estimate*60));
 return {elapsed,planned,remaining:Math.max(0,planned-elapsed),overtime:Math.max(0,elapsed-planned),progress:planned?Math.min(100,elapsed/planned*100):0,tone:elapsed>=planned&&planned>0?'over':planned>0&&elapsed>=planned*.8?'near':'within'};
}
export function clockDuration(seconds:number){
 const value=Math.max(0,Math.floor(seconds));
 return [Math.floor(value/3600),Math.floor(value/60)%60,value%60].map(n=>String(n).padStart(2,'0')).join(':');
}
