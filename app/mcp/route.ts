import {isBackupOwner,sameOrigin,createBackup,confirmBackup,backupStatus,recordBackupSchedule} from '../../lib/backups';
export const dynamic='force-dynamic';
const tools=[
 {name:'ritclean_backup_export',description:'Prepare an incremental client archive (formatVersion=2): client name, package, current/completed/planned stages, promises, briefings and attachments. Excludes timers, metrics and employee logs. Returns secret downloadToken, downloadUrl and syncUrl. Follow /api/backups/runbook to copy individual folders and checkpoint/finish; no ZIPs. Owner-only.',inputSchema:{type:'object',properties:{},additionalProperties:false}},
 {name:'ritclean_backup_confirm',description:'Legacy ZIP confirmation only. For formatVersion=2 client folders use checkpoint/finish at syncUrl from export, following /api/backups/runbook.',inputSchema:{type:'object',properties:{runId:{type:'string'},folderId:{type:'string'},snapshotSha256:{type:'string'},archiveSha256:{type:'string'},archiveMd5:{type:'string'},archiveBytes:{type:'integer'},fileCount:{type:'integer'},restoreTestPassed:{type:'boolean'},driveFiles:{type:'array',items:{type:'object',properties:{id:{type:'string'},name:{type:'string'}},required:['id','name']}}},required:['runId','folderId','snapshotSha256','archiveSha256','archiveMd5','archiveBytes','fileCount','restoreTestPassed','driveFiles'],additionalProperties:false}},
 {name:'ritclean_backup_status',description:'Read the configured backup destination, last verified backup and recorded schedule. Owner-only.',inputSchema:{type:'object',properties:{},additionalProperties:false}},
 {name:'ritclean_backup_schedule',description:'Record the ID and state of an already-created Sites automation; this does not create or enable a schedule itself.',inputSchema:{type:'object',properties:{id:{type:'string'},enabled:{type:'boolean'}},required:['id','enabled'],additionalProperties:false}},
];
export async function POST(r:Request){
 let id:unknown=null;
 try{sameOrigin(r);const b=await r.json() as {id?:unknown;method:string;params?:{name:string;arguments:Record<string,unknown>}};id=b.id??null;
  let result:unknown;
  if(b.method==='server/discover')result={supportedVersions:['2026-07-28'],capabilities:{tools:{}}};
  else if(b.method==='initialize')result={protocolVersion:'2026-07-28',capabilities:{tools:{}},serverInfo:{name:'RitClean backups',version:'1.0.0'}};
  else if(b.method==='tools/list')result={tools};
  else if(b.method==='notifications/initialized')return new Response(null,{status:202});
  else if(b.method==='tools/call'){
   if(!isBackupOwner(r))throw new Error('Somente a conta proprietária pode executar o backup automático.');
   const args=b.params?.arguments??{},name=b.params?.name;
   const output=name==='ritclean_backup_export'?await createBackup(r):name==='ritclean_backup_confirm'?await confirmBackup(args):name==='ritclean_backup_status'?await backupStatus():name==='ritclean_backup_schedule'?await recordBackupSchedule(args):null;
   if(output===null)throw new Error('Ferramenta desconhecida.');result={content:[{type:'text',text:JSON.stringify(output)}],structuredContent:output,isError:false};
  }else return Response.json({jsonrpc:'2.0',id,error:{code:-32601,message:'Método não encontrado.'}});
  return Response.json({jsonrpc:'2.0',id,result},{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return Response.json({jsonrpc:'2.0',id,result:{content:[{type:'text',text:e instanceof Error?e.message:'Falha no backup.'}],isError:true}},{headers:{'Cache-Control':'private, no-store'}});}
}
