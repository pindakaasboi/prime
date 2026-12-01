// Sends Prime's push reminders. Runs every hour on GitHub Actions (.github/workflows/reminders.yml).
//
// Needs these environment variables (GitHub repo secrets):
//   FIREBASE_SERVICE_ACCOUNT  the service account JSON from the Firebase console
//   VAPID_PRIVATE_KEY         private half of the key pair whose public half is in src/lib/push.ts
//
// For each account with reminders on, it checks the local time in that person's timezone and:
//   - daily reminder: at their chosen hour, if nothing is done yet today
//   - streak warning: at 21:00, if nothing is done today and a streak is at stake
// Each kind is sent at most once a day. Run with --dry-run to only print what would be sent.

import { readFileSync } from 'node:fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import * as webpush from 'web-push';

const DRY = process.argv.includes('--dry-run');
const TEST = process.argv.includes('--test') || process.env.MODE === 'test'; // send a test push to every device now
const SITE = 'https://primeup.web.app';
const VAPID_PUBLIC_KEY = readFileSync(new URL('../src/lib/push.ts', import.meta.url), 'utf8').match(
  /VAPID_PUBLIC_KEY =\s*'([^']+)'/,
)[1];
const DEFAULTS = { daily: true, hour: 16, streakWarning: true, timezone: 'Europe/Amsterdam' };
const WINDOW_HOURS = 3; // GitHub's cron can run late; still send if we're within this window
const DAY = 24 * 60 * 60 * 1000;

function need(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

/** Report a problem so it shows on the run's summary page (never prints secret values). */
function fail(message) {
  console.log(`::error::${message}`);
  process.exit(1);
}

let serviceAccount;
try {
  serviceAccount = JSON.parse(need('FIREBASE_SERVICE_ACCOUNT').trim());
} catch (err) {
  fail(
    err.message.startsWith('Missing')
      ? 'Secret FIREBASE_SERVICE_ACCOUNT is empty or missing.'
      : 'Secret FIREBASE_SERVICE_ACCOUNT is not valid JSON. Paste the whole file, from { to }.',
  );
}
if (serviceAccount.project_id !== 'prime-m4b3v')
  fail(`FIREBASE_SERVICE_ACCOUNT is for project "${serviceAccount.project_id}", expected "prime-m4b3v".`);

const vapidPrivate = (process.env.VAPID_PRIVATE_KEY ?? '').trim().replace(/^"|"$/g, '');
if (!vapidPrivate) fail('Secret VAPID_PRIVATE_KEY is empty or missing.');
try {
  webpush.setVapidDetails(SITE, VAPID_PUBLIC_KEY, vapidPrivate);
} catch (err) {
  fail(`VAPID_PRIVATE_KEY is not accepted (${err.message}). Paste only the privateKey value, without quotes.`);
}

try {
  initializeApp({ credential: cert(serviceAccount) });
} catch (err) {
  fail(`FIREBASE_SERVICE_ACCOUNT is incomplete (${err.message}). Paste the whole downloaded file.`);
}
const db = getFirestore();

/** Local date (YYYY-MM-DD) and hour for a moment in a timezone. */
function localParts(ms, timeZone) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(ms))
      .map((x) => [x.type, x.value]),
  );
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function dailyMessage(streak) {
  if (streak > 0)
    return {
      title: `Day ${streak + 1} is waiting`,
      body: pick([
        `Keep your ${streak}-day streak going. One small thing is enough.`,
        `${streak} days in a row. Two minutes today keeps it alive.`,
      ]),
    };
  return {
    title: 'One small thing',
    body: pick([
      'Nothing done yet today. A 2-minute task is enough to start.',
      'Before you open TikTok: one small thing first?',
      'Start a 15-minute focus session. That is all.',
    ]),
  };
}

function streakMessage(streak) {
  return {
    title: `Your ${streak}-day streak ends at midnight`,
    body: pick(['One 2-minute task saves it.', 'A short focus session or a quick task keeps it going.']),
  };
}

/** Streak up to yesterday (today isn't done, or we wouldn't be sending). */
function streakBefore(today, days, timeZone, now) {
  let streak = 0;
  for (let i = 1; i < 400; i++) {
    if (!days.has(localParts(now - i * DAY, timeZone).day)) break;
    streak++;
  }
  return streak;
}

