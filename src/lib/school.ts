// School items from Magister (sent by the "Prime for Magister" browser extension).
import { read, write } from './storage';
import { addTask, getRemote } from './data';
import { askJSON, hasKey } from './gemini';
import { dayKey } from './activity';

export type SchoolKind = 'test' | 'quiz' | 'oral' | 'homework';

export type SchoolItem = {
  id: string;
  kind: SchoolKind;
  subject: string;
  title: string;
  text: string;
  date: number; // start of the lesson, ms
  sort?: 'work' | 'bring' | 'info'; // homework only: real work, just bring something, or nothing to do
  short?: string; // short task title / thing to bring
  taskCreated?: boolean;
  planned?: boolean; // study plan made (tests)
};

/** What the extension sends. */
export type RawItem = {
  id: string;
  start: string;
  subject: string;
  title: string;
  infoType: number;
  text: string;
  done: boolean;
};

export const KIND_LABEL: Record<SchoolKind, string> = {
  test: 'Test',
  quiz: 'Quiz (SO)',
  oral: 'Oral',
  homework: 'Homework',
};

// Magister InfoType: 1 homework, 2 test, 3 exam, 4 written quiz (SO), 5 oral quiz.
function kindOf(infoType: number): SchoolKind {
  if (infoType === 2 || infoType === 3) return 'test';
  if (infoType === 4) return 'quiz';
  if (infoType === 5) return 'oral';
  return 'homework';
}

export function isTest(i: SchoolItem) {
  return i.kind !== 'homework';
}

export function readSchool(): SchoolItem[] {
  return read<SchoolItem[]>('school', []);
}

const BRING = /\b(neem|nemen|meenemen|meebrengen|mee\s*(nemen|brengen))\b|laptop|chromebook|gymspullen|gymkleding|sportkleding|rekenmachine|oplader|koptelefoon|oortjes|schrift mee|boek mee/i;
const WORK = /\b(leren|leer|lezen|lees|maken|maak|schrijf|schrijven|opdracht|oefen|afmaken|inleveren|bestudeer|samenvat|samenvatting|paragraaf|hoofdstuk|hst|blz|opgave|opg|woordjes|voorbereiden)\b|§/i;

/** Without AI: a simple rule. */
function sortByRule(text: string): Pick<SchoolItem, 'sort' | 'short'> {
  const t = text.trim();
  if (!t) return { sort: 'info', short: '' };
  if (BRING.test(t) && !WORK.test(t)) {
    // "Neem je laptop mee" -> "laptop", "Gymspullen meenemen" -> "Gymspullen"
    const thing = t
      .replace(/\b(neem|nemen|meenemen|meebrengen|mee|je|jouw|graag|allemaal|svp)\b/gi, ' ')
      .replace(/[.!]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return { sort: 'bring', short: (thing || t).slice(0, 60) };
  }
  if (WORK.test(t)) return { sort: 'work', short: t.slice(0, 70) };
  return { sort: t.length < 25 ? 'info' : 'work', short: t.slice(0, 70) };
}

/** Sort homework notes into real work / just bring something / info, in one AI call. */
async function sortHomework(items: SchoolItem[]) {
  const todo = items.filter((i) => i.kind === 'homework' && !i.sort);
  if (!todo.length) return;
  if (hasKey()) {
    try {
      const res = await askJSON<{ items: { id: string; sort: 'work' | 'bring' | 'info'; short: string }[] }>(
        `These are homework notes from a Dutch school agenda. Sort each one:
- "work": real homework that takes effort (learn, read, make exercises, write, hand something in).
- "bring": only bring something to class (laptop, book, gym clothes, calculator...).
- "info": no action needed.
"short": for work, a short task title (max 8 words) in the same language as the note, keep § and chapter numbers. For bring, just the thing(s) to bring. For info, empty.

${todo.map((i) => `id=${i.id} | ${i.subject} | ${i.text}`).join('\n')}`,
        {
          type: 'object',
          properties: {
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  sort: { type: 'string', enum: ['work', 'bring', 'info'] },
                  short: { type: 'string' },
                },
                required: ['id', 'sort', 'short'],
              },
            },
          },
          required: ['items'],
        },
        { temperature: 0.1 },
      );
      const byId = new Map(res.items.map((r) => [r.id, r]));
      for (const i of todo) {
        const r = byId.get(i.id);
        Object.assign(i, r ? { sort: r.sort, short: r.short } : sortByRule(i.text));
      }
      return;
    } catch {
      /* fall back to the rule below */
    }
  }
  for (const i of todo) Object.assign(i, sortByRule(i.text));
}

