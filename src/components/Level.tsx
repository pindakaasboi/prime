import { useStored } from '../lib/storage';
import { readXp } from '../lib/data';
import { levelOf } from '../lib/xp';

export function Level({ link = false }: { link?: boolean }) {
  const [stored] = useStored<number | null>('xp', null);
  const xp = stored ?? readXp();
  const { level, into, need, toNext } = levelOf(xp);
  const pct = Math.round((into / need) * 100);

  return (
    <div class="level">
      <div class="level-row">
        <p class="level-num">
          Level {level}
          {link && (
            <a href="#/me" class="level-link">
              Skills →
            </a>
          )}
        </p>
        <p class="muted small">
          {xp} XP · {toNext} to level {level + 1}
        </p>
      </div>
      <div
        class="bar"
        role="progressbar"
        aria-label={`Level ${level} progress`}
        aria-valuemin={0}
        aria-valuemax={need}
        aria-valuenow={into}
      >
        <div class="bar-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
