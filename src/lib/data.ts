// App data: activity log + tasks.
// localStorage is always the local view the UI renders from. When signed in,
// every change is also written to Firestore, and Firestore snapshots flow back into localStorage.
import { read, write } from './storage';
import { streakOf } from './activity';
import { XP_RULES, levelOf, streakBonus, xpOf } from './xp';
import type { SchoolItem } from './school';
import type { Skill } from './skills';

export type Kind = 'focus' | 'break' | 'social' | 'task' | 'log';
export type Entry = {
  id: string;
  at: number;
  kind: Kind;
  label: string;
  minutes?: number;
  xp?: number;
  skill?: Skill; // which side of the hexagon it grows
};
export type Task = {
  id: string;
  title: string;
  done: boolean;
  createdAt: number;
  doneAt?: number;
  xpGiven?: boolean; // XP only once, even if checked and unchecked
  due?: string; // YYYY-MM-DD, for homework and study-plan steps
  sourceId?: string; // where it came from (Magister item or study plan)
};

export type Note = { id: string; body: string; createdAt: number; updatedAt: number };

export type Remote = {
  putEntry(e: Entry): void;
  putTask(t: Task): void;
  deleteTask(id: string): void;
  putNote(n: Note): void;
  deleteNote(id: string): void;
  addXp(amount: number): void;
  putSchool(i: SchoolItem): void;
  deleteSchool(id: string): void;
};

const MAX_LOCAL = 1000;
let remote: Remote | null = null;

export function getRemote() {
  return remote;
}

export function setRemote(r: Remote | null) {
  remote = r;
}

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** Older (phase 1) entries were stored without an id. */
export function readLog(): Entry[] {
  return read<Entry[]>('log', []).map((e) => (e.id ? e : { ...e, id: 'e' + e.at }));
}

export function readTasks(): Task[] {
  return read<Task[]>('tasks', []);
}

/** Total XP on this device. Before the XP counter existed, it is rebuilt from the log. */
export function readXp(): number {
  const stored = read<number | null>('xp', null);
  return stored ?? readLog().reduce((sum, e) => sum + xpOf(e), 0);
}

export type Toast = { id: number; text: string; sub?: string };

/** Log an activity and give its XP (+ streak bonus for the first thing of the day). */
export function addEntry(entry: Omit<Entry, 'id' | 'at' | 'xp'> & { xp: number }) {
  const log = readLog();
  const before = readXp(); // read before the log changes, or a missing counter counts this entry twice
  const streak = streakOf(log);
  const bonus = streak.doneToday ? 0 : streakBonus(streak.current + 1);
  const e: Entry = { ...entry, xp: entry.xp + bonus, id: newId(), at: Date.now() };
  write('log', [...log, e].slice(-MAX_LOCAL));
  remote?.putEntry(e);

  const after = before + e.xp!;
  write('xp', after);
  remote?.addXp(e.xp!);

  const oldLevel = levelOf(before).level;
  const newLevel = levelOf(after).level;
  write<Toast>('toast', {
    id: Date.now(),
    text: newLevel > oldLevel ? `Level ${newLevel}` : `+${e.xp} XP`,
    sub:
      newLevel > oldLevel
        ? `+${e.xp} XP. You levelled up.`
        : bonus
          ? `Includes +${bonus} for your ${streak.current + 1}-day streak`
          : undefined,
  });
}

export function addTask(title: string, opts: { due?: string; sourceId?: string } = {}) {
  const t: Task = { id: newId(), title: title.trim(), done: false, createdAt: Date.now(), ...opts };
  if (!t.title) return;
  write('tasks', [...readTasks(), t]);
  remote?.putTask(t);
}

export function setTaskDone(id: string, done: boolean) {
  let changed: Task | undefined;
  let reward: Task | undefined;
  const tasks = readTasks().map((t) => {
    if (t.id !== id) return t;
    if (done && !t.xpGiven) reward = t;
    changed = done
      ? { ...t, done, doneAt: Date.now(), xpGiven: true }
      : { ...t, done, doneAt: undefined };
    return changed;
  });
  write('tasks', tasks);
  if (changed) remote?.putTask(changed);
  if (reward)
    addEntry({ kind: 'task', label: reward.title, xp: XP_RULES.task, skill: reward.sourceId ? 'school' : 'focus' });
}

export function readNotes(): Note[] {
  return read<Note[]>('notes', []);
}

export function noteTitle(n: Note) {
  return n.body.trim().split('\n')[0].slice(0, 80) || 'New note';
}

export function createNote(body = ''): Note {
  const now = Date.now();
  const n: Note = { id: newId(), body, createdAt: now, updatedAt: now };
  write('notes', [n, ...readNotes()]);
  remote?.putNote(n);
  return n;
}

export function saveNote(id: string, body: string) {
  let changed: Note | undefined;
  const notes = readNotes().map((n) => {
    if (n.id !== id || n.body === body) return n;
    changed = { ...n, body, updatedAt: Date.now() };
    return changed;
  });
  if (!changed) return;
  write('notes', notes);
  remote?.putNote(changed);
}

export function deleteNote(id: string) {
  write(
    'notes',
    readNotes().filter((n) => n.id !== id),
  );
  remote?.deleteNote(id);
}

export function removeTask(id: string) {
  write(
    'tasks',
    readTasks().filter((t) => t.id !== id),
  );
  remote?.deleteTask(id);
}
