import {syncBackup,backupHeaders} from '../../../../lib/backups';
export const dynamic='force-dynamic';
export async function POST(r:Request){try{return Response.json(await syncBackup(r,await r.json() as Record<string,unknown>),{headers:backupHeaders});}catch(e){return Response.json({error:e instanceof Error?e.message:'Falha na sincronização.'},{status:400,headers:backupHeaders});}}
