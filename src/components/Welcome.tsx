import { read, useStored } from '../lib/storage';
import { readLog } from '../lib/data';
import { Mark } from './Mark';

const POINTS = [
  ['About to open TikTok?', 'Tap "I\'m about to scroll" and get a 2-minute task instead.'],
  ['One thing a day.', 'Do one small thing every day to keep your streak and earn XP.'],
  ['Get better with people.', 'Check a joke before you send it, or practice a conversation.'],
];

/** First-run intro. Shown once, and never to someone who already has activity or an account. */
export function Welcome() {
  const [welcomed, setWelcomed] = useStored('welcomed', false);
  const [account] = useStored('account', null);
  if (welcomed || account || readLog().length > 0 || read('syncedUid', null)) return null;

  return (
    <div class="overlay welcome" role="dialog" aria-label="Welcome to Prime">
      <div class="overlay-body">
        <span class="welcome-mark">
          <Mark size={72} />
        </span>
        <h1>Prime</h1>
        <p class="big">Do the thing instead of scrolling.</p>
        <ul class="welcome-points">
          {POINTS.map(([title, text]) => (
            <li key={title}>
              <strong>{title}</strong> <span class="muted">{text}</span>
            </li>
          ))}
        </ul>
      </div>
      <div class="overlay-actions">
        <button type="button" class="btn" onClick={() => setWelcomed(true)}>
          Start
        </button>
        <button
          type="button"
          class="btn ghost"
          onClick={() => {
            setWelcomed(true);
            import('../lib/cloud').then((c) => c.signIn());
          }}
        >
          Sign in with Google to sync
        </button>
      </div>
    </div>
  );
}
