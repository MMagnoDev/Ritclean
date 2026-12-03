import type {Activity,Command,Project,Workspace} from './model';

export type NoteAcknowledgement={ownerId:string;name:string;at:string;notesUpdatedAt:string;text:string};
export function hasImportantNotes(project?:Project){return !!project?.importantNotes?.trim();}
export function currentNoteAcknowledgements(project?:Project){
 return (project?.noteAcknowledgements??[]).filter(r=>r.text===project?.importantNotes&&r.notesUpdatedAt===(project?.importantNotesUpdatedAt??''));
}
export function needsNoteAcknowledgement(project:Project|undefined,ownerId:string){
 return hasImportantNotes(project)&&!currentNoteAcknowledgements(project).some(r=>r.ownerId===ownerId);
}
export class NoteAcknowledgementRequired extends Error{
 constructor(){super('Leia as anotações importantes e confirme ciência com seu nome e senha antes de iniciar.');}
}
export function requireNoteAcknowledgement(w:Workspace,a:Activity){
 if(needsNoteAcknowledgement(w.projects.find(p=>p.id===a.projectId),a.ownerId))throw new NoteAcknowledgementRequired();
}
export function validateNoteConfirmation(project:Project,c:Command){
 if(c.notesRead!==true)throw new NoteAcknowledgementRequired();
 if(c.notesReadText!==project.importantNotes||c.notesReadUpdatedAt!==(project.importantNotesUpdatedAt??''))throw new Error('As anotações mudaram. Leia a versão atual e confirme ciência novamente.');
}
// Call only after server-side password authorization. Identity, text and time
// come from the live workspace/server; no credential enters this record.
export function recordNoteAcknowledgement(previous:Workspace,projectId:string,ownerId:string,at:string):Workspace{
 const w=structuredClone(previous),project=w.projects.find(p=>p.id===projectId),person=w.people.find(p=>p.id===ownerId);
 if(!project||!person)throw new Error('Projeto ou responsável não encontrado.');
 if(needsNoteAcknowledgement(project,ownerId)){
  project.noteAcknowledgements??=[];
  project.noteAcknowledgements.push({ownerId,name:person.name,at,notesUpdatedAt:project.importantNotesUpdatedAt??'',text:project.importantNotes!});
 }
 return w;
}
