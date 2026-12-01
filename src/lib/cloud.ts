// Firebase: Google sign-in + Firestore sync. Loaded after first paint so the app opens fast.
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  initializeFirestore,
  onSnapshot,
  orderBy,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  setDoc,
  where,
  writeBatch,
  increment,
  type Unsubscribe,
} from 'firebase/firestore';
import { firebaseConfig } from './firebase-config';
import { read, write } from './storage';
import { readLog, readNotes, readTasks, setRemote, type Entry, type Note, type Task } from './data';
import { readSchool, type SchoolItem } from './school';
import { xpOf } from './xp';
import { subId, type Reminders } from './push';

export type Account = { name: string; email: string } | null;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

const HISTORY_MS = 2 * 365 * 24 * 60 * 60 * 1000;
const KEEP_DONE_TASKS_MS = 7 * 24 * 60 * 60 * 1000;

const standalone =
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

let unsubs: Unsubscribe[] = [];

// Firestore rejects undefined fields.
function clean<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

function errorText(err: unknown) {
  const code = (err as { code?: string }).code ?? '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return '';
  if (code === 'auth/network-request-failed') return 'No connection. Try again when you are online.';
  if (code === 'auth/unauthorized-domain') return 'Sign-in is not allowed on this address yet.';
  if (code === 'auth/operation-not-allowed') return 'Google sign-in is not switched on in Firebase yet.';
  return 'Sign-in failed. ' + (code || String(err));
}

function connect(user: User) {
  const uid = user.uid;
  const entries = collection(db, 'users', uid, 'entries');
  const tasks = collection(db, 'users', uid, 'tasks');
  const notes = collection(db, 'users', uid, 'notes');
  const school = collection(db, 'users', uid, 'school');
  const me = doc(db, 'users', uid);

  // Upload what was done on this device before signing in (once per account).
  if (read<string | null>('syncedUid', null) !== uid) {
    const batch = writeBatch(db);
    readLog().forEach((e) => batch.set(doc(entries, e.id), clean(e)));
    readTasks().forEach((t) => batch.set(doc(tasks, t.id), clean(t)));
    readNotes().forEach((n) => batch.set(doc(notes, n.id), clean(n)));
    readSchool().forEach((i) => batch.set(doc(school, i.id), clean(i)));
    batch.commit().catch(() => {});
    write('syncedUid', uid);
  }

  setRemote({
    putEntry: (e: Entry) => void setDoc(doc(entries, e.id), clean(e)).catch(() => {}),
    putTask: (t: Task) => void setDoc(doc(tasks, t.id), clean(t)).catch(() => {}),
    deleteTask: (id: string) => void deleteDoc(doc(tasks, id)).catch(() => {}),
    putNote: (n: Note) => void setDoc(doc(notes, n.id), clean(n)).catch(() => {}),
    deleteNote: (id: string) => void deleteDoc(doc(notes, id)).catch(() => {}),
    putSchool: (i: SchoolItem) => void setDoc(doc(school, i.id), clean(i)).catch(() => {}),
    deleteSchool: (id: string) => void deleteDoc(doc(school, id)).catch(() => {}),
    addXp: (amount: number) => void setDoc(me, { xp: increment(amount) }, { merge: true }).catch(() => {}),
  });

  unsubs.push(
    onSnapshot(query(entries, where('at', '>=', Date.now() - HISTORY_MS), orderBy('at')), (snap) => {
      write(
        'log',
        snap.docs.map((d) => d.data() as Entry),
      );
    }),
    onSnapshot(tasks, (snap) => {
      const all = snap.docs.map((d) => d.data() as Task);
      const cutoff = Date.now() - KEEP_DONE_TASKS_MS;
      all.filter((t) => t.done && (t.doneAt ?? 0) < cutoff).forEach((t) => void deleteDoc(doc(tasks, t.id)));
      write(
        'tasks',
        all.filter((t) => !(t.done && (t.doneAt ?? 0) < cutoff)).sort((a, b) => a.createdAt - b.createdAt),
      );
    }),
    // XP is one counter on the user document. Missing (older accounts): start it from the activity log.
    onSnapshot(me, (snap) => {
      const data = snap.data();
      if (data?.reminders) write('reminders', data.reminders);
      const xp = data?.xp;
      if (typeof xp === 'number') write('xp', xp);
      else if (!snap.metadata.fromCache)
        void setDoc(me, { xp: readLog().reduce((s, e) => s + xpOf(e), 0) }, { merge: true }).catch(() => {});
    }),
    onSnapshot(school, (snap) => {
      write(
        'school',
        snap.docs.map((d) => d.data() as SchoolItem).sort((a, b) => a.date - b.date),
      );
    }),
    onSnapshot(notes, (snap) => {
      write(
        'notes',
        snap.docs.map((d) => d.data() as Note).sort((a, b) => b.updatedAt - a.updatedAt),
      );
    }),
  );
}

function disconnect() {
  unsubs.forEach((u) => u());
  unsubs = [];
  setRemote(null);
}

export function start() {
  getRedirectResult(auth).catch((err) => write('authError', errorText(err)));

  onAuthStateChanged(auth, (user) => {
    disconnect();
    if (user) {
      write<Account>('account', { name: user.displayName ?? '', email: user.email ?? '' });
      write('authError', '');
      connect(user);
    } else {
      write<Account>('account', null);
    }
  });
}

export async function signIn() {
  write('authError', '');
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    // Popups are unreliable in an installed iPhone app, so use a full-page redirect there.
    if (standalone) await signInWithRedirect(auth, provider);
    else await signInWithPopup(auth, provider);
  } catch (err) {
    if ((err as { code?: string }).code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, provider);
      return;
    }
    write('authError', errorText(err));
  }
}

/* ---------- Push reminders ---------- */

function userRef() {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in first, so Prime knows where to send reminders.');
  return doc(db, 'users', uid);
}

/** Save this device's push subscription and the reminder settings. */
export async function enablePush(sub: PushSubscriptionJSON, reminders: Reminders) {
  const me = userRef();
  if (!sub.endpoint) throw new Error('This device did not give a push address.');
  await setDoc(doc(me, 'push', subId(sub.endpoint)), {
    endpoint: sub.endpoint,
    keys: sub.keys,
    device: navigator.userAgent.slice(0, 120),
    createdAt: Date.now(),
  });
  await setDoc(me, { reminders }, { merge: true });
  write('reminders', reminders);
}

export async function disablePush(endpoint: string | undefined) {
  const me = userRef();
  if (endpoint) await deleteDoc(doc(me, 'push', subId(endpoint)));
}

export async function saveReminders(reminders: Reminders) {
  write('reminders', reminders);
  await setDoc(userRef(), { reminders }, { merge: true });
}

export async function signOut() {
  disconnect();
  await fbSignOut(auth);
  // Your data stays in your account; this device starts clean.
  write('log', []);
  write('tasks', []);
  write('notes', []);
  write('school', []);
  write('xp', null);
  write('syncedUid', null);
}
