'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {KeyRound,ShieldCheck} from 'lucide-react';
import {useLeadership} from './leadership';
type Person={key:string;name:string;sector:'design'|'commercial';leader:boolean;configured:boolean;revision:number|null};
type Created=Pick<Person,'key'|'name'|'sector'>&{pin:string};
export function EmployeePins(){
 const {leader,unlock}=useLeadership();const [people,setPeople]=useState<Person[]>([]),[created,setCreated]=useState<Created[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false),[reset,setReset]=useState<Person|null>(null);
 const abortRef=useRef<AbortController|null>(null);
 const load=useCallback(async()=>{abortRef.current?.abort();const ac=new AbortController();abortRef.current=ac;try{const r=await fetch('/api/employee-pins',{cache:'no-store',signal:ac.signal}),d=await r.json() as {error?:string;people:Person[];created:Created[]};if(!r.ok)throw new Error(d.error);setPeople(d.people);setError('');}catch(e){if(e instanceof DOMException&&e.name==='AbortError')return;setError(e instanceof Error?e.message:'Não foi possível consultar os PINs.');}},[]);
 useEffect(()=>{const t=setTimeout(()=>{if(leader)void load();else{abortRef.current?.abort();setPeople([]);setCreated([]);setReset(null);}},0);return()=>{clearTimeout(t);abortRef.current?.abort();};},[leader,load]);
 async function save(action:string,p?:Person){setBusy(true);setError('');setCreated([]);try{const r=await fetch('/api/employee-pins',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,key:p?.key,revision:p?.revision})}),d=await r.json() as {error?:string;people:Person[];created:Created[]};if(!r.ok)throw new Error(d.error);setPeople(d.people);setCreated(d.created);setReset(null);}catch(e){setError(e instanceof Error?e.message:'Não foi possível salvar os PINs.');}finally{setBusy(false);}}
 return <section className="panel employee-pins"><div className="security-heading"><span className="security-icon"><KeyRound size={25}/></span><div><h2>PINs individuais</h2><p>Comercial: nome e PIN em cada venda. Design: nome e PIN para iniciar o dia.</p></div></div>
 {!leader?<><p>Somente a liderança pode criar ou redefinir os PINs dos colaboradores.</p><button className="btn primary" onClick={()=>unlock()}><ShieldCheck size={16}/>Gerenciar com PIN universal</button></>:<>
 <p>Líderes continuam usando a senha universal. Cada novo PIN aparece apenas no momento da criação; se for perdido, redefina o acesso.</p>
 {error&&<p className="form-error" role="alert">{error} <button className="text-btn" onClick={load}>Recarregar</button></p>}
 {created.length>0&&<div className="employee-pin-receipt" role="status"><h3>PINs criados</h3><p>Guarde estes códigos e entregue cada PIN apenas ao respectivo colaborador.</p><div className="table-wrap"><table><thead><tr><th>Colaborador</th><th>Setor</th><th>PIN</th></tr></thead><tbody>{created.map(p=><tr key={p.key}><td>{p.name}</td><td>{p.sector==='design'?'Design':'Comercial'}</td><td><code>{p.pin}</code></td></tr>)}</tbody></table></div><button className="btn" onClick={()=>setCreated([])}>Já guardei · ocultar PINs</button></div>}
 <div className="table-wrap"><table><thead><tr><th>Colaborador</th><th>Setor</th><th>Acesso</th><th>Ação</th></tr></thead><tbody>{people.map(p=><tr key={p.key}><td><strong>{p.name}</strong></td><td>{p.sector==='design'?'Design':'Comercial'}</td><td>{p.leader?'PIN universal':p.configured?'PIN individual ativo':'Aguardando criação'}</td><td>{!p.leader&&p.configured&&<button className="btn" disabled={busy} onClick={()=>setReset(p)}>Redefinir PIN</button>}</td></tr>)}</tbody></table></div>
 {people.some(p=>!p.leader&&!p.configured)&&<button className="btn primary" disabled={busy} onClick={()=>save('create-missing')}>{busy?'Criando…':'Criar PINs pendentes'}</button>}
 {reset&&<div className="employee-pin-reset"><p>Redefinir o PIN de <strong>{reset.name}</strong>? O código anterior deixará de funcionar.</p><div className="business-actions"><button className="btn" disabled={busy} onClick={()=>setReset(null)}>Cancelar</button><button className="btn primary" disabled={busy} onClick={()=>save('reset',reset)}>{busy?'Redefinindo…':'Confirmar novo PIN'}</button></div></div>}
 </>}
 </section>;
}
