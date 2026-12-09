import {getAuthUser,isManager} from '../../../lib/auth';
import {readWorkspace} from '../../../lib/workspace-store';
import {authorizePersonPin,pinPeople} from '../../../lib/employee-pins';
import {PinError} from '../../../lib/deletion-security';
import {validDate,isLeader,isHolding,weekStart,shiftDate} from '../../../lib/model';
import {dayReview} from '../../../lib/day-review';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
export async function POST(request: Request) {
  try {
    if(request.headers.get('origin') && request.headers.get('origin')!==new URL(request.url).origin) throw new PinError('Origem não permitida.',403);
    const body=await request.json() as Record<string,unknown>, week=weekStart(validDate(body.week));
    const {workspace:w}=await readWorkspace();
    const p=w.people.find(p=>p.id===body.ownerId);
    if(!p||isLeader(p)||isHolding(p))throw new PinError('Selecione um colaborador da produção.',403);
    const user=await getAuthUser(request);
    const userName=user?.name.trim().toLowerCase()??'';
    const targetName=p.name.trim().toLowerCase();
    const selfAuthorized=!!user&&(isManager(user)||p.authUserId===user.id||targetName===userName||userName.startsWith(targetName+' '));
    if(!selfAuthorized){
      await authorizePersonPin(pinPeople(w).find(x=>x.sector==='design'&&x.id===p.id),p.name,body.pin);
    }
    return Response.json({days:Array.from({length:7},(_,i)=>dayReview(w,p.id,shiftDate(week,i)))},{headers});
  } catch(e) {return Response.json({error:e instanceof Error?e.message:'Falha ao consultar o fechamento.'},{headers,status:e instanceof PinError?e.status:400});}
}
