export const PLAN_START = '2026-11-27';
export const DAILY_MINIMUM = 480;
const MAGNO_SCHEDULE_START = '2026-11-30';
export const MAGNO_DAILY_MINUTES = 300;

export function isWeekday(day: string) {
  const weekday = new Date(day + 'T12:00:00Z').getUTCDay();
  return weekday !== 0 && weekday !== 6;
}

export function minimumPlanMinutes(owner: string, day: string): number {
  if (owner !== 'magno' || day < MAGNO_SCHEDULE_START) return DAILY_MINIMUM;
  return isWeekday(day) ? MAGNO_DAILY_MINUTES : 0;
}

export function weekdayProductionTarget(owner: string, day: string) {
  if (owner === 'magno' && (day < PLAN_START || day >= MAGNO_SCHEDULE_START)) return MAGNO_DAILY_MINUTES;
  return DAILY_MINIMUM;
}

export function minimumWeeklyCapacity(owner?: string) {
  return (owner === 'magno' ? MAGNO_DAILY_MINUTES : DAILY_MINIMUM) * 5 / 60;
}
