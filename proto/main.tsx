// The prototype: the real screens of the app, with a simulated account and simulated friends.
import { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '../src/App.tsx';
import type { Account } from '../src/hooks/useAccount.ts';
import type { AppState } from '../src/domain/types.ts';
import { createLocalRepository } from '../src/data/localRepository.ts';
import { squarePhoto } from '../src/data/photo.ts';
import type { Repository } from '../src/data/repository.ts';
import type { Profile } from '../src/data/social.ts';
import { demoState } from '../src/domain/state.ts';
import { dayNum, mondayOf } from '../src/domain/time.ts';
import { createFakeSocial } from './fakeSocial.ts';
import '../src/styles.css';

/** Example nights shown as real ones: no « Données d'exemple » line, which the app never shows. */
const asReal = (s: AppState): AppState => ({
  ...s,
  nights: Object.fromEntries(Object.entries(s.nights).map(([d, { demo: _, ...n }]) => [d, n])),
  naps: Object.fromEntries(Object.entries(s.naps).map(([d, l]) => [d, l.map(({ demo: _, ...z }) => z)])),
});

const local = createLocalRepository();
const today = dayNum(new Date());
let mine: AppState = { ...asReal(demoState(today)), recapSeen: mondayOf(today) }; // « Revoir le récap » is in the simulation bar
const repo: Repository = {
  online: false,
  async load() { mine = (await local.load()) ?? mine; return mine; },
  async save(s) {
    mine = asReal(s);
    await local.save(mine);
    return mine;
  },
  async clear() { await local.clear(); },
};
const social = createFakeSocial(() => mine);

function Proto({ first }: { first: Profile }) {
  const [profile, setProfile] = useState(first);
  const account = useMemo(() => {
    const change = async (run: () => Promise<Partial<Profile>>): Promise<string | null> => {
      try { const p = await run(); setProfile((old) => ({ ...old, ...p })); return null; } catch (e) { return (e as Error).message; }
    };
    return {
      sb: null, session: null, email: 'ewen@exemple.fr', profile, profileError: null, retryProfile: () => undefined, repo, social,
      notice: null, groupsVersion: 0, dismissNotice: () => undefined,
      sendCode: async () => null, verifyCode: async () => null,
      rename: (name: string) => change(async () => { await social.rename(name); return { name: name.trim() }; }),
      setPhoto: (file: File) => change(async () => ({ photo: await social.setPhoto(await squarePhoto(file)) })),
      removePhoto: () => change(async () => { await social.removePhoto(); return { photo: null }; }),
      signOut: () => undefined,
    } as unknown as Account;
  }, [profile]);
  return <App repo={repo} account={account} />;
}

void social.profile().then((p) => createRoot(document.getElementById('root')!).render(<Proto first={p} />));
