import type {Command,Workspace} from './model';
import {parseDestination} from './movement';

export type ApprovedLogo={id:string;name:string;url?:string;notApplicable?:boolean;activityId:string;confirmedAt:string;confirmedBy:string};
export function requiresApprovedLogo(w:Workspace,c:Command){
 if(c.type==='approve'||c.type==='nextStep'&&c.result==='approved')return true;
 if(c.type!=='moveCard')return false;
 const a=w.activities.find(a=>a.id===c.id&&!a.deleted);if(!a)return false;
 const d=parseDestination(c.destination);
 return d.kind==='finished'||d.stage!==undefined&&d.stage!==a.stage;
}