async function run() {
  const now = Date.now();
  const subs = await db.collectionGroup('push').get();
  const byUser = new Map();
  for (const d of subs.docs) {
    const uid = d.ref.parent.parent.id;
    if (!byUser.has(uid)) byUser.set(uid, []);
    byUser.get(uid).push(d);
  }
  console.log(`::notice::${byUser.size} account(s) with reminders on`);

  for (const [uid, devices] of byUser) {
    const userRef = db.doc(`users/${uid}`);
    const user = (await userRef.get()).data() ?? {};
    const r = { ...DEFAULTS, ...user.reminders };
    const { day: today, hour } = localParts(now, r.timezone);
    const sent = user.lastPush ?? {};

    // School reminders (from Magister) go out even if today is already done.
    if (!TEST) {
      const school = await userRef
        .collection('school')
        .where('date', '>=', now - DAY)
        .where('date', '<=', now + 4 * DAY)
        .get();
      const schoolSent = { ...(sent.school ?? {}) }; // copy, so we can tell if something changed
      const items = school.docs.map((d) => d.data());
      const dayIndex = (ms) => Math.round((Date.parse(localParts(ms, r.timezone).day) - Date.parse(today)) / DAY);
      const tests = items.filter((i) => i.kind !== 'homework');

      // 19:00, the evening before: tests tomorrow + what to bring.
      if (hour >= 19 && hour < 22 && schoolSent.evening !== today) {
        const testsTomorrow = tests.filter((t) => dayIndex(t.date) === 1);
        const bring = items.filter((i) => i.sort === 'bring' && dayIndex(i.date) === 1);
        const bringText = bring.length ? `Bring: ${bring.map((b) => b.short || b.text).join(', ')}.` : '';
        let msg = null;
        if (testsTomorrow.length)
          msg = {
            title: `${testsTomorrow.map((t) => t.subject).join(' + ')} ${testsTomorrow.length > 1 ? 'tests' : 'test'} tomorrow`,
            body: `A quick review tonight beats cramming at breakfast. ${bringText}`.trim(),
          };
        else if (bring.length) msg = { title: 'Pack your bag for tomorrow', body: bringText };
        if (msg) {
          await send(devices, msg, 'prime-evening');
          schoolSent.evening = today;
        }
      }

      // At their reminder hour, 3 days before a test: time to start.
      if (hour >= r.hour && hour < r.hour + WINDOW_HOURS) {
        for (const t of tests.filter((t) => dayIndex(t.date) === 3 && !schoolSent[`${t.id}-3d`])) {
          await send(
            devices,
            { title: `${t.subject} test in 3 days`, body: t.planned ? 'Your study plan is in Today.' : 'Open Prime and tap Plan to split it into small steps.' },
            `prime-test-${t.id}`,
          );
          schoolSent[`${t.id}-3d`] = today;
        }
      }
      if (JSON.stringify(schoolSent) !== JSON.stringify(sent.school ?? {}) && !DRY)
        await userRef.set({ lastPush: { school: schoolSent } }, { merge: true });
    }

    const recent = await userRef.collection('entries').where('at', '>=', now - 400 * DAY).get();
    const days = new Set(recent.docs.map((d) => localParts(d.get('at'), r.timezone).day));
    if (days.has(today) && !TEST) continue; // already did something today

    const streak = streakBefore(today, days, r.timezone, now);
    let kind = null;
    if (TEST) kind = 'test';
    else if (r.streakWarning && streak > 0 && hour >= 21 && hour < 21 + WINDOW_HOURS && sent.streak !== today)
      kind = 'streak';
    else if (r.daily && hour >= r.hour && hour < r.hour + WINDOW_HOURS && sent.daily !== today && sent.streak !== today)
      kind = 'daily';
    if (!kind) continue;

    const msg =
      kind === 'test'
        ? { title: 'Prime test', body: 'Reminders work. You will get the real ones at the times you picked.' }
        : kind === 'streak'
          ? streakMessage(streak)
          : dailyMessage(streak);
    console.log(`${uid.slice(0, 6)}…: ${kind} at ${hour}:00 (${r.timezone}), ${devices.length} device(s)`);
    await send(devices, msg, `prime-${kind}`);
    if (!TEST && !DRY) await userRef.set({ lastPush: { [kind]: today } }, { merge: true });
  }
}

/** Push one message to all of someone's devices. Removes devices that are gone. */
async function send(devices, msg, tag) {
  if (DRY) return console.log(`  would send: ${msg.title}`);
  const payload = JSON.stringify({ ...msg, tag, url: '/#/today' });
  for (const d of devices) {
    const { endpoint, keys } = d.data();
    try {
      await webpush.sendNotification({ endpoint, keys }, payload, { TTL: 60 * 60 * 3 });
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) {
        await d.ref.delete(); // the device unsubscribed or the app was removed
        console.log('  removed an expired device');
      } else console.log(`::warning::Send failed: ${err.statusCode ?? ''} ${String(err.body ?? err.message).slice(0, 200)}`);
    }
  }
}

run()
  .then(() => console.log(`::notice::Done. Mode: ${TEST ? 'test' : 'normal'}.`))
  .catch((err) => {
    console.error(err);
    fail(`${err.code ?? ''} ${err.message ?? err}`.trim().split('\n')[0].slice(0, 300));
  });
