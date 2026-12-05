import { useEffect, useState } from 'preact/hooks';
import { useStored, write } from '../../lib/storage';
import { makeChallenge, readChallenge, type Challenge as C } from '../../lib/social';
import { addEntry } from '../../lib/data';
import { XP_RULES } from '../../lib/xp';
import { dayKey } from '../../lib/activity';

/** Today's challenge, as a block. Used on the Social overview. */
export function ChallengeCard() {
  const [stored] = useStored<C | null>('challenge', null);
  const [busy, setBusy] = useState(false);
  const challenge = stored && stored.day === dayKey(new Date()) ? stored : null;

  useEffect(() => {
    if (!readChallenge()) {
      setBusy(true);
      makeChallenge().finally(() => setBusy(false));
    }
  }, []);

  async function easier() {
    if (!challenge) return;
    setBusy(true);
    await makeChallenge(challenge.easier + 1);
    setBusy(false);
  }

  function done() {
    if (!challenge) return;
    write<C>('challenge', { ...challenge, done: true });
    addEntry({
      kind: 'social',
      label: challenge.text,
      xp: challenge.easier ? XP_RULES.challengeEasier : XP_RULES.challenge,
      skill: 'social',
    });
  }

  return (
    <section class="section">
      <h2>Today's challenge</h2>
      {!challenge ? (
        <p class="big thinking">Picking one for you…</p>
      ) : (
        <>
          <p class={challenge.done ? 'big muted' : 'big'}>{challenge.text}</p>
          <p class="muted small">{challenge.tip}</p>
          {challenge.done ? (
            <p>Done. That counts for today.</p>
          ) : (
            <div class="row">
              <button type="button" class="btn" onClick={done} disabled={busy}>
                I did it
              </button>
              <button type="button" class="btn ghost" onClick={easier} disabled={busy}>
                {busy ? 'One sec…' : 'Too much'}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
