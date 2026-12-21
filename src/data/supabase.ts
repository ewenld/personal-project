import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ONLINE, SUPABASE_KEY, SUPABASE_URL, STORAGE_PREFIX } from '../config';

/** The one Supabase client of the app, or null in offline mode. */
export const supabase: SupabaseClient | null = ONLINE
  ? createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: `${STORAGE_PREFIX}/auth` },
    })
  : null;

/** Turns a Supabase error into a message for the user (our SQL raises French messages). */
export function messageOf(e: unknown): string {
  const m = (e as { message?: string } | null)?.message ?? '';
  if (!m || /fetch|network|Failed to fetch|Load failed/i.test(m)) return 'Pas de connexion. Réessaie dans un instant.';
  if (/rate limit|security purposes/i.test(m)) return 'Trop de demandes. Attends une minute puis réessaie.';
  if (/expired|invalid/i.test(m) && /token|otp/i.test(m)) return 'Code incorrect ou expiré.';
  return m;
}
