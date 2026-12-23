export type WorkspaceSafetyActivity = {
  deleted?: unknown;
};

export type WorkspaceSafetySnapshot = {
  projects?: ReadonlyArray<unknown>;
  activities?: ReadonlyArray<WorkspaceSafetyActivity>;
};

const MIN_PROJECTS_FOR_GUARD = 20;
const MIN_PROJECT_RETENTION = 0.8;
const MIN_ACTIVE_ACTIVITIES_FOR_GUARD = 20;
const MIN_ACTIVE_ACTIVITY_RETENTION = 0.75;
const MIN_TOTAL_ACTIVITIES_FOR_GUARD = 50;
const MIN_TOTAL_ACTIVITY_RETENTION = 0.75;

/**
 * Blocks accidental mass wipes or stale rollbacks before writing to workspace_parts.
 */
export function assertSafeWorkspaceWrite(
  previous: WorkspaceSafetySnapshot | null | undefined,
  next: WorkspaceSafetySnapshot,
): void {
  if (!previous) return;

  const prevProjects = previous.projects?.length ?? 0;
  const nextProjects = next.projects?.length ?? 0;
  if (prevProjects >= MIN_PROJECTS_FOR_GUARD) {
    const minProjects = Math.floor(prevProjects * MIN_PROJECT_RETENTION);
    if (nextProjects < minProjects) {
      throw new Error(
        `Gravação bloqueada por segurança: redução brusca de projetos (${prevProjects} -> ${nextProjects}).`,
      );
    }
  }

  const prevActivities = previous.activities ?? [];
  const nextActivities = next.activities ?? [];

  const prevActive = prevActivities.filter((a) => !a.deleted).length;
  const nextActive = nextActivities.filter((a) => !a.deleted).length;
  if (prevActive >= MIN_ACTIVE_ACTIVITIES_FOR_GUARD) {
    const minActive = Math.floor(prevActive * MIN_ACTIVE_ACTIVITY_RETENTION);
    if (nextActive < minActive) {
      throw new Error(
        `Gravação bloqueada por segurança: redução brusca de atividades ativas (${prevActive} -> ${nextActive}).`,
      );
    }
  }

  const prevTotal = prevActivities.length;
  const nextTotal = nextActivities.length;
  if (prevTotal >= MIN_TOTAL_ACTIVITIES_FOR_GUARD) {
    const minTotal = Math.floor(prevTotal * MIN_TOTAL_ACTIVITY_RETENTION);
    if (nextTotal < minTotal) {
      throw new Error(
        `Gravação bloqueada por segurança: redução brusca do total de atividades (${prevTotal} -> ${nextTotal}).`,
      );
    }
  }
}

export function hourlyArchiveId(now: Date = new Date()): string {
  return `hourly:${now.toISOString().slice(0, 13)}`;
}
