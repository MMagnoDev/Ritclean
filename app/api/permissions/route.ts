import {AuthError,requireAuth} from '../../../lib/auth';
import {SCOPES,scopedSession,validScope,grant,revoke} from '../../../lib/scoped-permissions';
import {checkRateLimit,clientIp} from '../../../lib/rate-limit';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
export async function GET(r:Request){try{await requireAuth(r);const entries=await Promise.all(SCOPES.map(async s=>[s,await scopedSession(r,s)]));return Response.json(Object.fromEntries(entries),{headers});}catch(e){if(e instanceof AuthError)return Response.json({error:e.message},{status:e.status,headers});return Response.json({error:'Não foi possível verificar permissões.'},{status:503,headers});}}
export async function POST(r:Request){return write(r,false);}
export async function DELETE(r:Request){return write(r,true);}
async function write(r:Request,remove:boolean){const origin=r.headers.get('origin');if(!origin||origin!==new URL(r.url).origin)return new Response(null,{status:403});try{const user=await requireAuth(r);const b=await r.json() as {scope:unknown;pin:unknown;name:unknown},s=validScope(b.scope);if(remove)return Response.json({ok:true},{headers:{...headers,'Set-Cookie':await revoke(r,s)}});const limit=checkRateLimit(`perm-pin:${clientIp(r)}:${user.id}`,8,15*60*1000);if(!limit.allowed)return Response.json({error:`Muitas tentativas. Aguarde ${limit.retryAfterSeconds}s.`},{status:429,headers});const g=await grant(r,s,b.pin,b.name);return Response.json({name:g.name,expiresAt:g.expiresAt},{headers:{...headers,'Set-Cookie':g.cookie}});}catch(e){if(e instanceof AuthError)return Response.json({error:e.message},{status:e.status,headers});return Response.json({error:e instanceof Error?e.message:'Falha na autorização.'},{status:403,headers});}}
