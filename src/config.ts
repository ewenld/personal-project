// Simulation ("Jour suivant") is a dev tool: on with `npm run dev`, off in the deployed app.
// Force it in a build with VITE_SHOW_SIMULATION=true.
export const SHOW_SIMULATION =
  import.meta.env.DEV || import.meta.env.VITE_SHOW_SIMULATION === 'true';

// Supabase project (accounts, nights online, friends, ladder). Both values are public:
// the publishable key only allows what the row-level security in supabase/schema.sql allows.
// Set VITE_SUPABASE_URL to an empty string to run the app offline only (data in the browser).
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? 'https://zozwyhjlatqhvpwjokpf.supabase.co';
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_rltVx3FdTC8Zmv428U_70A_NvlXQzsC';
export const ONLINE = SUPABASE_URL !== '' && SUPABASE_KEY !== '';

// Version de test (VITE_APP_ENV=test) : publiée sur …/test/ à chaque PR, branchée sur la base Supabase de test
// (voir docs/environnement-test.md). Elle range ses données sous un autre préfixe : la version de test et la vraie
// app sont sur la même adresse (ewenld.github.io), elles se partageraient sinon la connexion et les réglages.
export const IS_TEST = import.meta.env.VITE_APP_ENV === 'test';
export const STORAGE_PREFIX = IS_TEST ? 'slip-test' : 'sommeil-9h';
