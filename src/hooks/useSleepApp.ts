// All app state and actions live here; screens only display and call actions (rule 3).
import { SHOW_SIMULATION } from '../config';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppState, Bounds, Day } from '../domain/types.ts';
import { boostFor, weekStats } from '../domain/scoring.ts';
import * as S from '../domain/state.ts';
import { dayNum, mondayOf } from '../domain/time.ts';
import type { Repository } from '../data/repository.ts';

export function useSleepApp(repo: Repository) {
  const [state, setState] = useState<AppState | null>(null);
  const [tick, setTick] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);
  const version = useRef(0);
  const simulate = SHOW_SIMULATION && !repo.online;

  useEffect(() => {
    let alive = true;
    setLoadError(null);
    repo.load().then(
      (loaded) => {
        if (!alive) return;
        // Outside simulation mode, "today" is always the real today. Online, a new account starts empty.
        if (loaded) setState({ ...loaded, simDays: simulate ? loaded.simDays ?? 0 : 0 });
        else setState(repo.online ? S.emptyState(dayNum(new Date())) : S.demoState(dayNum(new Date())));
      },
      (e: Error) => alive && setLoadError(e.message),
    );
    return () => {
      alive = false;
    };
  }, [repo, loads, simulate]);

  // Refresh "today" every minute so the week rolls over at midnight.
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60000);
    return () => clearInterval(id);
  }, []);

  const save = useCallback(
    (next: AppState) => {
      setState(next);
      setSyncError(null);
      const v = ++version.current;
      repo.save(next).then(
        // Online: take the points as the server computed them.
        (server) => server && v === version.current && setState(server),
        (e: Error) => {
          setSyncError(e.message);
          // Show what is really saved online.
          repo.load().then((s) => s && setState(s), () => undefined);
        },
      );
    },
    [repo],
  );

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const today: Day = useMemo(() => dayNum(new Date()) + (state?.simDays ?? 0), [state?.simDays, tick]);

  const derived = useMemo(() => {
    if (!state) return null;
    const monday = mondayOf(today);
    const napsToday = state.naps[today]?.length ?? 0;
    let boostText: string | null = null;
    if (boostFor(today, 'nap', state.nights)) boostText = 'Lundi boost : tes siestes et ta nuit de ce soir comptent double.';
    else if (boostFor(today, 'night', state.nights) && !state.nights[today]) boostText = 'Ta nuit de lundi à mardi compte double.';
    return {
      monday,
      todayNight: state.nights[today] ?? null,
      napsLeft: S.napsLeft(state, today),
      napsToday,
      boostText,
      recapWeek: S.recapDue(state, today),
      weeks: S.historyWeeks(state, today),
      hasDemo: S.hasDemo(state),
    };
  }, [state, today]);

  /** Applies a change; returns the error message, or null when saved. */
  const apply = (r: { state: AppState | null; error: string | null }): string | null => {
    if (r.state) save(r.state);
    return r.error;
  };

  return {
    state,
    today,
    online: repo.online,
    simulate,
    loadError,
    syncError,
    retryLoad: () => setLoads((n) => n + 1),
    dismissSyncError: () => setSyncError(null),
    derived,
    statsOf: (monday: Day) => (state ? weekStats(monday, today, state.nights, state.naps) : null),
    addTodayNight: (bed: string, wake: string) => (state ? apply(S.addNight(state, today, bed, wake)) : 'Chargement…'),
    addTodayNap: (start: string, end: string) => (state ? apply(S.addNap(state, today, start, end)) : 'Chargement…'),
    setBounds: (b: Bounds) => (state ? apply(S.setBounds(state, b)) : 'Chargement…'),
    markRecapSeen() {
      if (state) save({ ...state, recapSeen: mondayOf(today) });
    },
    clearDemo() {
      if (state) save(S.clearDemo(state));
    },
    wipe() {
      if (state) save({ ...S.emptyState(today, state.bounds), simDays: state.simDays });
    },
    loadDemo() {
      if (state) save({ ...S.demoState(dayNum(new Date()) + state.simDays), simDays: state.simDays });
    },
    nextDay() {
      if (state) save({ ...state, simDays: state.simDays + 1 });
    },
    resetDay() {
      if (state) save({ ...state, simDays: 0 });
    },
  };
}

export type SleepApp = ReturnType<typeof useSleepApp>;
