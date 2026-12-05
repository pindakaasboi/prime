// Six skills for the hexagon. Every activity counts towards one of them.
import type { Entry } from './data';
import { xpOf } from './xp';

export type Skill = 'fitness' | 'school' | 'social' | 'relationships' | 'focus' | 'mind';

// Clockwise from the top of the hexagon.
export const SKILLS: { id: Skill; label: string; hint: string }[] = [
  { id: 'fitness', label: 'Fitness', hint: 'Move your body: training, sport, a walk.' },
  { id: 'school', label: 'School', hint: 'Homework, studying, study-plan steps.' },
  { id: 'focus', label: 'Focus', hint: 'Focus sessions and getting tasks done.' },
  { id: 'mind', label: 'Mind', hint: 'Writing, reading, a clear head, not scrolling.' },
  { id: 'relationships', label: 'Relationships', hint: 'Friends and family: time, calls, real attention.' },
  { id: 'social', label: 'Social', hint: 'New people, groups, practice, daily challenges.' },
];

/** One-tap logs for things Prime can't see by itself. */
export const QUICK_LOGS: { skill: Skill; label: string; xp: number }[] = [
  { skill: 'fitness', label: 'Workout', xp: 25 },
  { skill: 'fitness', label: 'Sport practice', xp: 25 },
  { skill: 'fitness', label: 'Walk, run or bike ride', xp: 15 },
  { skill: 'relationships', label: 'Quality time with family', xp: 20 },
  { skill: 'relationships', label: 'Called or met a friend', xp: 20 },
  { skill: 'relationships', label: 'Helped someone', xp: 15 },
  { skill: 'mind', label: 'Read a book', xp: 15 },
  { skill: 'mind', label: 'Journaled', xp: 10 },
  { skill: 'mind', label: 'Day without TikTok', xp: 20 },
  { skill: 'school', label: 'Did homework', xp: 15 },
  { skill: 'social', label: 'Talked to someone new', xp: 20 },
  { skill: 'focus', label: 'Finished something big', xp: 25 },
];

const BODY = /squat|stretch|push-?up|water|outside|fresh air|breath|walk|run\b|face|move|jump|plank|sport|gym/i;
const PEOPLE = /text |message|call |someone|friend|family|mom|dad|brother|sister|thank|compliment/i;
const HEAD = /write down|journal|notes|list|plan|three things|draw|song|music|read a|window|breaths|instrument/i;

/** For 2-minute tasks that came without a skill (hand-made list, or older entries). */
export function guessSkill(text: string): Skill {
  if (BODY.test(text)) return 'fitness';
  if (PEOPLE.test(text)) return 'relationships';
  if (HEAD.test(text)) return 'mind';
  return 'focus';
}

export function skillOf(e: Entry): Skill {
  if (e.skill) return e.skill;
  if (e.kind === 'focus' || e.kind === 'task') return 'focus';
  if (e.kind === 'social') return 'social';
  return guessSkill(e.label);
}

const WINDOW_DAYS = 30;

/**
 * Score 0-100 per skill from the last 30 days. Recent days count fully, a month ago half.
 * About 150 XP in a month gets you to ~63, and it gets harder towards 100.
 */
export function skillScores(log: Entry[], now = Date.now()): Record<Skill, number> {
  const xp = Object.fromEntries(SKILLS.map((s) => [s.id, 0])) as Record<Skill, number>;
  for (const e of log) {
    const ageDays = (now - e.at) / 864e5;
    if (ageDays < 0 || ageDays > WINDOW_DAYS) continue;
    xp[skillOf(e)] += xpOf(e) * (1 - (ageDays / WINDOW_DAYS) * 0.5);
  }
  return Object.fromEntries(
    SKILLS.map((s) => [s.id, Math.round(100 * (1 - Math.exp(-xp[s.id] / 150)))]),
  ) as Record<Skill, number>;
}
