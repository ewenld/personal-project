import type { AppState } from '../domain/types.ts';

/**
 * Where the app keeps its data (architecture rule 2).
 * Today: the browser (localRepository). Later: Supabase for the ladder,
 * or AsyncStorage/SQLite if the app moves to Expo. Screens never know which.
 */
export interface Repository {
  load(): Promise<AppState | null>;
  save(state: AppState): Promise<void>;
  clear(): Promise<void>;
}
