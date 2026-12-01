import type { Entry } from './data';

export function dayKey(d: Date | number): string {
  const x = new Date(d);
  const m = String(x.getMonth() + 1).padStart(2, '0');
  const day = String(x.getDate()).padStart(2, '0');
  return `${x.getFullYear()}-${m}-${day}`;
}

export function entriesOn(log: Entry[], day: string) {
  return log.filter((e) => dayKey(e.at) === day);
}

function shift(day: Date, by: number) {
  const d = new Date(day);
  d.setDate(d.getDate() + by);
  return d;
}

/** Monday of the week the day falls in. */
function weekKey(day: Date) {
  return dayKey(shift(day, -((day.getDay() + 6) % 7)));
}

export type Streak = {
  current: number;
  best: number;
  doneToday: boolean;
  /** Missed days that a weekly freeze covered. */
  frozen: string[];
  freezeLeft: boolean;
};

/**
 * A day counts when it has at least one entry.
 * Once per week (Mon-Sun) one missed day is forgiven, as long as the next day is
 * active again, or the next day is today (you still have time to save it).
 */
export function streakOf(log: Entry[], now = new Date()): Streak {
  const days = new Set(log.map((e) => dayKey(e.at)));
  const today = dayKey(now);
  const doneToday = days.has(today);
  if (days.size === 0) return { current: 0, best: 0, doneToday, frozen: [], freezeLeft: true };

  const first = [...days].sort()[0];
  const usedWeeks = new Set<string>();
  const frozen: string[] = [];
  let run = 0;
  let best = 0;

  for (let d = new Date(first + 'T12:00'); dayKey(d) <= today; d = shift(d, 1)) {
    const k = dayKey(d);
    if (days.has(k)) {
      run++;
      best = Math.max(best, run);
      continue;
    }
    if (k === today) break; // today isn't over yet
    const next = dayKey(shift(d, 1));
    const week = weekKey(d);
    if (run > 0 && !usedWeeks.has(week) && (days.has(next) || next === today)) {
      usedWeeks.add(week);
      frozen.push(k);
      continue;
    }
    run = 0;
  }

  return { current: run, best, doneToday, frozen, freezeLeft: !usedWeeks.has(weekKey(now)) };
}
