import { useState } from 'preact/hooks';
import { AUDIENCES, checkJoke, type Audience, type JokeVerdict } from '../../lib/social';
import { errorMessage, hasKey } from '../../lib/gemini';
import { NeedsKey } from './NeedsKey';

const VERDICT: Record<JokeVerdict['verdict'], string> = { lands: 'It lands.', risky: 'Risky.', flops: 'It flops.' };

export function JokeCheck() {
  const [text, setText] = useState('');
  const [audience, setAudience] = useState<Audience>('Friends');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<JokeVerdict | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(-1);

  if (!hasKey()) return <NeedsKey title="Joke Check" />;

  async function run(e: Event) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setResult(null);
    try {
      setResult(await checkJoke(text, audience));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function copy(i: number, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(i);
      setTimeout(() => setCopied(-1), 1500);
    } catch {
      /* clipboard blocked: user can still select the text */
    }
  }

  return (
    <>
      <section class="section">
        <a href="#/social" class="task-action">
          ← Social
        </a>
        <h1>Joke Check</h1>
        <p class="muted">Paste a joke or a message before you send it. You get an honest read.</p>
      </section>

      <form class="section" onSubmit={run}>
        <label class="field">
          <span>What do you want to say?</span>
          <textarea
            rows={4}
            value={text}
            placeholder="Paste it here"
            onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
          />
        </label>
        <div class="field">
          <span>Who is it for?</span>
          <div class="chips" role="radiogroup" aria-label="Who is it for?">
            {AUDIENCES.map((a) => (
              <button
                type="button"
                role="radio"
                aria-checked={a === audience}
                class={a === audience ? 'chip on' : 'chip'}
                onClick={() => setAudience(a)}
              >
                {a}
              </button>
            ))}
          </div>
        </div>
        <button type="submit" class="btn" disabled={busy || !text.trim()}>
          {busy ? 'Reading the room…' : 'Check it'}
        </button>
        {error && <p class="error small">{error}</p>}
      </form>

      {result && (
        <>
          <section class="section">
            <p class={`verdict ${result.verdict}`}>
              {VERDICT[result.verdict]} <span class="muted">{Math.max(1, Math.min(10, result.score))}/10</span>
            </p>
            <p>{result.read}</p>
            {result.risk && <p class="muted">{result.risk}</p>}
          </section>
          {result.better.length > 0 && (
            <section class="section">
              <h2>Try this instead</h2>
              <ul class="list">
                {result.better.map((b, i) => (
                  <li key={i} class="better">
                    <span>{b}</span>
                    <button type="button" class="task-action" onClick={() => copy(i, b)}>
                      {copied === i ? 'Copied' : 'Copy'}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
}
