import type {Workspace} from './model';
import {servicePlan} from './catalog.ts';

// Repair only the identifiable pre-catalog preview default. Explicit service
// variants, custom estimates and revision tiers must not be guessed or replaced.
export function migratePreviewEstimates(previous:Workspace,at=new Date().toISOString()):Workspace {
 if((previous.activityPlanVersion??0)>=1)return previous;
 const w=structuredClone(previous),plan=servicePlan(w.settings.catalog,'preview_full');
 for(const a of w.activities){
  if(a.stage!==0||a.serviceId||a.estimate!==480||a.status==='changes'||(a.workKind&&a.workKind!=='initial')||a.decisions.some(d=>d.type==='changes'))continue;
  a.estimate=plan.estimate;a.serviceId=plan.serviceId;a.serviceComponents=structuredClone(plan.components);a.workKind='initial';a.leadDays??=plan.leadDays;
  // Correct an erroneous factory-default credit only when it is equally
  // identifiable. Other historical delivery weights remain frozen.
  let corrected=0;
  for(const d of a.deliveries??[])if(!d.serviceId&&d.round===0&&(!d.workKind||d.workKind==='initial')&&d.productionMinutes===480){
   d.productionMinutes=plan.estimate;d.serviceId=plan.serviceId;d.serviceLabel=plan.label;d.serviceComponents=structuredClone(plan.components);corrected++;
  }
  w.events.push({id:crypto.randomUUID(),activityId:a.id,at,text:`Correção do padrão antigo de prévia: 480 min → ${plan.estimate} min, conforme o catálogo. Tempo trabalhado e prazos preservados.${corrected?` ${corrected} registro(s) de produção com o mesmo padrão corrigido(s).`:''}`});
 }
 if(w.settings.estimates[0]===480)w.settings.estimates[0]=plan.estimate;
 w.activityPlanVersion=1;
 return w;
}
