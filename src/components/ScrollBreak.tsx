import { useEffect, useState } from 'preact/hooks';
import { addEntry } from '../lib/data';
import { XP_RULES } from '../lib/xp';
import { quickTask, type QuickTask } from '../lib/coach';

const SECONDS = 120;

export function ScrollBreak({ onClose }: { onClose: () => void }) {
  const [task, setTask] = useState<QuickTask | null>(null);
  const [endsAt, setEndsAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [done, setDone] = useState(false);

  async function load(previous?: string) {
    setTask(null);
    const t = await quickTask(previous);
    const start = Date.now();
    setTask(t);
    setNow(start);
    setEndsAt(start + SECONDS * 1000);
  }

  useEffect(() => {
    load();
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  const left = task ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : SECONDS;
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, '0');

  function finish() {
    if (!task) return;
    addEntry({ kind: 'break', label: task.task, xp: XP_RULES.break, skill: task.skill });
    setDone(true);
  }

  if (done) {
    return (
      <div class="overlay">
        <div class="overlay-body">
          <p class="big">Nice. That counts for today.</p>
          <p class="muted">You picked the task over the feed. Want to keep going? Start a focus session.</p>
        </div>
        <div class="overlay-actions">
          <a class="btn" href="#/focus" onClick={onClose}>
            Start a focus session
          </a>
          <button type="button" class="btn ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    );
  }

  return (
    <div class="overlay" role="dialog" aria-label="Two minute task">
      <div class="overlay-body">
        <p class="muted">Instead of scrolling, do this:</p>
        {task ? (
          <>
            <p class="big">{task.task}</p>
            {task.why && <p class="muted">{task.why}</p>}
            {task.error && <p class="error small">{task.error} Here is one from the list instead.</p>}
          </>
        ) : (
          <p class="big thinking">Finding something for you…</p>
        )}
        <p class="timer" aria-live="off">
          {mm}:{ss}
        </p>
        {task && left === 0 && <p class="muted">Time. Did you do it?</p>}
      </div>
      <div class="overlay-actions">
        <button type="button" class="btn" disabled={!task} onClick={finish}>
          Done
        </button>
        <div class="row">
          <button type="button" class="btn ghost" disabled={!task} onClick={() => load(task?.task)}>
            Another one
          </button>
          <button type="button" class="btn ghost" onClick={onClose}>
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
