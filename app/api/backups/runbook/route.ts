import builder from '../../../../scripts/client_backup.py?raw';
import instructions from '../../../../docs/backup-runbook.md?raw';
export const dynamic='force-dynamic';
// Contains only the owner-approved workflow and source, never credentials/data.
export async function GET(){return Response.json({version:2,instructions,builderScript:builder},{headers:{'Cache-Control':'private, no-store'}});}
