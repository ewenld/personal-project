// Reminders (Ewen, 06/12): a notification 20 min before the start of the sleep window, and « Bien dormi ? »
// at its end when the night isn't saved yet.
// Pure, no browser access. The server side is in supabase/schema.sql (« Rappel du coucher »).
import type { Bounds } from './types.ts';
import type { InstallPlatform } from './install.ts';
import type { ReminderPrefs } from '../data/push.ts';
import { fmtBorne } from './time.ts';

/** Minutes before bedtime (bounds.start). Same value in supabase/schema.sql (rappels_a_envoyer). */
export const REMIND_BEFORE = 20;

/** Time of the reminder, in minutes since midnight: 22:00 → 21:40, 00:10 → 23:50. */
export function reminderMinute(bounds: Bounds): number {
  return (((bounds.start - REMIND_BEFORE) % 1440) + 1440) % 1440;
}

export const reminderText = (bounds: Bounds) => fmtBorne(reminderMinute(bounds));

/** Time of the morning « Bien dormi ? »: the end of the window. Same in supabase/schema.sql (rappels_a_envoyer). */
export const morningText = (bounds: Bounds) => fmtBorne(bounds.end);

/**
 * What the reminder switch can do on this phone:
 * - on / off: works here
 * - install-first: iPhone in Safari or Chrome: web notifications only work from the home-screen app (iOS 16.4+)
 * - denied: the person refused notifications for Slip (to change in the phone settings)
 * - unsupported: this browser has no web push
 */
export type ReminderStatus = 'on' | 'off' | 'install-first' | 'denied' | 'unsupported';

export interface ReminderEnv {
  platform: InstallPlatform;
  /** 'PushManager' in window, a service worker and Notification exist */
  pushSupported: boolean;
  permission: NotificationPermission | null;
  /** this phone has a push subscription */
  subscribed: boolean;
}

export function reminderStatus({ platform, pushSupported, permission, subscribed }: ReminderEnv): ReminderStatus {
  const ios = platform === 'ios-safari' || platform === 'ios-chrome' || platform === 'ios-other';
  if (ios) return 'install-first';
  if (!pushSupported) return 'unsupported';
  if (permission === 'denied') return 'denied';
  return subscribed && permission === 'granted' ? 'on' : 'off';
}

/**
 * The choices of this phone after touching one switch. When notifications were off, turning on the evening or the
 * morning reminder leaves the other one off, but the comments come with it (on by default for everyone, Ewen 23/12),
 * unless the person had turned them off.
 */
export function nextPrefs(on: boolean, prefs: ReminderPrefs, kind: keyof ReminderPrefs, value: boolean): ReminderPrefs {
  const from = on ? prefs : { evening: false, morning: false, comments: prefs.comments };
  return { ...from, [kind]: value };
}
