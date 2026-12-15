// Stage IDs remain stable. Service variants refine a stage without renumbering history.
export type Service={deadlineHours?:number;id:string;label:string;stage:number;kind:'stage'|'revision';group:string;minutes:number;days:number};
export const SERVICES:Service[]=[
 {id:'post_showcase_clean',label:'Post · vitrine Clean',stage:10,kind:'stage',group:'09 · Posts e Reels · 24 horas',minutes:60,days:1,deadlineHours:24},
 {id:'post_educational_clean',label:'Post educativo Clean',stage:10,kind:'stage',group:'09 · Posts e Reels · 24 horas',minutes:45,days:1,deadlineHours:24},
 {id:'reels_showcase_clean',label:'Reels · vitrine Clean',stage:10,kind:'stage',group:'09 · Posts e Reels · 24 horas',minutes:45,days:1,deadlineHours:24},
 {id:'post_showcase_minimum',label:'Post · vitrine Minimum',stage:10,kind:'stage',group:'09 · Posts e Reels · 24 horas',minutes:60,days:1,deadlineHours:24},
 {id:'post_educational_minimum',label:'Post educativo Minimum',stage:10,kind:'stage',group:'09 · Posts e Reels · 24 horas',minutes:45,days:1,deadlineHours:24},
 {id:'reels_showcase_minimum',label:'Reels · vitrine Minimum',stage:10,kind:'stage',group:'09 · Posts e Reels · 24 horas',minutes:45,days:1,deadlineHours:24},
 {id:'preview_full',label:'Prévia completa / prévia + montagem',stage:0,kind:'stage',group:'01 · Prévia',minutes:60,days:7},
 {id:'naming_preview_assembly',label:'Prévia de naming + montagem',stage:0,kind:'stage',group:'01 · Prévia',minutes:60,days:7},
 {id:'preview_sketch',label:'Prévia esboço · somente desenho',stage:0,kind:'stage',group:'01 · Prévia',minutes:45,days:7},
 {id:'preview_assembly',label:'Montagem de prévia',stage:11,kind:'stage',group:'01 · Prévia',minutes:15,days:7},
 {id:'revision_1',label:'Alteração 1',stage:0,kind:'revision',group:'02 · Alteração de prévia',minutes:10,days:4},
 {id:'revision_2',label:'Alteração 2',stage:0,kind:'revision',group:'02 · Alteração de prévia',minutes:20,days:4},
 {id:'revision_3',label:'Alteração 3 + montagem',stage:0,kind:'revision',group:'02 · Alteração de prévia',minutes:45,days:6},
 {id:'palette',label:'Paleta de cores',stage:1,kind:'stage',group:'03 · Paleta de cores',minutes:3,days:7},
 {id:'palette_revision',label:'Alteração de paleta',stage:1,kind:'revision',group:'03 · Paleta de cores',minutes:10,days:2},
 {id:'early_vector',label:'Vetor antecipado',stage:12,kind:'stage',group:'04 · Vetor antecipado · opcional',minutes:5,days:1},
 {id:'presentation_branding',label:'Apresentação · Branding / Branding com Rafael',stage:2,kind:'stage',group:'05 · Apresentação',minutes:60,days:7},
 {id:'presentation_standard',label:'Apresentação · Vip / Nicho / Diamond',stage:2,kind:'stage',group:'05 · Apresentação',minutes:15,days:7},
 {id:'send_email',label:'Enviar e-mail',stage:13,kind:'stage',group:'06 · Envio',minutes:3,days:1},
 {id:'custom_arts',label:'Artes personalizadas · selecionar peças',stage:3,kind:'stage',group:'07 · Artes personalizadas',minutes:0,days:7},
 {id:'digital_card',label:'Cartão de visitas digital + link da bio',stage:18,kind:'stage',group:'08 · Cartão digital e bio',minutes:15,days:7},
 {id:'digital_pdf',label:'Cartão digital somente PDF + link da bio',stage:18,kind:'stage',group:'08 · Cartão digital e bio',minutes:10,days:7},
 {id:'bio_structure',label:'Estrutura da bio',stage:20,kind:'stage',group:'08 · Cartão digital e bio',minutes:5,days:10},
 {id:'bio_link',label:'Link da bio personalizada',stage:19,kind:'stage',group:'08 · Cartão digital e bio',minutes:15,days:7},
 {id:'carousel',label:'Post carrossel · 10 páginas',stage:10,kind:'stage',group:'09 · Posts',minutes:60,days:10},
 {id:'carousel_educational',label:'Post carrossel educativo · 5 a 10 páginas',stage:10,kind:'stage',group:'09 · Posts',minutes:60,days:10},
 {id:'mini_site',label:'Mini site',stage:14,kind:'stage',group:'10 · Sites',minutes:90,days:10},
 {id:'institutional_site',label:'Site institucional',stage:16,kind:'stage',group:'10 · Sites',minutes:2880,days:21},
 {id:'consulting',label:'Consultoria de negócios com Rafael',stage:6,kind:'stage',group:'11 · Consultoria',minutes:90,days:5},
];
export const ART_ITEMS=[
 {id:'portfolio',label:'Portfólio',minutes:45,days:7},
 {id:'business_card',label:'Cartão de visitas físico',minutes:15,days:7},
 {id:'digital_card_without_link',label:'Cartão digital sem link',minutes:10,days:7},
 {id:'digital_card_with_link',label:'Cartão digital com link',minutes:15,days:7},
 {id:'prescription',label:'Receituário',minutes:10,days:7},
 {id:'bag',label:'Sacola',minutes:8,days:7},
 {id:'shirt_art',label:'arte camisa',minutes:25,days:7},
 {id:'folder',label:'Pasta',minutes:5,days:7},
 {id:'anamnesis',label:'Ficha de anamnese',minutes:30,days:7},
 {id:'postoperative_care',label:'Arte cuidados pós-operatórios',minutes:20,days:7},
 {id:'sign',label:'Placa',minutes:20,days:7},
 {id:'outdoor',label:'Outdoor',minutes:45,days:7},
 {id:'mockup',label:'Mockup',minutes:10,days:7},
 {id:'word',label:'Conversão em Word',minutes:8,days:1},
 {id:'letterhead',label:'Papel timbrado',minutes:10,days:7},
 {id:'email_signature',label:'Assinatura de e-mail',minutes:10,days:7},
 {id:'art_send_email',label:'Enviar e-mail',minutes:3,days:1},
 {id:'template',label:'Template',minutes:2,days:7},
 {id:'thank_you',label:'Cartão de agradecimento',minutes:15,days:7},
 {id:'label',label:'Rótulo',minutes:5,days:7},
 {id:'prenatal',label:'Cartão pré-natal',minutes:30,days:7},
 {id:'meal_plan',label:'Plano alimentar',minutes:30,days:7},
 {id:'envelope',label:'Envelope',minutes:10,days:7},
 {id:'tag',label:'Tag',minutes:12,days:7},
 {id:'care',label:'Cuidados com a peça',minutes:12,days:7},
 {id:'sticker',label:'Adesivo',minutes:8,days:7},
];
export type CatalogOverride={minutes:number;days:number};
export type CustomArtItem={id:string;label:string;minutes:number;days:number};
export type CatalogSettings={services?:Record<string,CatalogOverride>;arts?:Record<string,CatalogOverride>;customArts?:CustomArtItem[]};
export type ArtSelection={id:string;quantity:number};
export type ServiceComponent={id:string;label:string;minutes:number;days:number;quantity?:number};
export function allArtItems(settings?:CatalogSettings):CustomArtItem[]{
 return [...ART_ITEMS,...(settings?.customArts??[])];
}
export function componentMinutes(component:ServiceComponent){
 return component.minutes*(component.quantity??1);
}
export function selectedArts(activity?:{artItems?:string[];serviceComponents?:ServiceComponent[]},settings?:CatalogSettings):ArtSelection[]{
 const items=allArtItems(settings),itemIds=new Set(items.map(a=>a.id));
 const ids=new Set(activity?.artItems??activity?.serviceComponents?.map(c=>c.id));
 const known=items.filter(art=>ids.has(art.id)).map(({id})=>({
  id,quantity:activity?.serviceComponents?.find(c=>c.id===id)?.quantity??1
 }));
 const extra=(activity?.serviceComponents??[]).filter(c=>ids.has(c.id)&&!itemIds.has(c.id)&&!SERVICES.some(s=>s.id===c.id)).map(c=>({id:c.id,quantity:c.quantity??1}));
 return [...known,...extra];
}
export function serviceById(id:unknown){return SERVICES.find(s=>s.id===id);}
export function serviceConfig(settings:CatalogSettings|undefined,id:string){const s=serviceById(id);if(!s)throw new Error('Selecione um serviço válido.');return {...s,...settings?.services?.[id]};}
export function artConfig(settings:CatalogSettings|undefined,id:string){const a=allArtItems(settings).find(a=>a.id===id);if(!a)throw new Error('Selecione uma arte válida.');return {...a,...settings?.arts?.[id]};}
export function servicePlan(settings:CatalogSettings|undefined,id:unknown,selection:unknown=[],allowEmpty=false){
 const s=serviceById(id);if(!s)throw new Error('Selecione um serviço válido.');
 let artItems:string[]=[],components:ServiceComponent[]=[];
 if(s.id==='custom_arts'){
  if(!Array.isArray(selection))throw new Error('Selecione as artes personalizadas corretamente.');
  const available=allArtItems(settings);
  const quantities=new Map<string,number>();
  for(const entry of selection){
   const id=typeof entry==='string'?entry:entry?.id;
   const quantity=typeof entry==='string'?1:entry?.quantity;
   if(!available.some(art=>art.id===id)||quantities.has(id))throw new Error('Selecione as artes personalizadas corretamente.');
   if(!Number.isSafeInteger(quantity)||quantity<1)throw new Error('Informe uma quantidade inteira a partir de 1 para cada arte.');
   quantities.set(id,quantity);
  }
  if(!quantities.size&&!allowEmpty)throw new Error('Marque pelo menos uma arte personalizada incluída no projeto.');
  components=available.filter(art=>quantities.has(art.id)).map(art=>({...artConfig(settings,art.id),quantity:quantities.get(art.id)!}));
  artItems=components.map(c=>c.id);
 }else{
  const own=serviceConfig(settings,s.id);components=[{id:s.id,label:s.label,minutes:own.minutes,days:own.days}];
  if(s.id==='digital_card'||s.id==='digital_pdf'){
   components[0].label=s.id==='digital_card'?'Cartão de visitas digital':'Cartão de visitas digital · somente PDF';
   const bio=serviceConfig(settings,'bio_link');components.push({id:bio.id,label:bio.label,minutes:bio.minutes,days:bio.days});
  }
 }
 const estimate=components.reduce((total,component)=>total+componentMinutes(component),0);
 if(!Number.isSafeInteger(estimate))throw new Error('A quantidade de artes excede o limite de cálculo.');
 return {deadlineHours:s.deadlineHours,serviceId:s.id,stage:s.stage,kind:s.kind,label:s.label,artItems,components,estimate,leadDays:components.length?Math.max(...components.map(c=>c.days)):7};
}
export function validateCatalog(value:unknown):CatalogSettings{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Catálogo inválido.');
 const v=value as CatalogSettings,result:CatalogSettings={services:{},arts:{}};
 if(v.customArts!==undefined){
  if(!Array.isArray(v.customArts))throw new Error('Lista de artes personalizadas inválida.');
  const seen=new Set<string>(ART_ITEMS.map(a=>a.id));
  const customArts:CustomArtItem[]=[];
  for(const item of v.customArts){
   if(!item||typeof item!=='object'||typeof item.id!=='string'||!/^[a-z0-9_-]{2,64}$/.test(item.id)||seen.has(item.id)||SERVICES.some(s=>s.id===item.id))throw new Error('Identificador de arte personalizada inválido ou duplicado.');
   const label=typeof item.label==='string'?item.label.trim():'';
   if(!label||label.length>100)throw new Error('Informe um nome entre 1 e 100 caracteres para a arte personalizada.');
   if(!Number.isInteger(item.minutes)||item.minutes<1||item.minutes>60000||!Number.isInteger(item.days)||item.days<1||item.days>90)throw new Error('Informe minutos e dias úteis inteiros e positivos.');
   seen.add(item.id);
   customArts.push({id:item.id,label,minutes:item.minutes,days:item.days});
  }
  if(customArts.length)result.customArts=customArts;
 }
 const allArts=allArtItems(result);
 for(const group of ['services','arts'] as const){
  const entries=v[group]??{};if(typeof entries!=='object'||Array.isArray(entries))throw new Error('Catálogo inválido.');
  for(const [id,config] of Object.entries(entries)){
   if(!(group==='services'?SERVICES.some(s=>s.id===id&&id!=='custom_arts'):allArts.some(a=>a.id===id)))throw new Error('Item de catálogo inválido.');
   if(!config||!Number.isInteger(config.minutes)||config.minutes<1||config.minutes>60000||!Number.isInteger(config.days)||config.days<1||config.days>90)throw new Error('Informe minutos e dias úteis inteiros e positivos.');
   result[group]![id]={minutes:config.minutes,days:config.days};
  }
 }
 return result;
}
