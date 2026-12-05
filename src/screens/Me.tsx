import { useStored } from '../lib/storage';
import { addEntry, type Entry } from '../lib/data';
import { QUICK_LOGS, SKILLS, skillScores, type Skill } from '../lib/skills';
import { Hexagon } from '../components/Hexagon';
import { Level } from '../components/Level';

export function Me() {
  const [log] = useStored<Entry[]>('log', []);
  const scores = skillScores(log);
  const sorted = [...SKILLS].sort((a, b) => scores[a.id] - scores[b.id]);
  const weakest = sorted[0];
  const strongest = sorted[sorted.length - 1];
  const empty = SKILLS.every((s) => scores[s.id] === 0);

  function logIt(skill: Skill, label: string, xp: number) {
    addEntry({ kind: 'log', label, xp, skill });
  }

  return (
    <>
      <section class="section">
        <a href="#/today" class="task-action">
          ← Today
        </a>
        <h1>You</h1>
        <Level />
      </section>

      <section class="section hex-wrap">
        <Hexagon scores={scores} />
        <p class="muted small">Based on the last 30 days. Recent days count more, so a side shrinks if you leave it.</p>
      </section>

      <section class="section">
        {empty ? (
          <p>Everything starts at zero. Do anything today and watch your shape grow.</p>
        ) : (
          <>
            <p>
              <strong>Weakest: {weakest.label}.</strong> <span class="muted">{weakest.hint}</span>
            </p>
            {strongest.id !== weakest.id && scores[strongest.id] > 0 && (
              <p class="muted small">Strongest: {strongest.label} ({scores[strongest.id]}).</p>
            )}
          </>
        )}
      </section>

      <section class="section">
        <h2>Log it</h2>
        <p class="muted small">Did something Prime can't see? One tap.</p>
        {SKILLS.map((s) => (
          <div key={s.id} class="log-group">
            <p class="log-skill">{s.label}</p>
            {s.id === 'fitness' && (
              <a href="#/pushups" class="btn ghost cam-btn">
                Count push-ups with the camera
              </a>
            )}
            <div class="chips">
              {QUICK_LOGS.filter((q) => q.skill === s.id).map((q) => (
                <button type="button" class="chip" onClick={() => logIt(q.skill, q.label, q.xp)}>
                  {q.label} <span class="muted">+{q.xp}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>
    </>
  );
}
