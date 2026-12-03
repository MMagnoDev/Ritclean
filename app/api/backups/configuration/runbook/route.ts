import builder from '../../../../../scripts/configuration_backup.py?raw';
import instructions from '../../../../../docs/configuration-backup-runbook.md?raw';
export const dynamic='force-dynamic';
export async function GET(){return Response.json({version:1,instructions,builderScript:builder},{headers:{'Cache-Control':'private, no-store'}});}