function save(items: SchoolItem[], removed: string[]) {
  write('school', items);
  const remote = getRemote();
  items.forEach((i) => remote?.putSchool(i));
  removed.forEach((id) => remote?.deleteSchool(id));
}

/** Called by the extension (via window.__primeImport). */
export async function importSchool(raw: RawItem[]) {
  const existing = new Map(readSchool().map((i) => [i.id, i]));
  const now = Date.now();
  const startOfToday = new Date(new Date().toDateString()).getTime();

  const fresh: SchoolItem[] = raw.map((r) => {
    const old = existing.get(r.id);
    const item: SchoolItem = {
      id: r.id,
      kind: kindOf(r.infoType),
      subject: r.subject,
      title: r.title,
      text: r.text,
      date: new Date(r.start).getTime(),
    };
    // Keep what we already worked out, unless the homework text changed.
    if (old && old.text === item.text) Object.assign(item, { sort: old.sort, short: old.short });
    if (old) Object.assign(item, { taskCreated: old.taskCreated, planned: old.planned });
    return item;
  });

  // Items in the synced window that Magister no longer has were cancelled or moved.
  const freshIds = new Set(fresh.map((i) => i.id));
  const kept = [...existing.values()].filter(
    (i) => !freshIds.has(i.id) && i.date < startOfToday && i.date > now - 14 * 864e5,
  );
  const removed = [...existing.values()].filter((i) => !freshIds.has(i.id) && !kept.includes(i)).map((i) => i.id);

  await sortHomework(fresh);

  let tasks = 0;
  for (const i of fresh) {
    if (i.kind === 'homework' && i.sort === 'work' && !i.taskCreated && i.date >= startOfToday) {
      addTask(`${i.subject}: ${i.short || i.text.slice(0, 60)}`, { due: dayKey(i.date), sourceId: i.id });
      i.taskCreated = true;
      tasks++;
    }
  }

  const all = [...kept, ...fresh].sort((a, b) => a.date - b.date);
  save(all, removed);
  write('schoolSyncedAt', now);

  return {
    tests: fresh.filter(isTest).length,
    tasks,
    bring: fresh.filter((i) => i.sort === 'bring').length,
    signedIn: !!read('account', null),
  };
}

export function markPlanned(id: string) {
  const items = readSchool().map((i) => (i.id === id ? { ...i, planned: true } : i));
  save(items, []);
}

/** Make a study plan for a test and add the steps as tasks with dates. */
export async function planTest(item: SchoolItem) {
  const today = new Date(new Date().toDateString());
  const testDay = new Date(new Date(item.date).toDateString());
  const daysLeft = Math.max(1, Math.round((testDay.getTime() - today.getTime()) / 864e5));

  const res = await askJSON<{ steps: { day: number; task: string }[] }>(
    `Make a short study plan for a ${KIND_LABEL[item.kind].toLowerCase()} for ${item.subject}.
What the agenda says: "${item.title}${item.text ? ' — ' + item.text : ''}" (Dutch school agenda).
There are ${daysLeft} day(s) until the test. Today is day 0, the test is on day ${daysLeft}.
Rules:
- 3 to 6 steps, spread over the days before the test (day 0 to day ${daysLeft - 1}). Do not plan on the test day.
- Each step takes 15-30 minutes and is concrete (e.g. "Read § 4.1 and 4.2", "Make flashcards for chapter 4 terms").
- The last step, the day before the test, is a quick review or practice test.
- "task": max 10 words, English, but keep school terms like § numbers and chapter names as written.`,
    {
      type: 'object',
      properties: {
        steps: {
          type: 'array',
          items: {
            type: 'object',
            properties: { day: { type: 'integer' }, task: { type: 'string' } },
            required: ['day', 'task'],
          },
        },
      },
      required: ['steps'],
    },
    { temperature: 0.4 },
  );

  for (const s of res.steps.slice(0, 6)) {
    const d = new Date(today);
    d.setDate(d.getDate() + Math.min(Math.max(0, s.day), daysLeft - 1));
    addTask(`${item.subject}: ${s.task}`, { due: dayKey(d), sourceId: `plan-${item.id}` });
  }
  markPlanned(item.id);
  return res.steps.length;
}
