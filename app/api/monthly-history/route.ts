import {isAuthorizedManager} from '../../../lib/auth';
import {requireLeader} from '../../../lib/leadership';
import {listMonthSnapshots,getMonthSnapshot} from '../../../lib/monthly-history-store';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
export async function GET(r:Request){
 try{if(!(await isAuthorizedManager(r)))await requireLeader(r);}catch{return Response.json({error:'Acesso de liderança necessário.'},{status:403,headers});}
 try{const q=new URL(r.url).searchParams,month=q.get('month');const result=month?await getMonthSnapshot(month):await listMonthSnapshots(q.get('cursor')??undefined);return Response.json(result??{error:'Nenhum fechamento salvo para este mês.'},{status:result?200:404,headers});}
 catch(e){return Response.json({error:e instanceof Error?e.message:'Falha ao consultar o histórico.'},{status:400,headers});}
}
