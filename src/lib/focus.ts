import { read, write } from './storage';

export type Session = {
  task: string;
  taskId: string | null; // set when started from the task list
  minutes: number;
  endsAt: number | null; // set while running
  pausedLeft: number | null; // ms left while paused
  steps: { text: string; done: boolean }[]; // AI breakdown
};

export const IDLE: Session = { task: '', taskId: null, minutes: 25, endsAt: null, pausedLeft: null, steps: [] };

export function readSession(): Session {
  return { ...IDLE, ...read<Partial<Session>>('focus', {}) };
}

/** Prepare a focus session for a task, unless one is already running. */
export function focusOn(task: { id: string; title: string }) {
  const s = readSession();
  if (s.endsAt !== null || s.pausedLeft !== null) return;
  write<Session>('focus', { ...s, task: task.title, taskId: task.id, steps: [] });
}
