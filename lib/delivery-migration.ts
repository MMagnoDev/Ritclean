import type {Workspace} from './model';
export function migrateDeliveryServices(previous:Workspace):Workspace {
 if((previous.deliveryServiceVersion??0)>=1)return previous;
 const w=structuredClone(previous);
 for(const a of w.activities){
  if(a.stage!==0||a.serviceId!=='preview_full'||a.estimate!==60)continue;
  for(const d of a.deliveries??[]){
   if(d.readyBy!=='rafael'||d.serviceId||d.round!==0||(d.workKind&&d.workKind!=='initial')||d.readyAt>'2026-11-10T23:59:59.999Z')continue;
   d.serviceId='preview_full';d.serviceLabel='Prévia completa / prévia + montagem';
   d.idealMinutes??=60;
   // Do not manufacture historical production credit or change measured time.
   w.events.push({id:crypto.randomUUID(),activityId:a.id,at:new Date().toISOString(),text:'Classificação da conclusão antiga corrigida para Prévia completa / prévia + montagem, conforme confirmação da liderança. Tempo registrado preservado.'});
  }
 }
 w.deliveryServiceVersion=1;return w;
}
