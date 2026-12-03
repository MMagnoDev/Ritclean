import { readFileSync } from 'node:fs';
import path from 'node:path';

export const dynamic = 'force-dynamic';

export async function GET() {
  const root = process.cwd();
  const builder = readFileSync(path.join(root, 'scripts', 'configuration_backup.py'), 'utf8');
  const instructions = readFileSync(path.join(root, 'docs', 'configuration-backup-runbook.md'), 'utf8');
  return Response.json(
    { version: 1, instructions, builderScript: builder },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
