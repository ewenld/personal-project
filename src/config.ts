// Simulation ("Jour suivant") is a dev tool: on with `npm run dev`, off in the deployed app.
// Force it in a build with VITE_SHOW_SIMULATION=true.
export const SHOW_SIMULATION =
  import.meta.env.DEV || import.meta.env.VITE_SHOW_SIMULATION === 'true';
