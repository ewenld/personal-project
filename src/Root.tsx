import type { SupabaseClient } from '@supabase/supabase-js';
import { App } from './App.tsx';
import { createLocalRepository } from './data/localRepository.ts';
import { supabase } from './data/supabase.ts';
import { useAccount } from './hooks/useAccount.ts';
import { NameStep, SignIn } from './components/SignIn.tsx';
import { InstallStep } from './components/InstallStep.tsx';
import { useInstallPrompt } from './hooks/useInstallPrompt.ts';
import { pendingInvite } from './data/social.ts';
import { useState } from 'react';

const localRepo = createLocalRepository();

/** Offline (no Supabase configured): the app as before, data in the browser. Online: sign-in first. */
export function Root() {
  return supabase ? <Online sb={supabase} /> : <App repo={localRepo} />;
}

function Online({ sb }: { sb: SupabaseClient }) {
  const account = useAccount(sb);
  const install = useInstallPrompt();
  // Decided once when the app opens, so the step stays up until the person leaves it.
  const [askInstall, setAskInstall] = useState(install.ask);
  // Set when the person picks their name: the sleep-window step comes next.
  const [newcomer, setNewcomer] = useState(false);
  if (account.session === undefined) return <main className="app" />;
  // First visit on a phone: install before signing in, so the sign-in happens in the app
  // (on iPhone, Safari and the home-screen app don't share the session). Someone who came with an
  // invite link signs in here first, so the invite isn't lost, and is asked right after.
  if (!account.session && askInstall && !pendingInvite()) return <InstallStep prompt={install} onDone={() => setAskInstall(false)} />;
  if (!account.session) return <SignIn sendCode={account.sendCode} verifyCode={account.verifyCode} />;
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
  if (!account.profile.name) return <NameStep onSave={async (n) => { const err = await account.rename(n); if (!err) setNewcomer(true); return err; }} onSignOut={account.signOut} />;
  if (askInstall && !newcomer && !pendingInvite()) return <InstallStep prompt={install} signedIn onDone={() => setAskInstall(false)} />;
  return <App key={account.session.user.id} repo={account.repo} account={account}
    onboarding={newcomer ? { onDone: () => setNewcomer(false) } : undefined} />;
}
