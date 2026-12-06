// The bedtime reminder switch of this phone (Profil › Paramètres, and the offer on the home screen).
import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { currentSubscription, disableReminder, enableReminder, permission, pushSupported, refreshReminder } from '../data/push.ts';
import { detectPlatform } from './useInstallPrompt.ts';
import { reminderStatus, type ReminderStatus } from '../domain/reminder.ts';

const OFFER_KEY = 'sommeil-9h/reminder-offer-seen';

export function useBedtimeReminder(sb: SupabaseClient | null) {
  const [status, setStatus] = useState<ReminderStatus | null>(null);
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
    if (sb) void refreshReminder(sb);
  }, [read, sb]);

  const dismissOffer = useCallback(() => {
    try { localStorage.setItem(OFFER_KEY, '1'); } catch { /* ignore */ }
    setOfferSeen(true);
  }, []);

  /** Turns the reminder on or off. Resolves with an error message or null. */
  const toggle = useCallback(async (on: boolean): Promise<string | null> => {
    if (!sb) return 'Connecte-toi d’abord.';
    setBusy(true);
    const err = on ? await enableReminder(sb) : await disableReminder(sb);
    setBusy(false);
    dismissOffer();
    await read();
    return err;
  }, [sb, read, dismissOffer]);

  return {
    /** null while reading */
    status,
    busy,
    toggle,
    /** the one-time offer on the home screen: online, on a phone where it can work, not on yet */
    showOffer: !!sb && !offerSeen && status === 'off',
    dismissOffer,
  };
}

export type BedtimeReminder = ReturnType<typeof useBedtimeReminder>;
