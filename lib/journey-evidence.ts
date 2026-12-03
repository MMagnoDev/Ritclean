import {dateKey, metricLogs, shiftDate, type Workspace} from './model.ts';

type Interval = [number, number];
export function journeyEvidence(w: Workspace, owner: string, stage = 'all', now = Date.now(), activityIds?:Set<string>) {
  const elapsed = new Map<string, number>();
  const workedDays = new Set<string>();
  const intervals: Interval[] = [], correctionIntervals: Interval[] = [];
  const correction = new Map<string, number>();
  const allowed = new Set(w.activities.filter(a => !a.deleted && (stage === 'all' || a.stage === Number(stage))).map(a => a.id));
  const add = (start: number, end: number, isCorrection: boolean) => {
    end = Math.min(now, end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return;
    workedDays.add(dateKey(new Date(start)));
    (isCorrection ? correctionIntervals : intervals).push([start, end]);
  };
  for (const a of w.activities) {
    if (!allowed.has(a.id)) continue;
    for (const log of metricLogs(a)) {
      if ((log.ownerId ?? a.ownerId) !== owner || log.minutes <= 0) continue;
      const end = Date.parse(log.at);
      if (log.note === 'Cronômetro') add(end - log.minutes * 60000, end, !!a.correction);
      else if (log.metricsRetained && end <= now) {
        const day = dateKey(new Date(end));
        workedDays.add(day);
        const totals = a.correction ? correction : elapsed;
        totals.set(day, (totals.get(day) ?? 0) + log.minutes);
      }
    }
    if (a.ownerId === owner && a.timer) {
      const start = Date.parse(a.timer.at);
      add(start, dateKey(new Date(start)) === dateKey(new Date(now)) ? now : start, !!a.correction);
    }
  }
  for (const session of w.workDays ?? []) {
    if (session.ownerId !== owner) continue;
    for (const s of session.segments) {
      if (s.kind !== 'activity' || (activityIds && !activityIds.has(s.activityId ?? '')) || (stage !== 'all' && !allowed.has(s.activityId ?? ''))) continue;
      const start = Date.parse(s.startedAt);
      const end = s.endedAt ?? session.endedAt;
      add(start, end ? Date.parse(end) : session.day === dateKey(new Date(now)) ? now : start, !!s.correction);
    }
  }
  function accumulate(source: Interval[], totals: Map<string, number>) {
    // Timer logs and journey segments often describe the same interval.
    const merged: Interval[] = [];
    for (const interval of source.sort((a,b) => a[0]-b[0])) {
      const last = merged.at(-1);
      if (last && interval[0] <= last[1]) last[1] = Math.max(last[1], interval[1]);
      else merged.push([...interval]);
    }
    for (const [start, end] of merged) {
      let cursor = start;
      while (cursor < end) {
        const day = dateKey(new Date(cursor));
        const until = Math.min(end, Date.parse(shiftDate(day,1)+'T00:00:00-03:00'));
        totals.set(day, (totals.get(day) ?? 0) + (until-cursor)/60000);
        workedDays.add(day);
        cursor = until;
      }
    }
  }
  accumulate(intervals, elapsed);
  accumulate(correctionIntervals, correction);
  return {elapsed, correction, workedDays};
}
