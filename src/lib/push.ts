// Push reminders: permission, subscription, and settings stored with the account.
import { read } from './storage';

// Public half of the VAPID key pair. The private half lives only in GitHub Secrets.
export const VAPID_PUBLIC_KEY =
  'BMZT_izRj4UsddVqsd1XPrdvKlmqRrruoTbid9bTeCQNLlNy2mHkZxs2jyH0tmxVTQNsJ3dfuhY7h-1AhbDikJ8';

export type Reminders = {
  daily: boolean;
  hour: number; // local hour for the daily nudge
  streakWarning: boolean; // 21:00 if today isn't done and a streak is at stake
  timezone: string;
};

export const DEFAULT_REMINDERS: Reminders = {
  daily: true,
  hour: 16,
  streakWarning: true,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
};

export type PushSupport = 'ok' | 'install' | 'unsupported';

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
const standalone =
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export function pushSupport(): PushSupport {
  // iPhone only allows web push from the app on the home screen.
  if (isIOS && !standalone) return 'install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
    return 'unsupported';
  return 'ok';
}

function keyBytes(base64: string) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Ask permission (must run from a tap) and return this device's push subscription. */
export async function subscribe(): Promise<PushSubscriptionJSON> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notifications are blocked. Allow them in your phone settings.');
  const reg = await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  const sub =
    existing ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }));
  return sub.toJSON();
}

export async function unsubscribe() {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  const endpoint = sub?.endpoint;
  await sub?.unsubscribe();
  return endpoint;
}

/** Show a notification right now, to check that this device can display them. */
export async function testNotification() {
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification('Prime', {
    body: 'Reminders are on. This is what they look like.',
    icon: '/icons/icon-192.png',
    tag: 'prime-test',
  });
}

/** Id of this device's subscription (stable per endpoint). */
export function subId(endpoint: string) {
  let h = 0;
  for (let i = 0; i < endpoint.length; i++) h = (Math.imul(31, h) + endpoint.charCodeAt(i)) | 0;
  return 'd' + (h >>> 0).toString(36);
}

export function readReminders(): Reminders {
  return { ...DEFAULT_REMINDERS, ...read<Partial<Reminders>>('reminders', {}) };
}
