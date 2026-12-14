// Online account: sign-in by e-mail (6-digit code or magic link), profile, pending invite.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { messageOf } from '../data/supabase.ts';
import { createSupabaseRepository } from '../data/supabaseRepository.ts';
import { accountInvite, clearPendingInvite, createSocial, inviteRedirect, pendingInvite, type Profile } from '../data/social.ts';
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

  // Once signed in with a name, accept the invite the person came with. It is kept in this browser's
  // storage, and also on the account itself (user_metadata.invite, written at sign-up): the sign-in
  // often ends somewhere else than where the link was opened (magic link opened by the mail app, in
  // another browser, or in Safari instead of the home-screen app), and there the storage is empty.
  const fromAccount = accountInvite(session);
  useEffect(() => {
    const code = pendingInvite() ?? fromAccount;
    if (!social || !profile?.name || !code) return;
    const forget = () => {
      clearPendingInvite();
      if (fromAccount) void sb.auth.updateUser({ data: { invite: null } });
    };
    if (code === profile.inviteCode) {
      forget();
      return;
    }
    social.joinGroup(code).then(
      (g) => {
        forget();
        setNotice(`Tu as rejoint le groupe « ${g.name} ». Retrouvez-vous dans le classement.`);
        setGroupsVersion((v) => v + 1);
      },
      (e: Error) => {
        if (!/connexion/i.test(e.message)) forget();
        setNotice(e.message);
      },
    );
  }, [sb, social, profile, fromAccount]);

  const base = `${window.location.origin}${import.meta.env.BASE_URL}`;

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
      // The invite travels with the e-mail: in the link (back to the app with ?invite=CODE) and on the
      // new account (user_metadata, only set when the account is created).
      const invite = pendingInvite();
      const { error } = await sb.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: inviteRedirect(base, invite), data: invite ? { invite } : undefined },
      });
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
