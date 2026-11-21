// All app state and actions live here; screens only display and call actions (rule 3).
import { SHOW_SIMULATION } from '../config';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AppState, Bounds } from '../domain/types.ts';
import { buildNight, seedDemo, upsertNight, weekHoursInWindow, weekOf } from '../domain/nights.ts';
import { weekPdv } from '../domain/scoring.ts';
import { dayKey, startOfDay } from '../domain/time.ts';
import type { Repository } from '../data/repository.ts';

const DEFAULT_BOUNDS: Bounds = { start: 22 * 60, end: 8 * 60 };

const freshState = (): AppState => ({ bounds: DEFAULT_BOUNDS, nights: seedDemo(new Date()), simDays: 0 });

export function useSleepApp(repo: Repository) {
  const [state, setState] = useState<AppState | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    repo.load().then((loaded) => {
      // Outside simulation mode, "today" is always the real today.
      if (alive) setState(loaded ? { ...loaded, simDays: SHOW_SIMULATION ? loaded.simDays ?? 0 : 0 } : freshState());
    });
    return () => {
      alive = false;
    };
  }, [repo]);

  // Refresh "today" every minute so the week rolls over at midnight.
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60000);
    return () => clearInterval(id);
  }, []);

  const update = useCallback(
    (fn: (s: AppState) => AppState) => {
      setState((prev) => {
        if (!prev) return prev;
        const next = fn(prev);
        void repo.save(next);
        return next;
      });
    },
    [repo],
  );

  const now = useMemo(() => {
    const d = new Date();
    if (state) d.setDate(d.getDate() + state.simDays);
    return d;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.simDays, tick]);

  const derived = useMemo(() => {
    if (!state) return null;
    const week = weekOf(now, state.nights);
    return {
      week,
      totalHours: weekHoursInWindow(week, state.bounds),
      pdv: weekPdv(week, state.nights, state.bounds),
      todayNight: week.find((d) => d.isToday)?.night ?? null,
      hasDemo: state.nights.some((n) => n.demo),
    };
  }, [state, now]);

  return {
    state,
    now,
    derived,
    /** Saves today's night and returns its key, to show the feedback. */
    addTodayNight(bed: string, wake: string): string {
      const night = buildNight(bed, wake, startOfDay(now));
      update((s) => ({ ...s, nights: upsertNight(s.nights, night) }));
      return dayKey(new Date(night.wake));
    },
    setBounds(bounds: Bounds) {
      update((s) => ({ ...s, bounds }));
    },
    clearDemo() {
      update((s) => ({ ...s, nights: s.nights.filter((n) => !n.demo) }));
    },
    wipe() {
      update((s) => ({ ...s, nights: [] }));
    },
    nextDay() {
      update((s) => ({ ...s, simDays: s.simDays + 1 }));
    },
    resetDay() {
      update((s) => ({ ...s, simDays: 0 }));
    },
  };
}

export type SleepApp = ReturnType<typeof useSleepApp>;
