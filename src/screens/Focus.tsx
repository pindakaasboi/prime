import { useEffect, useState } from 'preact/hooks';
import { useStored } from '../lib/storage';
import { addEntry, setTaskDone, type Task } from '../lib/data';
import { IDLE, readSession, type Session } from '../lib/focus';
import { breakDown } from '../lib/coach';
import { XP_RULES } from '../lib/xp';
import { errorMessage, hasKey } from '../lib/gemini';
import { Segmented } from '../components/Segmented';

export function Focus() {
  const [stored, setS] = useStored<Session>('focus', IDLE);
  const s = { ...IDLE, ...stored };
  const [tasks] = useStored<Task[]>('tasks', []);
  const openTasks = tasks.filter((t) => !t.done);
  const [now, setNow] = useState(Date.now());
  const [finished, setFinished] = useState<Session | null>(null);
  const [splitting, setSplitting] = useState(false);
  const [splitError, setSplitError] = useState('');

  async function split() {
    setSplitting(true);
    setSplitError('');
    try {
      const steps = await breakDown(s.task);
      setS({ ...readSession(), steps: steps.map((text) => ({ text, done: false })) });
    } catch (err) {
      setSplitError(errorMessage(err));
    } finally {
      setSplitting(false);
    }
  }

  function toggleStep(i: number) {
    setS({ ...s, steps: s.steps.map((st, j) => (j === i ? { ...st, done: !st.done } : st)) });
  }

  const running = s.endsAt !== null;
  const paused = s.pausedLeft !== null;
  const active = running || paused;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [running]);

  const leftMs = running ? Math.max(0, s.endsAt! - now) : paused ? s.pausedLeft! : s.minutes * 60_000;

  useEffect(() => {
    if (running && leftMs === 0) {
      const fromSchool = !!tasks.find((t) => t.id === s.taskId)?.sourceId;
      addEntry({
        kind: 'focus',
        label: s.task || 'Focus session',
        minutes: s.minutes,
        xp: s.minutes * XP_RULES.focusPerMinute,
        skill: fromSchool ? 'school' : 'focus',
      });
      setFinished(s);
      setS({ ...IDLE, minutes: s.minutes });
    }
  }, [running, leftMs]);

  const total = Math.ceil(leftMs / 1000);
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');

  if (finished) {
    const task = finished.taskId ? tasks.find((t) => t.id === finished.taskId && !t.done) : undefined;
    return (
      <section class="section">
        <p class="big">Session done. {finished.minutes} minutes of real work.</p>
        <p class="muted">That counts for today.</p>
        <div class="stack">
          {task && (
            <button
              type="button"
              class="btn"
              onClick={() => {
                setTaskDone(task.id, true);
                setFinished(null);
              }}
            >
              Mark "{task.title}" as done
            </button>
          )}
          <button type="button" class={task ? 'btn ghost' : 'btn'} onClick={() => setFinished(null)}>
            Another session
          </button>
          <a class="btn ghost" href="#/today" onClick={() => setFinished(null)}>
            Back to Today
          </a>
        </div>
      </section>
    );
  }

  return (
    <>
      <section class="section">
        <label class="field">
          <span>What are you working on?</span>
          <input
            type="text"
            value={s.task}
            placeholder="e.g. Chapter 4 biology"
            disabled={active}
            onInput={(e) => setS({ ...s, task: (e.target as HTMLInputElement).value, taskId: null, steps: [] })}
          />
        </label>
        {!active && !s.task.trim() && openTasks.length > 0 && (
          <div class="picks" aria-label="Pick one of your tasks">
            {openTasks.slice(0, 6).map((t) => (
              <button
                type="button"
                class="chip"
                onClick={() => setS({ ...s, task: t.title, taskId: t.id, steps: [] })}
              >
                {t.title}
              </button>
            ))}
          </div>
        )}
        {!active && (
          <Segmented
            label="Session length"
            value={s.minutes}
            options={[
              { value: 15, label: '15 min' },
              { value: 25, label: '25 min' },
              { value: 45, label: '45 min' },
            ]}
            onChange={(minutes) => setS({ ...s, minutes })}
          />
        )}
      </section>

      <section class="section">
        <p class={running ? 'timer huge lit' : 'timer huge'}>
          {mm}:{ss}
        </p>
        <div class="stack">
          {!active && (
            <button
              type="button"
              class="btn"
              onClick={() => setS({ ...s, endsAt: Date.now() + s.minutes * 60_000, pausedLeft: null })}
            >
              Start
            </button>
          )}
          {running && (
            <button type="button" class="btn ghost" onClick={() => setS({ ...s, endsAt: null, pausedLeft: leftMs })}>
              Pause
            </button>
          )}
          {paused && (
            <button
              type="button"
              class="btn"
              onClick={() => setS({ ...s, endsAt: Date.now() + s.pausedLeft!, pausedLeft: null })}
            >
              Resume
            </button>
          )}
          {active && (
            <button type="button" class="link" onClick={() => setS({ ...IDLE, task: s.task, taskId: s.taskId, minutes: s.minutes })}>
              Stop without saving
            </button>
          )}
        </div>
      </section>

      {s.steps.length > 0 ? (
        <section class="section">
          <h2>Steps</h2>
          <ul class="steps">
            {s.steps.map((st, i) => (
              <li key={i} class={st.done ? 'done' : ''}>
                <button
                  type="button"
                  class={st.done ? 'check on' : 'check'}
                  role="checkbox"
                  aria-checked={st.done}
                  aria-label={st.text}
                  onClick={() => toggleStep(i)}
                />
                <span>{st.text}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        s.task.trim() &&
        !active && (
          <section class="section">
            {hasKey() ? (
              <>
                <button type="button" class="btn ghost" disabled={splitting} onClick={split}>
                  {splitting ? 'Splitting it up…' : 'Break it down'}
                </button>
                <p class="muted small">Not sure where to start? Get small first steps.</p>
                {splitError && <p class="error small">{splitError}</p>}
              </>
            ) : (
              <p class="muted small">
                Add a Gemini key in <a href="#/settings">Settings</a> to split tasks into small steps.
              </p>
            )}
          </section>
        )
      )}
    </>
  );
}
