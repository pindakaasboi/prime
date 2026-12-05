import { useEffect, useRef, useState } from 'preact/hooks';
import { useStored } from '../../lib/storage';
import {
  SCENARIOS,
  partnerReply,
  practiceFeedback,
  scenarioOf,
  type PracticeState,
} from '../../lib/social';
import { errorMessage, hasKey } from '../../lib/gemini';
import { addEntry } from '../../lib/data';
import { XP_RULES } from '../../lib/xp';
import { NeedsKey } from './NeedsKey';

const MIN_TURNS = 3;

export function Practice() {
  const [state, setState] = useStored<PracticeState | null>('practice', null);
  if (!hasKey()) return <NeedsKey title="Practice" />;
  if (!state) return <Picker onStart={setState} />;
  if (state.feedback) return <Result state={state} setState={setState} />;
  return <Conversation state={state} setState={setState} />;
}

function begin(scenarioId: string, custom?: string): PracticeState {
  const s = scenarioOf({ scenarioId, custom, turns: [] });
  return { scenarioId, custom, turns: s.opener ? [{ role: 'model', text: s.opener }] : [] };
}

function Picker({ onStart }: { onStart: (s: PracticeState) => void }) {
  const [custom, setCustom] = useState('');
  return (
    <>
      <section class="section">
        <a href="#/social" class="task-action">
          ← Social
        </a>
        <h1>Practice</h1>
        <p class="muted">Rehearse a conversation. The other person is played by AI. You get feedback at the end.</p>
      </section>
      <ul class="list notes">
        {SCENARIOS.map((s) => (
          <li key={s.id}>
            <button type="button" class="row-button" onClick={() => onStart(begin(s.id))}>
              <span class="note-title">{s.title}</span>
              <span class="note-preview muted small">{s.setup}</span>
            </button>
          </li>
        ))}
      </ul>
      <form
        class="section"
        onSubmit={(e) => {
          e.preventDefault();
          if (custom.trim()) onStart(begin('custom', custom.trim()));
        }}
      >
        <label class="field">
          <span>Or describe your own situation</span>
          <textarea
            rows={3}
            value={custom}
            placeholder="e.g. I want to ask my neighbour if they want to play football"
            onInput={(e) => setCustom((e.target as HTMLTextAreaElement).value)}
          />
        </label>
        <button type="submit" class="btn ghost" disabled={!custom.trim()}>
          Practice this
        </button>
      </form>
    </>
  );
}

function Conversation({ state, setState }: { state: PracticeState; setState: (s: PracticeState | null) => void }) {
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState<'' | 'reply' | 'feedback'>('');
  const [error, setError] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const scenario = scenarioOf(state);
  const userTurns = state.turns.filter((t) => t.role === 'user').length;

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [state.turns.length, busy]);

  async function send(e: Event) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    const next: PracticeState = { ...state, turns: [...state.turns, { role: 'user', text }] };
    setState(next);
    setDraft('');
    setBusy('reply');
    setError('');
    try {
      const reply = await partnerReply(next);
      setState({ ...next, turns: [...next.turns, { role: 'model', text: reply }] });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy('');
    }
  }

  async function finish() {
    setBusy('feedback');
    setError('');
    try {
      const feedback = await practiceFeedback(state);
      addEntry({
        kind: 'social',
        label: `Practice: ${scenario.title}`,
        xp: XP_RULES.practiceBase + Math.max(1, Math.min(10, feedback.score)),
        skill: ['text', 'hangout', 'family'].includes(state.scenarioId) ? 'relationships' : 'social',
      });
      setState({ ...state, feedback });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy('');
    }
  }

  return (
    <>
      <section class="section">
        <div class="editor-bar flush">
          <button type="button" class="task-action" onClick={() => setState(null)}>
            ← Stop
          </button>
          <span class="muted small">{scenario.title}</span>
        </div>
        <p class="muted">{scenario.setup}</p>
      </section>

      <section class="section chat" aria-live="polite">
        {state.turns.length === 0 && <p class="muted small">You start. Type what you would say.</p>}
        {state.turns.map((t, i) => (
          <p key={i} class={t.role === 'user' ? 'msg me' : 'msg them'}>
            <span class="msg-who">{t.role === 'user' ? 'You' : 'Them'}</span>
            {t.text}
          </p>
        ))}
        {busy === 'reply' && (
          <p class="msg them thinking">
            <span class="msg-who">Them</span>…
          </p>
        )}
        <div ref={end} />
      </section>

      <form class="section composer" onSubmit={send}>
        <label class="field">
          <span class="sr-only">Your message</span>
          <input
            type="text"
            value={draft}
            placeholder="Say something"
            enterkeyhint="send"
            disabled={busy === 'feedback'}
            onInput={(e) => setDraft((e.target as HTMLInputElement).value)}
          />
        </label>
        <div class="row">
          <button type="submit" class="btn" disabled={!draft.trim() || busy !== ''}>
            Send
          </button>
          <button type="button" class="btn ghost" disabled={userTurns < MIN_TURNS || busy !== ''} onClick={finish}>
            {busy === 'feedback' ? 'Thinking…' : 'Get feedback'}
          </button>
        </div>
        {userTurns < MIN_TURNS && (
          <p class="muted small">
            Feedback unlocks after {MIN_TURNS} messages ({userTurns}/{MIN_TURNS}).
          </p>
        )}
        {error && <p class="error small">{error}</p>}
      </form>
    </>
  );
}

function Result({ state, setState }: { state: PracticeState; setState: (s: PracticeState | null) => void }) {
  const f = state.feedback!;
  const scenario = scenarioOf(state);
  return (
    <>
      <section class="section">
        <a href="#/social" class="task-action">
          ← Social
        </a>
        <p class="muted small">{scenario.title}</p>
        <p class="streak-num">{Math.max(1, Math.min(10, f.score))}</p>
        <p class="streak-label">out of 10</p>
        <p class="muted small">That counts for today.</p>
      </section>
      <section class="section">
        <h2>Good</h2>
        <ul class="plain">
          {f.good.map((g, i) => (
            <li key={i}>{g}</li>
          ))}
        </ul>
      </section>
      <section class="section">
        <h2>Next time</h2>
        <ul class="plain">
          {f.improve.map((g, i) => (
            <li key={i}>{g}</li>
          ))}
        </ul>
      </section>
      <section class="section">
        <h2>You could have said</h2>
        <p class="big">“{f.tryLine}”</p>
      </section>
      <section class="section stack">
        <button type="button" class="btn" onClick={() => setState(begin(state.scenarioId, state.custom))}>
          Try it again
        </button>
        <button type="button" class="btn ghost" onClick={() => setState(null)}>
          Pick another situation
        </button>
      </section>
    </>
  );
}
