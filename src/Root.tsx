import type { SupabaseClient } from '@supabase/supabase-js';
import { App } from './App.tsx';
import { createLocalRepository } from './data/localRepository.ts';
import { supabase } from './data/supabase.ts';
import { useAccount } from './hooks/useAccount.ts';
import { NameStep, SignIn } from './components/SignIn.tsx';
import { OpenInBrowser } from './components/OpenInBrowser.tsx';
import { InstallStep } from './components/InstallStep.tsx';
import { useInstallPrompt } from './hooks/useInstallPrompt.ts';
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

  // On a phone, in a browser, signed out (Ewen, 05/12: friends get the link on Messenger): Messenger is left
  // for Safari or Chrome first (OpenInBrowser), then a screen asks to add Slip to the home screen before the
  // e-mail, every time, not just once (InstallStep). The sign-in then happens in the app: on iPhone, Safari and
  // the home-screen app don't share the session, and the invite stays in the address that is added
  // (takeInviteFromUrl). Already signed in in a phone browser: the guide opens once, at the next opening.
  const session = account.session;
  const named = !!account.profile?.name;
  const signedOut = session !== undefined && !session;
  const [stayInApp, setStayInApp] = useState(false);
  const [later, setLater] = useState(false);
  const leaveApp = install.inApp && !stayInApp && signedOut;
  const installFirst = install.inBrowserOnPhone && !install.inApp && !later && signedOut;
  const { ask, open } = install;
  useEffect(() => {
    if (ask && (installFirst || (!!session && named && !newcomer))) open();
  }, [ask, installFirst, session, named, newcomer, open]);

  if (account.session === undefined) return <main className="app" />;
  if (leaveApp) return <OpenInBrowser platform={install.platform} onStay={() => setStayInApp(true)} />;
  if (installFirst) return <InstallStep platform={install.platform} onInstall={open} onLater={() => setLater(true)} />;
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
