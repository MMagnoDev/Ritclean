import { AuthError, requireCeo } from '../../../lib/auth';
import { isBackupOwner } from '../../../lib/backups';
import { configureDeletionPin, deletionSecurityStatus, PinError } from '../../../lib/deletion-security';
import { checkRateLimit, clientIp } from '../../../lib/rate-limit';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
export async function GET(request:Request){
  try{
    if(!isBackupOwner(request))await requireCeo(request);
    return Response.json(await deletionSecurityStatus(),{headers});
  }catch(e){
    if(e instanceof AuthError)return Response.json({error:e.message},{status:e.status,headers});
    return Response.json({error:'Não foi possível consultar a segurança.'},{status:503,headers});
  }
}
export async function POST(request:Request){
  const origin=request.headers.get('origin');
  if(!origin||origin!==new URL(request.url).origin)return Response.json({error:'Origem não permitida.'},{status:403,headers});
  try{
    if(!isBackupOwner(request))await requireCeo(request);
    const limit=checkRateLimit(`deletion-pin:${clientIp(request)}`,8,15*60*1000);
    if(!limit.allowed)return Response.json({error:`Muitas tentativas. Aguarde ${limit.retryAfterSeconds}s.`},{status:429,headers});
    const body=await request.json() as {newPin?:unknown;currentPin?:unknown;confirmation?:unknown};
    if(body.newPin!==body.confirmation)throw new PinError('A confirmação do PIN não confere.');
    await configureDeletionPin(body.newPin,body.currentPin);
    return Response.json(await deletionSecurityStatus(),{headers});
  }catch(e){
    if(e instanceof AuthError)return Response.json({error:e.message},{status:e.status,headers});
    return Response.json({error:e instanceof PinError?e.message:'Não foi possível salvar o PIN.'},{status:e instanceof PinError?e.status:503,headers});
  }
}
