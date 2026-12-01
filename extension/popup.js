// Prime for Magister: reads your Magister agenda with the session you are already logged in with,
// and hands the items to the Prime web app, which saves them to your account.
// Your Magister password never passes through this extension.

const PRIME = 'https://primeup.web.app/';
const statusEl = document.getElementById('status');
const button = document.getElementById('sync');

function say(text, error = false) {
  statusEl.textContent = text;
  statusEl.className = error ? 'error' : '';
}

/** Runs inside the Magister page, so it can use the page's own login session. */
async function readMagister(days) {
  function findToken() {
    for (const store of [sessionStorage, localStorage]) {
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (!key || !key.startsWith('oidc.user')) continue;
        try {
          const value = JSON.parse(store.getItem(key));
          if (value && value.access_token) return value.access_token;
        } catch {
          /* not JSON */
        }
      }
    }
    return null;
  }

  const token = findToken();
  if (!token) return { error: 'You are not logged in to Magister in this tab. Log in and try again.' };
  const headers = { Authorization: 'Bearer ' + token, Accept: 'application/json' };

  const account = await fetch('/api/account', { headers });
  if (!account.ok) return { error: `Magister did not accept the session (account ${account.status}). Reload Magister and try again.` };
  const person = (await account.json())?.Persoon?.Id;
  if (!person) return { error: 'Could not find your Magister profile.' };

  const day = (d) => d.toISOString().slice(0, 10);
  const from = new Date();
  const to = new Date(Date.now() + days * 864e5);
  const res = await fetch(`/api/personen/${person}/afspraken?van=${day(from)}&tot=${day(to)}`, { headers });
  if (!res.ok) return { error: `Could not read your Magister agenda (${res.status}).` };
  const items = (await res.json())?.Items ?? [];

  const clean = (html) =>
    (html || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/[ \t]+/g, ' ')
      .trim();

  return {
    ok: true,
    items: items
      .map((a) => ({
        id: String(a.Id),
        start: a.Start,
        subject: a.Vakken?.[0]?.Naam || a.Omschrijving || '',
        title: a.Omschrijving || '',
        infoType: a.InfoType ?? 0,
        text: clean(a.Inhoud),
        done: !!a.Afgerond,
      }))
      // Keep tests/quizzes (InfoType 2-5) and anything with homework text.
      .filter((a) => (a.infoType >= 1 && a.infoType <= 5) || a.text),
  };
}

/** Runs inside the Prime page. */
function sendToPrime(items) {
  if (typeof window.__primeImport !== 'function') return { notReady: true };
  return window.__primeImport(items);
}

function waitForLoad(tabId) {
  return new Promise((resolve) => {
    const check = (id, info) => {
      if (id === tabId && info.status === 'complete') {
        chrome.tabs.onUpdated.removeListener(check);
        resolve();
      }
    };
    chrome.tabs.onUpdated.addListener(check);
    chrome.tabs.get(tabId).then((t) => t.status === 'complete' && (chrome.tabs.onUpdated.removeListener(check), resolve()));
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function sync() {
  button.disabled = true;
  try {
    const [magister] = await chrome.tabs.query({ url: 'https://*.magister.net/*' });
    if (!magister) return say('Open Magister in a tab and log in first.', true);

    say('Reading Magister…');
    const [{ result: mg }] = await chrome.scripting.executeScript({
      target: { tabId: magister.id },
      world: 'MAIN',
      func: readMagister,
      args: [28],
    });
    if (!mg?.ok) return say(mg?.error || 'Could not read Magister.', true);

    say(`Found ${mg.items.length} item(s). Sending to Prime…`);
    let [prime] = await chrome.tabs.query({ url: PRIME + '*' });
    if (!prime) prime = await chrome.tabs.create({ url: PRIME, active: false });
    await waitForLoad(prime.id);

    // Prime loads its account code just after the page; give it a moment.
    for (let i = 0; i < 20; i++) {
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: prime.id },
        world: 'MAIN',
        func: sendToPrime,
        args: [mg.items],
      });
      const res = await result;
      if (res && !res.notReady) {
        if (res.error) return say(res.error, true);
        return say(
          `Done.\n${res.tests} test(s), ${res.tasks} new homework task(s), ${res.bring} thing(s) to bring.` +
            (res.signedIn ? '' : '\nTip: sign in to Prime on this computer so it syncs to your phone.'),
        );
      }
      await sleep(500);
    }
    say('Prime did not respond. Open primeup.web.app once, then try again.', true);
  } catch (err) {
    say('Something went wrong: ' + (err?.message || err), true);
  } finally {
    button.disabled = false;
  }
}

button.addEventListener('click', sync);
