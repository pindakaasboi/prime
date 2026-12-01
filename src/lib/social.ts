// Prompts and data for the Social tab: Joke Check, Practice, Daily challenge.
import { askJSON, chat, hasKey, type Turn } from './gemini';
import { read, write } from './storage';
import { dayKey } from './activity';

/* ---------- Joke Check ---------- */

export const AUDIENCES = ['Friends', 'Someone I like', 'Class or work', 'Family'] as const;
export type Audience = (typeof AUDIENCES)[number];

export type JokeVerdict = {
  verdict: 'lands' | 'risky' | 'flops';
  score: number;
  read: string;
  risk: string;
  better: string[];
};

export function checkJoke(text: string, audience: Audience) {
  return askJSON<JokeVerdict>(
    `Someone wants to send or say this to: ${audience}.
Be an honest friend with good social sense. Judge it.

- verdict: "lands" (works), "risky" (could go wrong), or "flops" (won't work).
- score: 1 to 10, how well it will go with this audience.
- read: 1-2 sentences, honest, on how it will come across and why. Kind but not fake.
- risk: if it could hurt, offend, embarrass them, or read as weird or try-hard, say so in one sentence. Otherwise an empty string.
- better: 2 improved versions that keep their own voice and idea. Short. If the original already lands, make them small tweaks.

TEXT:
${text}`,
    {
      type: 'object',
      properties: {
        verdict: { type: 'string', enum: ['lands', 'risky', 'flops'] },
        score: { type: 'integer' },
        read: { type: 'string' },
        risk: { type: 'string' },
        better: { type: 'array', items: { type: 'string' } },
      },
      required: ['verdict', 'score', 'read', 'risk', 'better'],
    },
    { temperature: 0.6 },
  );
}

/* ---------- Practice ---------- */

export type Scenario = {
  id: string;
  title: string;
  setup: string; // shown to the user
  persona: string; // for the AI only
  opener?: string; // if the other person speaks first
};

export const SCENARIOS: Scenario[] = [
  {
    id: 'start',
    title: 'Start a conversation',
    setup: 'You are waiting for class to start. Someone you have seen around but never talked to sits next to you. Say something.',
    persona: 'A classmate, a bit quiet at first, friendly once someone makes an effort. Into music and gaming.',
  },
  {
    id: 'keep',
    title: 'Keep it going',
    setup: 'You asked someone how their weekend was. Keep the conversation going without it dying.',
    persona: 'A classmate who answers briefly unless asked good follow-up questions. Went to a festival with their cousin this weekend.',
    opener: 'it was fine, kinda tired tbh',
  },
  {
    id: 'group',
    title: 'Join a group',
    setup: 'Three people you know a little are talking about a series at lunch. Join in.',
    persona: 'One person from a small group of friends talking about a popular series. Open to newcomers but will not drag them in.',
    opener: 'no but the ending of last season was so bad',
  },
  {
    id: 'text',
    title: 'Text someone again',
    setup: 'You have not talked to an old friend in months. Send them a message.',
    persona: 'An old friend from a previous school. Busy, a little surprised to hear from them, but happy about it. Texts in lowercase, short.',
  },
  {
    id: 'hangout',
    title: 'Ask to hang out',
    setup: 'You have talked a few times with someone at school. Ask if they want to do something this weekend.',
    persona: 'A classmate who likes the user fine but is not close yet. Has some plans Saturday, free Sunday.',
  },
  {
    id: 'sport',
    title: 'Talk at sports or the gym',
    setup: 'Someone at your sports club or gym is often there at the same time as you. Start a chat between sets or after training.',
    persona: 'A regular at the club or gym, a bit older, focused on training but friendly if approached at a good moment.',
  },
  {
    id: 'family',
    title: 'Family party small talk',
    setup: 'At a family birthday, an aunt or uncle you barely know sits next to you. Make it less awkward.',
    persona: 'A friendly aunt or uncle who asks the usual questions about school and plans, and has stories about their own job.',
    opener: 'so! how is everything going with you?',
  },
  {
    id: 'online',
    title: 'Make a friend in a game',
    setup: 'You played a few good rounds online with the same random player. Message them to keep playing together.',
    persona: 'A player of a similar age, chill, types short, open to teaming up if asked in a normal way.',
  },
  {
    id: 'awkward',
    title: 'Recover from an awkward moment',
    setup: 'You just made a joke that nobody laughed at. It is quiet. Recover.',
    persona: 'A classmate in a small group, slightly awkward after a joke fell flat. Will relax if the user handles it with ease.',
    opener: '...',
  },
];

export type PracticeState = {
  scenarioId: string;
  custom?: string;
  turns: Turn[];
  feedback?: Feedback;
};

export type Feedback = { score: number; good: string[]; improve: string[]; tryLine: string };

export function scenarioOf(state: PracticeState): Scenario {
  if (state.custom)
    return {
      id: 'custom',
      title: 'Your own situation',
      setup: state.custom,
      persona: 'The other person in this situation, played realistically.',
    };
  return SCENARIOS.find((s) => s.id === state.scenarioId) ?? SCENARIOS[0];
}

function partnerPrompt(s: Scenario) {
  return `You are role-playing a real person so a young person can practice social skills.
Situation (from their side): ${s.setup}
Who you are: ${s.persona}

Rules:
- Stay in character. Never mention AI, practice, feedback or coaching.
- Talk like a real teenager or young adult: short (usually 1-2 sentences), casual, natural. No emojis unless very natural.
- Be realistic, not easy: if they are awkward, react a bit awkward. If they ask good questions or are fun, open up.
- If they are rude or weird, react like a real person would.
- Only write your own spoken words or message. No actions in asterisks.`;
}

