import { useState } from 'preact/hooks';
import { useStored } from '../lib/storage';
import { applyTheme, type ThemeSetting } from '../lib/theme';
import { Segmented } from '../components/Segmented';
import type { Account } from '../lib/cloud';
import { RemindersSettings } from '../components/RemindersSettings';
import { MagisterSettings } from '../components/MagisterSettings';
import { errorMessage, testKey } from '../lib/gemini';

export function Settings() {
  const [theme, setTheme] = useStored<ThemeSetting>('theme', 'system');
  const [savedKey, setSavedKey] = useStored('geminiKey', '');
  const [draft, setDraft] = useState(savedKey);
  const [show, setShow] = useState(false);
  const [account] = useStored<Account>('account', null);
  const [authError] = useStored('authError', '');
  const [checking, setChecking] = useState(false);
  const [keyStatus, setKeyStatus] = useState<{ ok: boolean; text: string } | null>(null);

  async function saveKey() {
    setKeyStatus(null);
    if (!draft) {
      setSavedKey('');
      setKeyStatus({ ok: true, text: 'Key removed.' });
      return;
    }
    setChecking(true);
    try {
      await testKey(draft);
      setSavedKey(draft);
      setKeyStatus({ ok: true, text: 'Key works. AI features are on.' });
    } catch (err) {
      setKeyStatus({ ok: false, text: errorMessage(err) });
    } finally {
      setChecking(false);
    }
  }

  return (
    <>
      <section class="section">
        <h1>Settings</h1>
      </section>

      <section class="section">
        <h2>Account</h2>
        {account ? (
          <>
            <p>
              Signed in as <strong>{account.name || account.email}</strong>
              {account.name && <span class="muted small"> · {account.email}</span>}
            </p>
            <p class="muted small">Your streak and tasks sync between your phone and computer.</p>
            <button type="button" class="link" onClick={() => import('../lib/cloud').then((c) => c.signOut())}>
              Sign out
            </button>
          </>
        ) : (
          <>
            <p class="muted">Sign in with Google to sync your streak and tasks between your phone and computer.</p>
            <button
              type="button"
              class="btn ghost"
              onClick={() => import('../lib/cloud').then((c) => c.signIn())}
            >
              Sign in with Google
            </button>
          </>
        )}
        {authError && <p class="error small">{authError}</p>}
      </section>

      <RemindersSettings />

      <MagisterSettings />

      <section class="section">
        <h2>Gemini API key</h2>
        <p class="muted small">
          Prime uses your own key. It stays on this device and is only sent to Google.{' '}
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
            Get a key
          </a>
        </p>
        <label class="field">
          <span class="sr-only">API key</span>
          <input
            type="text"
            class={show ? '' : 'masked'}
            value={draft}
            autocomplete="off"
            spellcheck={false}
            placeholder="Paste your key"
            onInput={(e) => setDraft((e.target as HTMLInputElement).value.trim())}
          />
        </label>
        <div class="row">
          <button type="button" class="btn" disabled={draft === savedKey || checking} onClick={saveKey}>
            {checking ? 'Checking…' : draft === savedKey && savedKey ? 'Saved' : 'Save'}
          </button>
          <button type="button" class="btn ghost" onClick={() => setShow(!show)}>
            {show ? 'Hide' : 'Show'}
          </button>
        </div>
        {keyStatus && <p class={keyStatus.ok ? 'small' : 'error small'}>{keyStatus.text}</p>}
      </section>

      <section class="section">
        <h2>Theme</h2>
        <Segmented
          label="Theme"
          value={theme}
          options={[
            { value: 'system', label: 'System' },
            { value: 'dark', label: 'Dark' },
            { value: 'light', label: 'Light' },
          ]}
          onChange={(t) => {
            setTheme(t);
            applyTheme(t);
          }}
        />
      </section>

      <section class="section">
        <p class="muted small">Prime 0.10</p>
      </section>
    </>
  );
}
