import {SCOPES,scopedSession,validScope,grant,revoke} from '../../../lib/scoped-permissions';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
export async function GET(r:Request){const entries=await Promise.all(SCOPES.map(async s=>[s,await scopedSession(r,s)]));return Response.json(Object.fromEntries(entries),{headers});}
export async function POST(r:Request){return write(r,false);}
export async function DELETE(r:Request){return write(r,true);}
async function write(r:Request,remove:boolean){if(r.headers.get('origin')&&r.headers.get('origin')!==new URL(r.url).origin)return new Response(null,{status:403});try{const b=await r.json() as {scope:unknown;pin:unknown;name:unknown},s=validScope(b.scope);if(remove)return Response.json({ok:true},{headers:{...headers,'Set-Cookie':await revoke(r,s)}});const g=await grant(r,s,b.pin,b.name);return Response.json({name:g.name,expiresAt:g.expiresAt},{headers:{...headers,'Set-Cookie':g.cookie}});}catch(e){return Response.json({error:e instanceof Error?e.message:'Falha na autorização.'},{status:403,headers});}}
