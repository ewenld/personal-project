import type { AppState } from '../domain/types.ts';
import type { Repository } from './repository.ts';

const KEY = 'sommeil-9h/v1';

/** Stores everything in the browser. Falls back to memory if storage is blocked. */
export function createLocalRepository(): Repository {
  let memory: AppState | null = null;
  return {
    async load() {
      try {
        const raw = localStorage.getItem(KEY);
        if (raw) return JSON.parse(raw) as AppState;
      } catch {
        /* storage unavailable: use memory */
      }
      return memory;
    },
    async save(state) {
      memory = state;
      try {
        localStorage.setItem(KEY, JSON.stringify(state));
      } catch {
        /* storage unavailable: memory only */
      }
    },
    async clear() {
      memory = null;
      try {
        localStorage.removeItem(KEY);
      } catch {
        /* ignore */
      }
    },
  };
}
