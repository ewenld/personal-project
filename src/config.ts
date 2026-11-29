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
