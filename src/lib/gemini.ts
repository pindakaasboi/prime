// Gemini, called straight from the browser with the user's own API key.
import { read, write } from './storage';

// Newest Flash first; Flash Lite takes over when Flash is busy (503) or unavailable.
const MODELS = ['gemini-flash-latest', 'gemini-flash-lite-latest'];
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/';
const FIRST_TRY_MS = 6000;
const BUSY_PAUSE_MS = 10 * 60 * 1000;

function markBusy(model: string) {
  if (model === MODELS[0]) write('flashBusyUntil', Date.now() + BUSY_PAUSE_MS);
}

export type GeminiErrorKind = 'nokey' | 'badkey' | 'quota' | 'offline' | 'other';

export class GeminiError extends Error {
  constructor(
    public kind: GeminiErrorKind,
    message: string,
  ) {
    super(message);
  }
}

export const COACH = `You are the coach inside Prime, a self-improvement app for a young person who often procrastinates by scrolling TikTok and wants to get better with people.
Tone: calm, friendly, direct. Short sentences. Plain English. No emojis, no hashtags, no hype, no therapy-speak.
Never lecture. Make the next step feel small and doable.`;

export function hasKey() {
  return read('geminiKey', '').length > 0;
}

export function errorMessage(err: unknown) {
  if (err instanceof GeminiError) return err.message;
  return 'Something went wrong. Try again.';
}

type Schema = Record<string, unknown>;
export type Turn = { role: 'user' | 'model'; text: string };

type Request = {
  system: string;
  turns: Turn[];
  temperature: number;
  schema?: Schema;
  key?: string;
};

/** One Gemini call, with fallback to the lighter model. Returns the answer text. */
async function generate(req: Request): Promise<string> {
  const key = req.key ?? read('geminiKey', '');
  if (!key) throw new GeminiError('nokey', 'Add your Gemini API key in Settings first.');
  if (!navigator.onLine) throw new GeminiError('offline', 'You are offline.');

  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: req.system }] },
    contents: req.turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
    generationConfig: {
      temperature: req.temperature,
      ...(req.schema ? { responseMimeType: 'application/json', responseSchema: req.schema } : {}),
    },
  });

  // When Flash was busy recently, go straight to Lite for a while.
  const flashBusy = Date.now() < read('flashBusyUntil', 0);
  const models = flashBusy ? [...MODELS].reverse() : MODELS;

  let lastError: GeminiError | null = null;
  for (const [i, model] of models.entries()) {
    const last = i === models.length - 1;
    // Busy models can take 10+ seconds to say so. Give up early unless it's the last option.
    const ctrl = new AbortController();
    const timer = last ? 0 : window.setTimeout(() => ctrl.abort(), FIRST_TRY_MS);
    let res: Response;
    try {
      res = await fetch(`${ENDPOINT}${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body,
        signal: ctrl.signal,
      });
    } catch {
      if (ctrl.signal.aborted) {
        markBusy(model);
        lastError = new GeminiError('other', 'Gemini is very slow right now. Try again in a minute.');
        continue;
      }
      throw new GeminiError('offline', 'Could not reach Gemini. Check your connection.');
    } finally {
      clearTimeout(timer);
    }

    if (res.ok) {
      const data = await res.json();
      const text: string | undefined = data?.candidates?.[0]?.content?.parts?.find(
        (p: { text?: string }) => p.text,
      )?.text;
      if (!text) throw new GeminiError('other', 'Gemini gave an empty answer. Try again.');
      return text;
    }

    const detail = await res.text();
    if (res.status === 404) {
      lastError = new GeminiError('other', 'Gemini model not available.');
      continue; // try the next model
    }
    if (res.status === 500 || res.status === 503) {
      markBusy(model);
      lastError = new GeminiError('other', 'Gemini is very busy right now. Try again in a minute.');
      continue; // busy: try the lighter model
    }
    if (res.status === 429) throw new GeminiError('quota', 'Gemini limit reached for now. Try again in a minute.');
    if (res.status === 400 && detail.includes('API_KEY_INVALID'))
      throw new GeminiError('badkey', 'That API key does not work. Check it in Settings.');
    if (res.status === 401 || res.status === 403)
      throw new GeminiError('badkey', 'That API key is not allowed to use Gemini. Check it in Settings.');
    throw new GeminiError('other', `Gemini error ${res.status}. Try again.`);
  }
  throw lastError ?? new GeminiError('other', 'Gemini is not available.');
}

/** Ask the coach something and get structured JSON back. */
export async function askJSON<T>(prompt: string, schema: Schema, opts: { key?: string; temperature?: number } = {}) {
  const text = await generate({
    system: COACH,
    turns: [{ role: 'user', text: prompt }],
    temperature: opts.temperature ?? 0.9,
    schema,
    key: opts.key,
  });
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new GeminiError('other', 'Gemini gave an answer Prime could not read. Try again.');
  }
}

/** Free-form multi-turn chat with a custom system prompt (used for role-play). */
export async function chat(system: string, turns: Turn[], temperature = 1) {
  return (await generate({ system, turns, temperature })).trim();
}

/** Cheap call to check that a key works. */
export async function testKey(key: string) {
  await askJSON<{ ok: boolean }>(
    'Reply with ok: true.',
    { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] },
    { key, temperature: 0 },
  );
}
