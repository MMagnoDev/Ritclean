import type {Project} from './model';
export function clientIdentity(name:string){return name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s*[-–—]\s*\d+\s*$/,'').replace(/[^a-z0-9]+/g,' ').trim();}
export function duplicateClients(projects:Project[],name:string,trelloUrl=''){
 const key=clientIdentity(name),card=(url:string)=>url.match(/trello\.com\/c\/([^/?#]+)/)?.[1];
 return projects.filter(p=>!!key&&clientIdentity(p.name)===key||!!card(trelloUrl)&&card(p.transition?.trelloUrl??'')===card(trelloUrl));
}
export function preventDuplicate(projects:Project[],name:string,trelloUrl=''){
 const matches=duplicateClients(projects,name,trelloUrl);
 if(matches.length)throw new Error(`Possível cliente duplicado: ${matches.map(p=>`${p.name} (${p.agency}${p.transition?.reviewedAt?' · revisado':''})`).join(', ')}. Cadastro interrompido. Confira o card existente e aguarde confirmação do responsável antes de adicionar novamente.`);
}
