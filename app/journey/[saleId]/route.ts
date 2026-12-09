import {AuthError, requireAuth} from '../../../lib/auth';
import {readBusiness} from '../../../lib/business-store';
import {withJourneyLinks} from '../../../lib/journey-bridge';
export const dynamic='force-dynamic';
export async function GET(request:Request,{params}:{params:Promise<{saleId:string}>}){
 try{
  await requireAuth(request);
 }catch(e){
  if(e instanceof AuthError)return new Response(e.message,{status:e.status});
  return new Response('Faça login para continuar.',{status:401});
 }
 const {saleId}=await params;
 const {data}=await readBusiness('commercial');
 const sale=data.sales.find(s=>s.id===saleId);
 if(!sale)return new Response('Cliente não encontrado.',{status:404});
 const linked=await withJourneyLinks({sales:[sale]});
 const url=linked.sales[0].journeyUrl;
 if(!url||!/^https:\/\//.test(url))return new Response('A conexão com a Journey está pendente. Entre em contato com a gestão.',{status:503});
 return new Response(null,{status:302,headers:{Location:url,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
}
