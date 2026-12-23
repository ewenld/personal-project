// Web Push subscription of this phone, saved in Supabase (supabase/schema.sql, « Rappels »).
import type { SupabaseClient } from '@supabase/supabase-js';
import { messageOf } from './supabase.ts';

/** What this phone wants: the evening reminder (20 min before bedtime), the morning one (« Bien dormi ? »), the comments on your night. */
export interface ReminderPrefs {
  evening: boolean;
  morning: boolean;
  comments: boolean;
}

export const pushSupported = (): boolean =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export const permission = (): NotificationPermission | null => ('Notification' in window ? Notification.permission : null);

/** The service worker, or null when there is none (npm run dev, old browser). Waits 5 s at most. */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!pushSupported()) return null;
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((r) => setTimeout(() => r(null), 5000)),
  ]);
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await registration();
  return reg ? reg.pushManager.getSubscription() : null;
}

function keyBytes(b64url: string): ArrayBuffer {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64url.length % 4)) % 4);
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer as ArrayBuffer;
}

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris';

/** Asks for the permission, subscribes this phone and saves it with its choices. Resolves with an error message or null. */
export async function enableReminder(sb: SupabaseClient, prefs: ReminderPrefs): Promise<string | null> {
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return 'Notifications refusées. Autorise-les pour Slip dans les réglages du téléphone.';
    const reg = await registration();
    if (!reg) return 'Les notifications ne marchent pas ici. Ouvre Slip depuis ton écran d’accueil.';
    const { data: key, error } = await sb.rpc('push_public_key');
    if (error) return messageOf(error);
    if (!key) return 'Le rappel n’est pas encore prêt de notre côté. Réessaie plus tard.';
    let sub = await reg.pushManager.getSubscription();
    // An old subscription made with another key can't be reused.
    if (sub) {
      const old = sub.options.applicationServerKey;
      const same = old && btoa(String.fromCharCode(...new Uint8Array(old))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') === key;
      if (!same) { await sub.unsubscribe(); sub = null; }
    }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
    const j = sub.toJSON();
    const { error: e2 } = await sb.rpc('save_push', {
      p_endpoint: sub.endpoint, p_p256dh: j.keys?.p256dh ?? '', p_auth: j.keys?.auth ?? '', p_tz: timeZone(),
      p_evening: prefs.evening, p_morning: prefs.morning, p_comments: prefs.comments,
    });
    return e2 ? messageOf(e2) : null;
  } catch (e) {
    return messageOf(e);
  }
}

/** Stops the reminders on this phone. Resolves with an error message or null. */
export async function disableReminder(sb: SupabaseClient): Promise<string | null> {
  try {
    const sub = await currentSubscription();
    if (!sub) return null;
    const { error } = await sb.rpc('drop_push', { p_endpoint: sub.endpoint });
    if (error) return messageOf(error);
    await sub.unsubscribe();
    return null;
  } catch (e) {
    return messageOf(e);
  }
}

/** Same phone, maybe a new time zone or a renewed subscription: saves it again, quietly. */
export async function refreshReminder(sb: SupabaseClient, prefs: ReminderPrefs): Promise<void> {
  try {
    const sub = await currentSubscription();
    if (!sub || permission() !== 'granted') return;
    const j = sub.toJSON();
    await sb.rpc('save_push', {
      p_endpoint: sub.endpoint, p_p256dh: j.keys?.p256dh ?? '', p_auth: j.keys?.auth ?? '', p_tz: timeZone(),
      p_evening: prefs.evening, p_morning: prefs.morning, p_comments: prefs.comments,
    });
  } catch {
    /* next time */
  }
}
