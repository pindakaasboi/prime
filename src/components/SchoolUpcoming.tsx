import { useState } from 'preact/hooks';
import { useStored } from '../lib/storage';
import { isTest, KIND_LABEL, planTest, type SchoolItem } from '../lib/school';
import { dayKey } from '../lib/activity';
import { errorMessage, hasKey } from '../lib/gemini';

const DAY = 864e5;

function daysUntil(ms: number) {
  const today = new Date(new Date().toDateString()).getTime();
  const day = new Date(new Date(ms).toDateString()).getTime();
  return Math.round((day - today) / DAY);
}

function whenText(n: number) {
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  return `${n} days`;
}

/** Upcoming tests and things to bring, from Magister. Hidden until the extension has synced once. */
export function SchoolUpcoming() {
  const [items] = useStored<SchoolItem[]>('school', []);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  if (items.length === 0) return null;

  const tests = items.filter((i) => isTest(i) && daysUntil(i.date) >= 0 && daysUntil(i.date) <= 21).slice(0, 5);
  const today = dayKey(new Date());
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrow = dayKey(tomorrowDate);
  const bring = items.filter((i) => i.sort === 'bring' && [today, tomorrow].includes(dayKey(i.date)));

  if (tests.length === 0 && bring.length === 0) return null;

  async function plan(item: SchoolItem) {
    setBusy(item.id);
    setError('');
    try {
      await planTest(item);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section class="section">
      <h2>Coming up</h2>
      {tests.length > 0 && (
        <ul class="school-list">
          {tests.map((t) => {
            const n = daysUntil(t.date);
            return (
              <li key={t.id}>
                <span class={n <= 2 ? 'school-when soon' : 'school-when'}>{whenText(n)}</span>
                <span class="school-main">
                  <span class="school-subject">{t.subject}</span>
                  <br />
                  <span class="muted small">
                    {KIND_LABEL[t.kind]} ·{' '}
                    {new Date(t.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
                    {t.title && t.title !== t.subject ? ` · ${t.title}` : ''}
                  </span>
                </span>
                {t.planned ? (
                  <span class="muted small">Planned</span>
                ) : (
                  hasKey() &&
                  n > 0 && (
                    <button type="button" class="task-action" disabled={busy !== null} onClick={() => plan(t)}>
                      {busy === t.id ? 'Planning…' : 'Plan'}
                    </button>
                  )
                )}
              </li>
            );
          })}
        </ul>
      )}
      {bring.map((b) => (
        <p key={b.id} class="bring small">
          <strong>{dayKey(b.date) === today ? 'Today' : 'Tomorrow'}:</strong> bring {b.short || b.text}{' '}
          <span class="muted">({b.subject})</span>
        </p>
      ))}
      {error && <p class="error small">{error}</p>}
    </section>
  );
}
