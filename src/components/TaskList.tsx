import { useState } from 'preact/hooks';
import { useStored } from '../lib/storage';
import { addTask, removeTask, setTaskDone, type Task } from '../lib/data';
import { dayKey } from '../lib/activity';
import { focusOn } from '../lib/focus';

export function TaskList() {
  const [tasks] = useStored<Task[]>('tasks', []);
  const [draft, setDraft] = useState('');
  const today = dayKey(new Date());

  const open = tasks.filter((t) => !t.done);
  const doneToday = tasks.filter((t) => t.done && t.doneAt && dayKey(t.doneAt) === today);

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
          {open.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                class="check"
                role="checkbox"
                aria-checked="false"
                aria-label={`Mark "${t.title}" as done`}
                onClick={() => setTaskDone(t.id, true)}
              />
              <span class="task-title">{t.title}</span>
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
    </section>
  );
}
