import type { Activity } from './model';

// Sorting is presentation-only; keep the saved agenda and existing tie order.
export function activityPriority(a: Activity): number {
  return a.urgent ? 2 : a.priority === 'high' ? 1 : 0;
}

export function compareActivityPriority(a: Activity, b: Activity): number {
  return activityPriority(b) - activityPriority(a);
}

export function compareDayCards(a: Activity, b: Activity): number {
  const orderDiff = (a.dayOrder ?? Number.MAX_SAFE_INTEGER) - (b.dayOrder ?? Number.MAX_SAFE_INTEGER);
  return orderDiff || compareActivityPriority(a, b);
}

export function projectPriority(projectId: string, activities: Activity[]): number {
  return activities.reduce((rank, a) => a.projectId === projectId && !a.deleted &&
    a.status !== 'approved' && a.status !== 'archived'
    ? Math.max(rank, activityPriority(a)) : rank, 0);
}
