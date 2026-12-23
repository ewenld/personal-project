// The notification switches of this phone (Profil › Paramètres, and the offer on the home screen):
// the evening one, 20 min before bedtime, the morning « Bien dormi ? », and the comments on your night (Ewen, 23/12).
import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  currentSubscription, disableReminder, enableReminder, permission, pushSupported, refreshReminder, type ReminderPrefs,
} from '../data/push.ts';
import { detectPlatform } from './useInstallPrompt.ts';
import { reminderStatus, type ReminderStatus } from '../domain/reminder.ts';
import { STORAGE_PREFIX } from '../config';

const OFFER_KEY = `${STORAGE_PREFIX}/reminder-offer-seen`;
const PREFS_KEY = `${STORAGE_PREFIX}/reminders`;
const ALL: ReminderPrefs = { evening: true, morning: true, comments: true };
const NONE: ReminderPrefs = { evening: false, morning: false, comments: false };

function readPrefs(): ReminderPrefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null') as Partial<ReminderPrefs> | null;
    return p ? { evening: p.evening !== false, morning: p.morning !== false, comments: p.comments !== false } : ALL;
  } catch {
    return ALL;
  }
}

function writePrefs(p: ReminderPrefs) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* ignore */ }
}

export function useBedtimeReminder(sb: SupabaseClient | null) {
  const [status, setStatus] = useState<ReminderStatus | null>(null);
  const [prefs, setPrefs] = useState(readPrefs);
  const [busy, setBusy] = useState(false);
  const [offerSeen, setOfferSeen] = useState(() => {
    try { return localStorage.getItem(OFFER_KEY) === '1'; } catch { return true; }
  });

  const read = useCallback(async () => {
    const supported = pushSupported();
    const sub = supported ? await currentSubscription() : null;
    setStatus(reminderStatus({ platform: detectPlatform(), pushSupported: supported, permission: supported ? permission() : null, subscribed: !!sub }));
  }, []);

  useEffect(() => {
    void read();
    if (sb) void refreshReminder(sb, readPrefs());
  }, [read, sb]);

  const dismissOffer = useCallback(() => {
    try { localStorage.setItem(OFFER_KEY, '1'); } catch { /* ignore */ }
    setOfferSeen(true);
  }, []);

  /** Saves the choices of this phone: subscribes if one is on, unsubscribes if all are off. Resolves with an error message or null. */
  const apply = useCallback(async (next: ReminderPrefs): Promise<string | null> => {
    if (!sb) return 'Connecte-toi d’abord.';
    setBusy(true);
    const err = next.evening || next.morning || next.comments ? await enableReminder(sb, next) : await disableReminder(sb);
    setBusy(false);
    dismissOffer();
    if (!err) { writePrefs(next); setPrefs(next); }
    await read();
    return err;
  }, [sb, read, dismissOffer]);

  const on = status === 'on';
  return {
    /** null while reading */
    status,
    busy,
    /** what each switch shows */
    evening: on && prefs.evening,
    morning: on && prefs.morning,
    comments: on && prefs.comments,
    /** One switch. From « off », turning one on leaves the others off. */
    set: (kind: keyof ReminderPrefs, value: boolean) =>
      apply(on ? { ...prefs, [kind]: value } : { ...NONE, [kind]: value }),
    /** The offer on the home screen: all on. */
    enableAll: () => apply(ALL),
    /** the one-time offer on the home screen: online, on a phone where it can work, not on yet */
    showOffer: !!sb && !offerSeen && status === 'off',
    dismissOffer,
  };
}

export type BedtimeReminder = ReturnType<typeof useBedtimeReminder>;
