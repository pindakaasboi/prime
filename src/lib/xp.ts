// XP and levels.
import type { Entry } from './data';

export const XP_RULES = {
  focusPerMinute: 1, // 25 min session = 25 XP
  break: 10, // did the 2-minute task instead of scrolling
  task: 5, // checked off a task
  challenge: 30, // daily social challenge
  challengeEasier: 20, // the "too much" version
  practiceBase: 10, // + the feedback score (1-10)
  streakPerDay: 5, // first thing each day: 5 XP per streak day...
  streakMax: 50, // ...up to 50
};

/** Total XP needed to reach a level. Level 1 = 0, 2 = 100, 3 = 300, 4 = 600, 5 = 1000 ... */
export function threshold(level: number) {
  return 50 * level * (level - 1);
}

export function levelOf(xp: number) {
  let level = 1;
  while (xp >= threshold(level + 1)) level++;
  const start = threshold(level);
  const next = threshold(level + 1);
  return { level, into: xp - start, need: next - start, toNext: next - xp };
}

/** XP of an entry. Entries from before the XP system get a default. */
export function xpOf(e: Entry) {
  if (typeof e.xp === 'number') return e.xp;
  if (e.kind === 'focus') return (e.minutes ?? 0) * XP_RULES.focusPerMinute;
  if (e.kind === 'break') return XP_RULES.break;
  if (e.kind === 'task') return XP_RULES.task;
  return 25;
}

export function streakBonus(newStreak: number) {
  return Math.min(newStreak * XP_RULES.streakPerDay, XP_RULES.streakMax);
}
