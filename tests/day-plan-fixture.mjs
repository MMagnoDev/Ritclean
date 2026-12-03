// Supply a genuinely scheduled work item and authenticated planning state in tests of other workflows.
import {approveDayStart,needsLeaderApproval,confirmDayPlan,planStatus} from '../lib/day-plan.ts';
import {dateKey} from '../lib/model.ts';
export function fillTestDay(w, owner, day=w.activities.find(a=>a.ownerId===owner&&a.scheduled)?.scheduled??dateKey()) {
  const remaining=planStatus(w,owner,day).remaining;
  if(remaining)w.activities.push({...structuredClone(w.activities[0]),id:crypto.randomUUID(),ownerId:owner,stage:4,
    estimate:remaining,status:'todo',scheduled:day,serviceId:undefined,serviceComponents:[],decisions:[],deliveries:[],logs:[],timer:null});
  w.dayReleases=confirmDayPlan(w,{type:'confirmDayPlan',ownerId:owner,day},'Alice',new Date().toISOString()).dayReleases;
  if(needsLeaderApproval(day))w.dayReleases=approveDayStart(w,{type:'approveDayStart',ownerId:owner,day},'Rafael',new Date().toISOString()).dayReleases;
}
