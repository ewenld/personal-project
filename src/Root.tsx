import type { SupabaseClient } from '@supabase/supabase-js';
import { App } from './App.tsx';
import { createLocalRepository } from './data/localRepository.ts';
import { supabase } from './data/supabase.ts';
import { useAccount } from './hooks/useAccount.ts';
import { NameStep, SignIn } from './components/SignIn.tsx';
import { OpenInBrowser } from './components/OpenInBrowser.tsx';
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

  // First visit on a phone, invite link or not (Ewen, 05/12: friends get the link on Messenger): the
  // add-to-home-screen guide opens first, over the sign-in screen, so the sign-in happens in the app
  // (on iPhone, Safari and the home-screen app don't share the session). The library also tells people in
  // Messenger or Instagram to open the page in Safari first. On iPhone the invite stays in the address that
  // is added to the home screen (takeInviteFromUrl). Already signed in in a phone browser: once, at the next opening.
  const session = account.session;
  const named = !!account.profile?.name;
  const installMoment = session === null || (!!session && named && !newcomer);
  // Inside Messenger: off to Safari or Chrome first, nothing else (the guide opens there).
  const [stayInApp, setStayInApp] = useState(false);
  const leaveApp = install.inApp && !stayInApp && session !== undefined && !session;
  const { ask, open } = install;
  useEffect(() => {
    if (ask && installMoment && !leaveApp) open();
  }, [ask, installMoment, leaveApp, open]);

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
  return <App key={account.session.user.id} repo={account.repo} account={account}
    onboarding={newcomer ? { onDone: () => setNewcomer(false) } : undefined} />;
}
