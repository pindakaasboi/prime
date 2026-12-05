// The prompts behind Prime's AI features.
import { askJSON, hasKey } from './gemini';
import { noteTitle, readLog, readNotes, readTasks } from './data';
import { dayKey, entriesOn } from './activity';
import { read, write } from './storage';
import { pickTask } from './tasks';
import { guessSkill, type Skill } from './skills';

const BREAK_THEMES = [
  'the tiniest first move on one of their open tasks (name the task)',
  'the tiniest first move on one of their open tasks (name the task)',
  'body and energy: move, stretch, water, fresh air',
  'their space: tidy or reset one small area',
  'people: a small kind or social action, like a message to someone',
  'mind: write something down, plan, or clear their head',
  'make something: draw, write, build, or play an instrument for 2 minutes',
  'tomorrow: prepare one thing so tomorrow is easier',
];

export type QuickTask = { task: string; why: string; ai: boolean; error?: string; skill: Skill };

function context() {
  const now = new Date();
  const open = readTasks()
    .filter((t) => !t.done)
    .slice(0, 10)
    .map((t) => t.title);
  const today = entriesOn(readLog(), dayKey(now)).map((e) => e.label);
  const notes = readNotes()
    .slice(0, 5)
    .map(noteTitle);
  return [
    `It is ${now.toLocaleDateString('en-GB', { weekday: 'long' })}, ${now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}.`,
    open.length ? `Their open tasks: ${open.join('; ')}.` : 'They have no tasks written down.',
    today.length ? `Already done today: ${today.join('; ')}.` : 'Nothing done yet today.',
    notes.length ? `Recent note titles: ${notes.join('; ')}.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** A 2-minute task instead of scrolling. Falls back to the offline list when AI is unavailable. */
export async function quickTask(previous?: string): Promise<QuickTask> {
  const offline = (error?: string): QuickTask => {
    const task = pickTask(previous);
    return { task, why: '', ai: false, error, skill: guessSkill(task) };
  };
  if (!hasKey()) return offline();

  // Half the time: one from the hand-made list. Keeps it varied and fast.
  if (Math.random() < 0.5) return offline();

  const recent = read<string[]>('recentBreaks', []);
  const theme = BREAK_THEMES[Math.floor(Math.random() * BREAK_THEMES.length)];
  try {
    const res = await askJSON<{ task: string; why: string; skill: Skill }>(
      `They just pressed "I'm about to scroll". Give them ONE thing to do instead, right now, that takes about 2 minutes.
Theme for this one: ${theme}.
Rules:
- Concrete and physical where possible. Something they can start in 10 seconds.
- Stick to the theme. Only use their open tasks if the theme is about tasks.
- Late evening (after 22:00): prefer winding down, prepping for tomorrow, or getting off the phone.
- Max 25 words. Talk to them as "you".
- "why": one short sentence on why this beats scrolling right now. Max 14 words.
- "skill": which life area this grows: fitness, school, focus, mind, relationships or social.
- Do not repeat these recent suggestions: ${recent.join(' | ') || 'none'}.

${context()}`,
      {
        type: 'object',
        properties: {
          task: { type: 'string' },
          why: { type: 'string' },
          skill: { type: 'string', enum: ['fitness', 'school', 'focus', 'mind', 'relationships', 'social'] },
        },
        required: ['task', 'why', 'skill'],
      },
    );
    write('recentBreaks', [res.task, ...recent].slice(0, 6));
    return { ...res, ai: true };
  } catch (err) {
    return offline(err instanceof Error ? err.message : undefined);
  }
}

/** Split a task into small first steps. */
export async function breakDown(task: string): Promise<string[]> {
  const res = await askJSON<{ steps: string[] }>(
    `Break this task into 3 to 6 small, concrete steps, in order.
The first step must take under 5 minutes and be impossible to fail.
Each step max 12 words, start with a verb. No numbering.

TASK: ${task}`,
    { type: 'object', properties: { steps: { type: 'array', items: { type: 'string' } } }, required: ['steps'] },
    { temperature: 0.4 },
  );
  return res.steps.slice(0, 6);
}
