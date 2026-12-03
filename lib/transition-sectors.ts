import type {Project} from './model';
const normalize=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[–—]/g,'-').replace(/\s+/g,' ').trim();
const definitions=[
 ['preview','Prévia','Listas de prévia e preparação das próximas entregas.','production'],
 ['preview-return','Prévia aguardando retorno','Prévias que estavam aguardando a resposta do cliente.','waiting'],
 ['changes','Alteração','Pedidos de alteração organizados para a revisão.','production'],
 ['changes-return','Alteração aguardando retorno','Alterações que estavam aguardando a resposta do cliente.','waiting'],
 ['palette','Paleta de cor','Listas de execução de paleta, com o dia de origem preservado.','production'],
 ['palette-return','Paleta aguardando retorno','Paletas que estavam aguardando a resposta do cliente.','waiting'],
 ['finishing','Finalização','Listas de finalização, reunidas em um só setor.','delivery'],
 ['presentation-return','Apresentação aguardando retorno','Apresentações que estavam aguardando a resposta do cliente.','waiting'],
 ['next','Próximos passos','Trabalhos que estavam na lista de próximos passos.','delivery'],
 ['ready','Material pronto — enviar','Materiais que estavam prontos para conferência e envio.','delivery'],
 ['sent','Material enviado','Materiais que já estavam na lista de enviados.','delivery'],
 ['email','E-mail enviado','Cards da lista de e-mails enviados.','delivery'],
 ['rafael-package','Pacote Rafael','Referência da lista original; pacote ainda sujeito à revisão.','reference'],
 ['rafael-demand','Demanda Rafael','Demanda anterior do Rafael, sem atribuição automática.','reference'],
 ['robson-thursday','Demanda quinta — Robson','Demanda anterior de quinta do Robson, para a supervisão avaliar.','reference'],
 ['suggest-post','Sugerir post','Clientes que estavam na lista de sugestões de post.','reference'],
 ['post-approved','Sugestão post aprovado','Sugestões de post que estavam aprovadas.','reference'],
 ['collab-approved','Post collab aprovado','Clientes que estavam na lista de collab aprovada.','reference'],
 ['unclassified','A classificar','Clientes sem lista de origem informada.','reference'],
] as const;
export type TransitionSector={id:string;title:string;hint:string;tone:string;projects:Project[];lists:string[]};
export function transitionOriginList(p:Project){
 const line=p.transition?.originDemand?.match(/(?:^|\n)\s*Lista de origem:\s*([^\r\n]+)/i)?.[1];
 return line?.trim().replace(/\.$/,'').trim()||'';
}
export function transitionSector(list:string){
 const n=normalize(list);let id='';
 if(!n)id='unclassified';
 else if(/^previa aguardando retorno/.test(n))id='preview-return';
 else if(/^alteracao aguardando retorno/.test(n))id='changes-return';
 else if(/^paleta aguardando retorno/.test(n))id='palette-return';
 else if(/^apresentacao aguardando retorno/.test(n))id='presentation-return';
 else if(/^previa(?:\s*-|$)/.test(n))id='preview';
 else if(/^alteracao(?:\s*-|$)/.test(n))id='changes';
 else if(/^paleta(?: de cor)?(?:\s*-|$)/.test(n))id='palette';
 else if(/^finalizacao(?:\s*-|$)/.test(n))id='finishing';
 else id=({'proximos passos':'next','material pronto - enviar':'ready','material enviado':'sent','e-mail enviado':'email','pacote rafael':'rafael-package','demanda rafael':'rafael-demand','demanda quinta - robson':'robson-thursday','sugerir post':'suggest-post','sugestao post aprovado':'post-approved','post collab aprovado!':'collab-approved','post collab aprovado':'collab-approved'} as Record<string,string>)[n]??'';
 const definition=definitions.find(d=>d[0]===id);
 return definition?{id:definition[0],title:definition[1],hint:definition[2],tone:definition[3]}:{id:'list:'+n,title:list,hint:'Setor preservado a partir da lista de origem.',tone:'reference'};
}
export function transitionSectors(projects:Project[],agency:string):TransitionSector[]{
 const groups=new Map<string,TransitionSector>();
 for(const p of projects){
  if(!p.transition||p.agency!==agency)continue;
  const list=transitionOriginList(p),sector=transitionSector(list);
  let group=groups.get(sector.id);if(!group){group={...sector,projects:[],lists:[]};groups.set(sector.id,group);}
  group.projects.push(p);if(list&&!group.lists.includes(list))group.lists.push(list);
 }
 const rank=(id:string)=>{const i=definitions.findIndex(d=>d[0]===id);return id==='unclassified'?1000:i<0?100:i;};
 return [...groups.values()].sort((a,b)=>rank(a.id)-rank(b.id)||a.title.localeCompare(b.title,'pt-BR')).map(g=>({...g,projects:g.projects.sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')),lists:g.lists.sort((a,b)=>a.localeCompare(b,'pt-BR'))}));
}
export function transitionMatches(p:Project,query:string){const q=normalize(query);return !q||normalize(p.name+' '+transitionOriginList(p)).includes(q);}
