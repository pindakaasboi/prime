import { useEffect, useState } from 'preact/hooks';
import { useStored } from '../lib/storage';
import {
  pushSupport,
  readReminders,
  subscribe,
  testNotification,
  unsubscribe,
  type Reminders,
} from '../lib/push';
import type { Account } from '../lib/cloud';

const HOURS = Array.from({ length: 16 }, (_, i) => i + 7); // 07:00 – 22:00

export function RemindersSettings() {
  const [account] = useStored<Account>('account', null);
  const [stored] = useStored<Partial<Reminders>>('reminders', {});
  const reminders = { ...readReminders(), ...stored };
  const [onHere, setOnHere] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const support = pushSupport();

  useEffect(() => {
    if (support !== 'ok') return;
    navigator.serviceWorker.ready
      .then((r) => r.pushManager.getSubscription())
      .then((s) => setOnHere(!!s && Notification.permission === 'granted'))
      .catch(() => setOnHere(false));
  }, []);

  async function turnOn() {
    setBusy(true);
    setMsg(null);
    try {
      const sub = await subscribe();
      const cloud = await import('../lib/cloud');
      await cloud.enablePush(sub, { ...reminders, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      setOnHere(true);
      await testNotification();
      setMsg({ text: 'Reminders are on for this device.' });
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : 'Could not turn on reminders.', error: true });
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    setMsg(null);
    try {
      const endpoint = await unsubscribe();
      const cloud = await import('../lib/cloud');
      await cloud.disablePush(endpoint);
      setOnHere(false);
      setMsg({ text: 'Reminders are off for this device.' });
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : 'Could not turn off reminders.', error: true });
    } finally {
      setBusy(false);
    }
  }

  async function update(change: Partial<Reminders>) {
    const cloud = await import('../lib/cloud');
    cloud.saveReminders({ ...reminders, ...change }).catch((err) => setMsg({ text: String(err.message), error: true }));
  }

  return (
    <section class="section">
      <h2>Reminders</h2>
      <p class="muted">A daily nudge, and a heads-up before your streak breaks.</p>

      {support === 'install' && (
        <p class="muted small">
          On iPhone, reminders only work from the installed app. Tap Share, then <em>Add to Home Screen</em>, and open
          Prime from there.
        </p>
      )}
      {support === 'unsupported' && <p class="muted small">This browser can't receive reminders.</p>}
      {support === 'ok' && !account && (
        <p class="muted small">Sign in first, so Prime knows where to send your reminders.</p>
      )}

      {support === 'ok' && account && (
        <>
          {onHere ? (
            <>
              <label class="toggle">
                <input
                  type="checkbox"
                  checked={reminders.daily}
                  onChange={(e) => update({ daily: (e.target as HTMLInputElement).checked })}
                />
                <span>Daily reminder if you haven't done anything yet</span>
              </label>
              {reminders.daily && (
                <label class="field inline">
                  <span>At</span>
                  <select value={reminders.hour} onChange={(e) => update({ hour: Number((e.target as HTMLSelectElement).value) })}>
                    {HOURS.map((h) => (
                      <option value={h}>{String(h).padStart(2, '0')}:00</option>
                    ))}
                  </select>
                </label>
              )}
              <label class="toggle">
                <input
                  type="checkbox"
                  checked={reminders.streakWarning}
                  onChange={(e) => update({ streakWarning: (e.target as HTMLInputElement).checked })}
                />
                <span>Streak warning at 21:00</span>
              </label>
              <div class="row">
                <button type="button" class="btn ghost" disabled={busy} onClick={() => testNotification()}>
                  Test
                </button>
                <button type="button" class="btn ghost" disabled={busy} onClick={turnOff}>
                  Turn off here
                </button>
              </div>
            </>
          ) : (
            <button type="button" class="btn" disabled={busy || onHere === null} onClick={turnOn}>
              {busy ? 'One sec…' : 'Turn on reminders'}
            </button>
          )}
        </>
      )}
      {msg && <p class={msg.error ? 'error small' : 'small'}>{msg.text}</p>}
    </section>
  );
}
