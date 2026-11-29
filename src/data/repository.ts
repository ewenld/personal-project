import type { AppState } from '../domain/types.ts';

/**
 * Where the app keeps its data (architecture rule 2). Screens never know which.
 * - localRepository: the browser only (offline mode, dev).
 * - supabaseRepository: online, so friends can compare their pdv. The server recomputes
 *   the points of each new night or nap; `save` then resolves with the state as the server sees it.
 */
export interface Repository {
  /** true when data lives on the server (no demo data, no wipe, no day simulation) */
  readonly online: boolean;
  load(): Promise<AppState | null>;
  /** Resolves with the server's version of the state when it differs, rejects with a message to show. */
  save(state: AppState): Promise<AppState | void>;
  clear(): Promise<void>;
}
