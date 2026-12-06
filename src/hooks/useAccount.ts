// Online account: sign-in by e-mail (6-digit code or magic link), profile, pending invite.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { messageOf } from '../data/supabase.ts';
import { createSupabaseRepository } from '../data/supabaseRepository.ts';
import { clearPendingInvite, createSocial, pendingInvite, type Profile } from '../data/social.ts';
import { squarePhoto } from '../data/photo.ts';

export function useAccount(sb: SupabaseClient) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** bumped when you join a group from a link, so the list reloads */
  const [groupsVersion, setGroupsVersion] = useState(0);
  const userId = session?.user.id ?? null;

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [sb]);

  const repo = useMemo(() => (userId ? createSupabaseRepository(sb, userId) : null), [sb, userId]);
  const social = useMemo(() => (userId ? createSocial(sb, userId) : null), [sb, userId]);

  const loadProfile = useCallback(() => {
    if (!social) return;
    setProfileError(null);
    social.profile().then(setProfile, (e: Error) => setProfileError(e.message));
  }, [social]);

  useEffect(() => {
    setProfile(null);
    loadProfile();
  }, [loadProfile]);

  // Once signed in with a name, accept the invite the person came with.
  useEffect(() => {
    const code = pendingInvite();
    if (!social || !profile?.name || !code) return;
    if (code === profile.inviteCode) {
      clearPendingInvite();
      return;
    }
    social.joinGroup(code).then(
      (g) => {
        clearPendingInvite();
        setNotice(`Tu as rejoint le groupe « ${g.name} ». Retrouvez-vous dans le classement.`);
        setGroupsVersion((v) => v + 1);
      },
      (e: Error) => {
        if (!/connexion/i.test(e.message)) clearPendingInvite();
        setNotice(e.message);
      },
    );
  }, [social, profile]);

  const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}`;

  return {
    sb,
    /** undefined while loading */
    session,
    email: session?.user.email ?? '',
    profile,
    profileError,
    retryProfile: loadProfile,
    repo,
    social,
    notice,
    groupsVersion,
    dismissNotice: () => setNotice(null),
    /** Sends the e-mail with the code and the link. Resolves with an error message or null. */
    async sendCode(email: string): Promise<string | null> {
      const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: redirectTo } });
      return error ? messageOf(error) : null;
    },
    async verifyCode(email: string, code: string): Promise<string | null> {
      const { error } = await sb.auth.verifyOtp({ email: email.trim(), token: code.replace(/\s/g, ''), type: 'email' });
      return error ? messageOf(error) : null;
    },
    async rename(name: string): Promise<string | null> {
      if (!social) return 'Connecte-toi d’abord.';
      try {
        await social.rename(name);
        setProfile((p) => (p ? { ...p, name: name.trim() } : p));
        return null;
      } catch (e) {
        return (e as Error).message;
      }
    },
    /** New profile photo from a picked file. Resolves with an error message or null. */
    async setPhoto(file: File): Promise<string | null> {
      if (!social) return 'Connecte-toi d’abord.';
      try {
        const photo = await social.setPhoto(await squarePhoto(file));
        setProfile((p) => (p ? { ...p, photo } : p));
        return null;
      } catch (e) {
        return (e as Error).message;
      }
    },
    async removePhoto(): Promise<string | null> {
      if (!social) return 'Connecte-toi d’abord.';
      try {
        await social.removePhoto();
        setProfile((p) => (p ? { ...p, photo: null } : p));
        return null;
      } catch (e) {
        return (e as Error).message;
      }
    },
    signOut() {
      void sb.auth.signOut();
    },
  };
}

export type Account = ReturnType<typeof useAccount>;
