import type { SupabaseClient } from '@supabase/supabase-js';
import { App } from './App.tsx';
import { createLocalRepository } from './data/localRepository.ts';
import { supabase } from './data/supabase.ts';
import { useAccount } from './hooks/useAccount.ts';
import { NameStep, SignIn } from './components/SignIn.tsx';
import { useInstallPrompt } from './hooks/useInstallPrompt.ts';
import { pendingInvite } from './data/social.ts';
import { useEffect, useState } from 'react';

const localRepo = createLocalRepository();

/** Offline (no Supabase configured): the app as before, data in the browser. Online: sign-in first. */
export function Root() {
  return supabase ? <Online sb={supabase} /> : <App repo={localRepo} />;
}

function Online({ sb }: { sb: SupabaseClient }) {
  const account = useAccount(sb);
  const install = useInstallPrompt();
  // Set when the person picks their name: the sleep-window step comes next.
  const [newcomer, setNewcomer] = useState(false);

  // First visit on a phone: the add-to-home-screen guide opens over the sign-in screen, so the
  // sign-in happens in the app (on iPhone, Safari and the home-screen app don't share the session).
  // Someone who came with an invite link signs in here first, so the invite isn't lost, and gets
  // the guide right after (after the name and the sleep window for a new account).
  const session = account.session;
  const named = !!account.profile?.name;
  const invited = pendingInvite() !== null;
  const installMoment = session === null ? !invited : !!session && named && !newcomer && !invited;
  const { ask, open } = install;
  useEffect(() => {
    if (ask && installMoment) open();
  }, [ask, installMoment, open]);

  if (account.session === undefined) return <main className="app" />;
  if (!account.session) {
    return <SignIn sendCode={account.sendCode} verifyCode={account.verifyCode}
      onShowInstall={install.inBrowserOnPhone ? install.open : undefined} />;
  }
  if (account.profileError) {
    return (
      <main className="app auth">
        <p className="err">{account.profileError}</p>
        <button className="btn primary" onClick={account.retryProfile}>Réessayer</button>
        <button className="link left" onClick={account.signOut}>Se déconnecter</button>
      </main>
    );
  }
  if (!account.profile || !account.repo) return <main className="app" />;
  if (!account.profile.name) {
    return <NameStep onSave={async (n) => { const err = await account.rename(n); if (!err) setNewcomer(true); return err; }} onSignOut={account.signOut}
      photo={account.profile.photo} onPickPhoto={account.setPhoto} onRemovePhoto={account.removePhoto} />;
  }
  return <App key={account.session.user.id} repo={account.repo} account={account}
    onboarding={newcomer ? { onDone: () => setNewcomer(false) } : undefined} />;
}
