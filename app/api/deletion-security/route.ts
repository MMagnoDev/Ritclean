import { configureDeletionPin, deletionSecurityStatus, PinError } from '../../../lib/deletion-security';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
// Initialization relies on the existing owner-private Sites access boundary.
// Once configured, rotation always requires the current PIN.
export async function GET(){try{return Response.json(await deletionSecurityStatus(),{headers});}catch{return Response.json({error:'Não foi possível consultar a segurança.'},{status:503,headers});}}
export async function POST(request:Request){
  const origin=request.headers.get('origin');
  if(!origin||origin!==new URL(request.url).origin)return Response.json({error:'Origem não permitida.'},{status:403,headers});
  try{
    const body=await request.json() as {newPin?:unknown;currentPin?:unknown;confirmation?:unknown};
    if(body.newPin!==body.confirmation)throw new PinError('A confirmação do PIN não confere.');
    await configureDeletionPin(body.newPin,body.currentPin);
    return Response.json(await deletionSecurityStatus(),{headers});
  }catch(e){return Response.json({error:e instanceof PinError?e.message:'Não foi possível salvar o PIN.'},{status:e instanceof PinError?e.status:503,headers});}
}
