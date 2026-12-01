import { useStored } from '../lib/storage';
import { ChallengeCard } from './social/Challenge';
import { JokeCheck } from './social/JokeCheck';
import { Practice } from './social/Practice';

const ITEMS = [
  {
    id: 'joke',
    title: 'Joke Check',
    text: 'Paste a joke or a message before you send it. Get an honest read and a better version.',
  },
  {
    id: 'practice',
    title: 'Practice',
    text: 'Rehearse a conversation: starting one, keeping it going, asking to hang out. Then get feedback.',
  },
];

export function Social({ id }: { id: string | null }) {
  if (id === 'joke') return <JokeCheck />;
  if (id === 'practice') return <Practice />;
  return <Overview />;
}

function Overview() {
  const [apiKey] = useStored('geminiKey', '');
  return (
    <>
      <section class="section">
        <h1>Social</h1>
        <p class="muted">Get a bit better with people, one rep at a time.</p>
      </section>
      <ChallengeCard />
      <ul class="list notes">
        {ITEMS.map((item) => (
          <li key={item.id}>
            <a href={`#/social/${item.id}`}>
              <span class="note-title">{item.title}</span>
              <span class="note-meta">→</span>
              <span class="note-preview muted small wrap">{item.text}</span>
            </a>
          </li>
        ))}
      </ul>
      {!apiKey && (
        <section class="section">
          <p class="muted small">
            Joke Check and Practice need a Gemini API key. <a href="#/settings">Add it in Settings.</a>
          </p>
        </section>
      )}
    </>
  );
}
