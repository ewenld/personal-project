import type { SupabaseClient } from '@supabase/supabase-js';
import { App } from './App.tsx';
import { createLocalRepository } from './data/localRepository.ts';
import { supabase } from './data/supabase.ts';
import { useAccount } from './hooks/useAccount.ts';
import { NameStep, SignIn } from './components/SignIn.tsx';
import { OpenInBrowser } from './components/OpenInBrowser.tsx';
import { useInstallPrompt } from './hooks/useInstallPrompt.ts';
import { useEffect, useRef, useState } from 'react';
import { AdminPage, isAdminUrl } from './components/AdminPage.tsx';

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

  // On a phone, in a browser, signed out (Ewen, 05/12: friends get the invite on Messenger). Inside Messenger
  // (or Instagram…), the first screen is the tutorial to leave it for Safari or Chrome (OpenInBrowser). In
  // Safari or Chrome, the add-to-home-screen guide of the library opens first, over the e-mail, at every opening
  // (not just once). The sign-in then happens in the app: on iPhone, Safari and the home-screen app don't share
  // the session, and the invite stays in the address that is added (takeInviteFromUrl).
  // Already signed in in a phone browser: the guide opens once, at the next opening.
  const session = account.session;
  const named = !!account.profile?.name;
  const signedOut = session !== undefined && !session;
  const [stayInApp, setStayInApp] = useState(false);
  // Back office (Ewen, 20/12): the app's address with ?admin, once signed in.
  const [admin, setAdmin] = useState(isAdminUrl);
  const leaveApp = install.inApp && !stayInApp && signedOut;
  const installFirst = install.inBrowserOnPhone && !install.inApp && signedOut;
  const { ask, open } = install;
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    if (installFirst || (ask && !!session && named && !newcomer)) {
      opened.current = true;
      open();
    }
  }, [ask, installFirst, session, named, newcomer, open]);

  if (account.session === undefined) return <main className="app" />;
  if (leaveApp) return <OpenInBrowser platform={install.platform} onStay={() => setStayInApp(true)} />;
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
  if (admin) {
    return <AdminPage sb={sb} onExit={() => { window.history.replaceState(null, '', import.meta.env.BASE_URL); setAdmin(false); }} />;
  }
  return <App key={account.session.user.id} repo={account.repo} account={account}
    onboarding={newcomer ? { onDone: () => setNewcomer(false) } : undefined} />;
}
