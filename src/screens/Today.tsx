import { useState } from 'preact/hooks';
import { useStored } from '../lib/storage';
import { dayKey, entriesOn, streakOf } from '../lib/activity';
import type { Entry } from '../lib/data';
import { InstallHint } from '../components/InstallHint';
import { ScrollBreak } from '../components/ScrollBreak';
import { TaskList } from '../components/TaskList';
import { Level } from '../components/Level';
import { xpOf } from '../lib/xp';

const KIND_LABEL: Record<Entry['kind'], string> = {
  focus: 'Focus',
  break: 'Instead of scrolling',
  social: 'Social',
  task: 'Task done',
};

function time(at: number) {
  return new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export function Today() {
  const [log] = useStored<Entry[]>('log', []);
  const [breakOpen, setBreakOpen] = useState(false);
  const now = new Date();
  const streak = streakOf(log, now);
  const today = entriesOn(log, dayKey(now)).reverse();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const savingYesterday = !streak.doneToday && streak.frozen.includes(dayKey(yesterday));

  let note = 'Do one thing today to start.';
  if (streak.doneToday) note = 'Today is done. See you tomorrow.';
  else if (savingYesterday) note = 'You missed yesterday. Your weekly freeze covers it if you do one thing today.';
  else if (streak.current > 0) note = 'Do one thing today to keep it going.';

  return (
    <>
      <InstallHint />

      <section class="section streak">
        <p class={streak.doneToday ? 'streak-num lit' : 'streak-num'}>{streak.current}</p>
        <p class="streak-label">
          day streak
          <span class="muted"> · best {streak.best}</span>
        </p>
        <p class="muted">{note}</p>
        {!savingYesterday && streak.current > 0 && (
        <p class="muted small">
          {streak.freezeLeft
            ? 'Freeze available this week: one missed day won’t break your streak.'
            : 'Freeze used this week.'}
        </p>
        )}
      </section>

      <Level />

      <section class="section">
        <button type="button" class="btn big" onClick={() => setBreakOpen(true)}>
          I'm about to scroll
        </button>
        <p class="muted small">Get a 2-minute task instead. It counts for your streak.</p>
      </section>

      <TaskList />

      <section class="section">
        <h2>Done today</h2>
        {today.length === 0 ? (
          <p class="muted">Nothing yet.</p>
        ) : (
          <ul class="list">
            {today.map((e) => (
              <li key={e.id ?? e.at}>
                <span class="list-time">{time(e.at)}</span>
                <span>
                  <span class="muted small">{KIND_LABEL[e.kind]}</span>
                  <br />
                  {e.label}
                  {e.minutes ? ` · ${e.minutes} min` : ''}
                  <span class="muted small"> · +{xpOf(e)} XP</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {breakOpen && <ScrollBreak onClose={() => setBreakOpen(false)} />}
    </>
  );
}
