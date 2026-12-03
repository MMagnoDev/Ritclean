'use client';
import {useState} from 'react';
import {Package,StickyNote,Handshake,Save,CheckCircle2} from 'lucide-react';
import {currentNoteAcknowledgements,hasImportantNotes} from '../lib/important-notes';
import {useLeadership} from './leadership';
import {PACKAGES,type Project,type Command} from '../lib/model';
type Mutate=(c:Command,message?:string)=>Promise<boolean>;
const tones=['basic','vip','vip','diamond','branding','rafael'];
export function PackageBadge({name,compact=false,hasDeposit=false}:{name?:string;compact?:boolean;hasDeposit?:boolean}){
 const index=PACKAGES.findIndex(p=>p===name),label=index<0?'A definir':name;
 return <><span className={'package-badge package-'+(tones[index]??'unset')+(compact?' package-compact':'')} aria-label={'Pacote '+label}><Package size={15}/><span className="package-kicker">Pacote</span><strong>{label}</strong></span>{hasDeposit&&<span className="sale-deposit-badge">Venda com entrada</span>}</>;
}
export function PackageSelector({project,mutate,busy}:{project:Project;mutate:Mutate;busy:boolean}){
 return <div className="project-package-editor"><PackageBadge name={project.packageName} hasDeposit={project.hasDeposit}/><label htmlFor="project-package">Pacote contratado<select id="project-package" value={project.packageName??''} disabled={busy} onChange={e=>mutate({type:'projectPackage',id:project.id,packageName:e.target.value},'Pacote atualizado em todos os cards deste projeto.')}><option value="">Pacote a definir</option>{PACKAGES.map(name=><option key={name}>{name}</option>)}</select></label></div>;
}
export function ProjectTextPanel({project,section,mutate,busy}:{project:Project;section:'important'|'promises';mutate:Mutate;busy:boolean}){
 const {leader,unlock}=useLeadership();
 const important=section==='important',saved=(important?project.importantNotes:project.specialConditions)??'',updatedAt=important?project.importantNotesUpdatedAt:project.specialConditionsUpdatedAt;
 const [text,setText]=useState(saved),[baseline,setBaseline]=useState(saved),[prevSaved,setPrevSaved]=useState(saved),[notice,setNotice]=useState('');
 if(saved!==prevSaved){setPrevSaved(saved);if(text===baseline||text===saved){setText(saved);setBaseline(saved);}}
 const dirty=text!==saved,changedElsewhere=saved!==baseline&&text!==saved;
 const Icon=important?StickyNote:Handshake,title=important?'Anotações importantes':'Promessas e condições especiais';
 return <section className="project-text-panel"><div className="client-section-heading"><span className={'client-section-icon '+(important?'':'promises-icon')}><Icon size={20}/></span><div><h3>{title}</h3><p>{important?'Informações que o time precisa lembrar durante todo o projeto.':'Registre os combinados com o cliente para que todos cumpram a mesma entrega.'}</p></div></div><div className="project-note-context"><PackageBadge name={project.packageName} compact/><p>Estas informações acompanham o cliente em todas as etapas e colaboradores.</p></div><form onSubmit={async e=>{e.preventDefault();if(await mutate({type:'projectNotes',id:project.id,section,text},important?'Anotações importantes salvas.':'Promessas e condições especiais salvas.')){setBaseline(text);setNotice('Salvo com sucesso.');}}}><label htmlFor={'project-note-'+section}>{important?'O que precisamos ter em atenção?':'O que foi prometido ou combinado?'}</label><textarea id={'project-note-'+section} value={text} onChange={e=>{setText(e.target.value);setNotice('');}} rows={10} maxLength={30000} readOnly={!leader} disabled={busy} placeholder={important?'Ex.: preferências do cliente, restrições de uso, referências importantes e orientações para a equipe…':'Ex.: material extra incluído, prazo especial, quantidade de versões, exceção combinada, data do acordo e quem autorizou…'}/>{changedElsewhere&&<p className="project-note-conflict" role="alert">Este registro foi atualizado em outra sessão. Seu rascunho está preservado. Confira a versão salva antes de substituir.<button type="button" className="text-btn" onClick={()=>{setText(saved);setBaseline(saved);setNotice('');}}>Carregar versão salva</button></p>}<div className="project-note-footer"><div><span>{dirty?'Alterações ainda não salvas':updatedAt?'Última atualização: '+new Date(updatedAt).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):'Nenhuma informação registrada ainda.'}</span><small>{text.length.toLocaleString('pt-BR')} / 30.000 caracteres</small></div><button type={leader?"submit":"button"} onClick={()=>{if(!leader)unlock();}} className="btn primary" disabled={busy||(leader&&!dirty)}><Save size={15}/>{busy?'Salvando…':!leader?'Editar com PIN':important?'Salvar anotações':'Salvar combinados'}</button></div>{notice&&!dirty&&<p className="file-notice" role="status"><CheckCircle2 size={15}/>{notice}</p>}</form>{important&&<NoteReadStatus project={project}/>}</section>;
}

function NoteReadStatus({project}:{project:Project}){
 if(!hasImportantNotes(project))return null;
 const acknowledgements=currentNoteAcknowledgements(project);
 return <section className="note-acknowledgements" aria-label="Confirmações de leitura"><h4>Ciência desta anotação</h4><p>Cada designer confirma a leitura com nome e senha ao iniciar a atividade. Uma alteração no texto exige nova confirmação.</p>{acknowledgements.length?<ul>{acknowledgements.map(r=><li key={r.ownerId}><CheckCircle2 size={16}/><span><strong>{r.name}</strong> · lido e ciente em {new Date(r.at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})}</span></li>)}</ul>:<p className="note-reading-pending">Leitura pendente: nenhum designer confirmou esta versão.</p>}</section>;
}
