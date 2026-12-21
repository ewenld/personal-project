import type { AppState } from '../domain/types.ts';
import { migrateV1 } from '../domain/state.ts';
import { dayNum } from '../domain/time.ts';
import type { Repository } from './repository.ts';
import { STORAGE_PREFIX } from '../config';

const KEY = `${STORAGE_PREFIX}/v2`;
const OLD_KEY = `${STORAGE_PREFIX}/v1`;

/** Stores everything in the browser. Falls back to memory if storage is blocked. */
export function createLocalRepository(): Repository {
  let memory: AppState | null = null;
  return {
    online: false,
    async load() {
      try {
        const raw = localStorage.getItem(KEY);
        if (raw) return JSON.parse(raw) as AppState;
        // Version 1 kept nights without frozen points: rebuild them once.
        const old = localStorage.getItem(OLD_KEY);
        if (old) return migrateV1(JSON.parse(old), dayNum(new Date()));
      } catch {
        /* storage unavailable: use memory */
      }
      return memory;
    },
    async save(state) {
      memory = state;
      try {
        localStorage.setItem(KEY, JSON.stringify(state));
        localStorage.removeItem(OLD_KEY);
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