export async function partnerReply(state: PracticeState) {
  const s = scenarioOf(state);
  // Gemini needs the conversation to start with the user.
  const turns: Turn[] = s.opener
    ? [{ role: 'user', text: '(start)' }, ...state.turns]
    : state.turns;
  return chat(partnerPrompt(s), turns);
}

export function practiceFeedback(state: PracticeState) {
  const s = scenarioOf(state);
  const transcript = state.turns.map((t) => `${t.role === 'user' ? 'ME' : 'THEM'}: ${t.text}`).join('\n');
  return askJSON<Feedback>(
    `I practiced a social situation. Give honest, useful feedback.
Situation: ${s.setup}

Transcript:
${transcript}

- score: 1 to 10, how naturally and well I handled it.
- good: 1-3 specific things I did well (quote me if useful).
- improve: 1-3 specific things to do differently. Concrete, not general advice.
- tryLine: one line I could have said at the weakest moment.`,
    {
      type: 'object',
      properties: {
        score: { type: 'integer' },
        good: { type: 'array', items: { type: 'string' } },
        improve: { type: 'array', items: { type: 'string' } },
        tryLine: { type: 'string' },
      },
      required: ['score', 'good', 'improve', 'tryLine'],
    },
    { temperature: 0.5 },
  );
}

/* ---------- Daily challenge ---------- */

export type Challenge = { day: string; text: string; tip: string; done: boolean; easier: number };

const OFFLINE_CHALLENGES = [
  ['Say "good morning" to someone you usually ignore.', 'Eye contact for one second is enough.'],
  ['Give someone a real compliment about something they did, not how they look.', 'Be specific: "that answer in class was smart".'],
  ['Ask someone a follow-up question about something they told you.', 'Listen for one detail and ask about that.'],
  ['Send a message to someone you have not talked to in a while.', '"Hey, saw something that reminded me of you" works.'],
  ['Ask someone for a small recommendation: a song, a show, a snack.', 'People like being asked for their taste.'],
  ['Thank someone by name today.', 'Names make it feel personal.'],
  ['Join a conversation with one sentence, even if it is just "wait, what happened?"', 'Short is fine. You are in.'],
  ['Ask a family member how their day was, and ask one follow-up.', 'Put your phone face down while they answer.'],
  ['Say something nice in a group chat about someone else.', 'Public compliments count double.'],
  ['Ask a cashier or barista how their day is going.', 'Smile first. The rest is easy.'],
  ['Ask someone at sports or the gym for a tip.', 'People love explaining what they are good at.'],
  ['Start a 2-minute voice call instead of texting someone.', '"Easier to call, got a sec?" is enough.'],
];

const SETTINGS = [
  'school or class',
  'school, during a break or lunch',
  'with friends',
  'at home with family',
  'online: a group chat, game or DM',
  'a shop, café or other public place',
  'sports, the gym or a club',
  'a neighbour or someone on your street',
  'a stranger, very low-stakes',
];

function offlineChallenge(day: string, easier: number): Challenge {
  const n = Number(day.replaceAll('-', '')) + easier;
  const [text, tip] = OFFLINE_CHALLENGES[n % OFFLINE_CHALLENGES.length];
  return { day, text, tip, done: false, easier };
}

export function readChallenge(): Challenge | null {
  const c = read<Challenge | null>('challenge', null);
  return c && c.day === dayKey(new Date()) ? c : null;
}

/** Today's challenge; made once per day. `easier` asks for a smaller one. */
export async function makeChallenge(easier = 0): Promise<Challenge> {
  const day = dayKey(new Date());
  const history = read<string[]>('challengeHistory', []);
  const weekday = new Date().getDay();
  const weekend = weekday === 0 || weekday === 6;
  // Pick a different place every time, so it isn't always about school. No school on weekends.
  const places = weekend ? SETTINGS.filter((p) => !p.startsWith('school')) : SETTINGS;
  const place = places[Math.floor(Math.random() * places.length)];

  let c: Challenge;
  // About one in three days: one from the hand-made list.
  if (!hasKey() || Math.random() < 0.33) c = offlineChallenge(day, easier);
  else {
    try {
      const res = await askJSON<{ text: string; tip: string }>(
        `Give today's social challenge: one small, real-life action with other people that builds social confidence.
${easier ? `They asked for an EASIER one (${easier}x). Make it much smaller and lower-stakes.` : 'Small enough to actually do today, slightly outside the comfort zone.'}
Where it happens: ${place}. Make the challenge fit this place.
It is ${new Date().toLocaleDateString('en-GB', { weekday: 'long' })}. They are a young person (teen or early twenties).
Do not repeat: ${history.slice(0, 10).join(' | ') || 'none'}.
- text: the challenge, max 20 words.
- tip: one short tip that makes it easier, max 14 words.`,
        { type: 'object', properties: { text: { type: 'string' }, tip: { type: 'string' } }, required: ['text', 'tip'] },
      );
      c = { day, ...res, done: false, easier };
    } catch {
      c = offlineChallenge(day, easier);
    }
  }
  write('challenge', c);
  write('challengeHistory', [c.text, ...history].slice(0, 20));
  return c;
}
