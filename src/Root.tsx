import type { SupabaseClient } from '@supabase/supabase-js';
import { App } from './App.tsx';
import { createLocalRepository } from './data/localRepository.ts';
import { supabase } from './data/supabase.ts';
import { useAccount } from './hooks/useAccount.ts';
import { NameStep, SignIn } from './components/SignIn.tsx';

const localRepo = createLocalRepository();

/** Offline (no Supabase configured): the app as before, data in the browser. Online: sign-in first. */
export function Root() {
  return supabase ? <Online sb={supabase} /> : <App repo={localRepo} />;
}

function Online({ sb }: { sb: SupabaseClient }) {
  const account = useAccount(sb);
  if (account.session === undefined) return <main className="app" />;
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
  if (!account.profile.name) return <NameStep onSave={account.rename} onSignOut={account.signOut} />;
  return <App key={account.session.user.id} repo={account.repo} account={account} />;
}
