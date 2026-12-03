import {backupDownload,backupHeaders} from '../../../../lib/backups';
export const dynamic='force-dynamic';
export async function GET(r:Request){try{return await backupDownload(r);}catch(e){return Response.json({error:e instanceof Error?e.message:'Cópia indisponível.'},{status:403,headers:backupHeaders});}}
