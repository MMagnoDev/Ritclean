import {isAuthorizedManager} from '../../../lib/auth';
import {requireLeader,LeaderRequiredError} from '../../../lib/leadership';
import {PinError} from '../../../lib/deletion-security';
import {readWorkspace} from '../../../lib/workspace-store';
import {pinPeople,employeePinStatus,createEmployeePins} from '../../../lib/employee-pins';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
const failure=(e:unknown)=>Response.json({error:e instanceof PinError||e instanceof LeaderRequiredError?e.message:'Não foi possível gerenciar os PINs. Tente novamente.'},{status:e instanceof PinError||e instanceof LeaderRequiredError?e.status:503,headers});
export async function GET(r:Request){try{if(!(await isAuthorizedManager(r)))await requireLeader(r);return Response.json({people:await employeePinStatus(pinPeople((await readWorkspace()).workspace))},{headers});}catch(e){return failure(e);}}
export async function POST(r:Request){try{
 if(r.headers.get('origin')&&r.headers.get('origin')!==new URL(r.url).origin)throw new PinError('Origem não permitida.',403);
 if(!(await isAuthorizedManager(r)))await requireLeader(r);const b=await r.json() as {action?:string;key?:unknown;revision?:unknown};if(!['create-missing','reset'].includes(b.action??''))throw new PinError('Ação inválida.');
 const people=pinPeople((await readWorkspace()).workspace),created=await createEmployeePins(people,b.action==='reset'?{key:b.key,revision:b.revision}:undefined);
 return Response.json({created,people:await employeePinStatus(people)},{headers});
 }catch(e){return failure(e);}}
