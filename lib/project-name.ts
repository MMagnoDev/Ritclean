import {duplicateClients} from './client-duplicates';
import type {Command,Workspace} from './model';

export type NameChange={from:string;to:string;by:string;at:string;actorId?:string};
// Only the display name changes. IDs, snapshots and all operational records stay intact.
export function renameProject(previous:Workspace,c:Command,by:string,at:string,actorId?:string):Workspace{
 const project=previous.projects.find(p=>p.id===c.id);
 if(!project)throw new Error('Cliente não encontrado.');
 if(c.previousName!==project.name)throw new Error('O nome foi alterado em outra janela. Feche a edição e confira o nome atual.');
 if(typeof c.name!=='string'||!c.name.trim()||c.name.trim().length>90||/[\u0000-\u001f\u007f]/.test(c.name))throw new Error('Informe um nome válido com até 90 caracteres.');
 const name=c.name.trim();
 if(name===project.name)throw new Error('O novo nome deve ser diferente do atual.');
 if(duplicateClients(previous.projects.filter(p=>p.id!==project.id),name).length)throw new Error('Já existe um possível cliente com esse nome. Confira o cadastro existente antes de alterar.');
 const w=structuredClone(previous),p=w.projects.find(p=>p.id===project.id)!;
 p.nameChanges=[...(p.nameChanges??[]),{from:p.name,to:name,by,at,...(actorId?{actorId}:{})}];
 p.name=name;
 return w;
}
