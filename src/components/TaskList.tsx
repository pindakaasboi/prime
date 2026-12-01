import { useState } from 'preact/hooks';
import { useStored } from '../lib/storage';
import { addTask, removeTask, setTaskDone, type Task } from '../lib/data';
import { dayKey } from '../lib/activity';
import { focusOn } from '../lib/focus';

function dueLabel(due: string, today: string) {
  if (due < today) return { text: 'overdue', late: true };
  if (due === today) return { text: 'today', late: false };
  const d = new Date(due + 'T12:00');
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (due === dayKey(tomorrow)) return { text: 'tomorrow', late: false };
  return { text: d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }), late: false };
}

export function TaskList() {
  const [tasks] = useStored<Task[]>('tasks', []);
  const [draft, setDraft] = useState('');
  const today = dayKey(new Date());

  // Dated tasks first (soonest on top), then the rest in the order they were added.
  const open = tasks
    .filter((t) => !t.done)
    .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.createdAt - b.createdAt);
  const doneToday = tasks.filter((t) => t.done && t.doneAt && dayKey(t.doneAt) === today);
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrow = dayKey(tomorrowDate);
  const [showLater, setShowLater] = useState(false);
  const later = open.filter((t) => t.due && t.due > tomorrow);
  const visible = showLater ? open : open.filter((t) => !t.due || t.due <= tomorrow);

  function submit(e: Event) {
    e.preventDefault();
    addTask(draft);
    setDraft('');
  }

  return (
    <section class="section">
      <h2>To do</h2>
      <form class="add-task" onSubmit={submit}>
        <label class="field">
          <span class="sr-only">New task</span>
          <input
            type="text"
            value={draft}
            placeholder="Add a task"
            enterkeyhint="done"
            onInput={(e) => setDraft((e.target as HTMLInputElement).value)}
          />
        </label>
        <button type="submit" class="btn ghost" disabled={!draft.trim()}>
          Add
        </button>
      </form>

      {open.length + doneToday.length > 0 && (
        <ul class="list tasks">
          {visible.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                class="check"
                role="checkbox"
                aria-checked="false"
                aria-label={`Mark "${t.title}" as done`}
                onClick={() => setTaskDone(t.id, true)}
              />
              <span class="task-title">
                {t.title}
                {t.due && (
                  <span class={dueLabel(t.due, today).late ? "task-due late" : "task-due"}>
                    {dueLabel(t.due, today).text}
                  </span>
                )}
              </span>
              <a href="#/focus" class="task-action" onClick={() => focusOn(t)}>
                Focus
              </a>
            </li>
          ))}
          {doneToday.map((t) => (
            <li key={t.id} class="done">
              <button
                type="button"
                class="check on"
                role="checkbox"
                aria-checked="true"
                aria-label={`Mark "${t.title}" as not done`}
                onClick={() => setTaskDone(t.id, false)}
              />
              <span class="task-title">{t.title}</span>
              <button type="button" class="task-action" onClick={() => removeTask(t.id)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {later.length > 0 && (
        <button type="button" class="link" onClick={() => setShowLater(!showLater)}>
          {showLater ? "Hide later tasks" : `Show ${later.length} later`}
        </button>
      )}
    </section>
  );
}
