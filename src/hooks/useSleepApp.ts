// All app state and actions live here; screens only display and call actions (rule 3).
import { SHOW_SIMULATION } from '../config';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppState, Bounds, Day } from '../domain/types.ts';
import { boostBadge, weekStats } from '../domain/scoring.ts';
import { acceptOffer, declineOffer, windowOffer } from '../domain/window.ts';
import * as S from '../domain/state.ts';
import { buy } from '../domain/shop.ts';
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
  // From 20:00 (Sunday recap, boost badge). The simulation can force it.
  const [simEvening, setSimEvening] = useState<boolean | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const realEvening = useMemo(() => new Date().getHours() >= S.RECAP_HOUR, [tick]);
  const evening = simulate && simEvening !== null ? simEvening : realEvening;

  const derived = useMemo(() => {
    if (!state) return null;
    const monday = mondayOf(today);
    const napsToday = state.naps[today]?.length ?? 0;
    return {
      monday,
      todayNight: state.nights[today] ?? null,
      napsLeft: S.napsLeft(state, today),
      napsToday,
      /** « x2 boost » next to the pdv, without explanation */
      boost: boostBadge(today, evening, state.nights),
      recapWeek: S.recapDue(state, today, evening),
      weeks: S.historyWeeks(state, today),
      hasDemo: S.hasDemo(state),
    };
  }, [state, today, evening]);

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
    /** Corrects the night of the day, until midnight (Ewen, 29/12). */
    editTodayNight: (bed: string, wake: string, useFreeze = false) => (state ? apply(S.editNight(state, today, bed, wake, useFreeze)) : 'Chargement…'),
    /** The « Gel de série » to propose before saving, or null. `edit`: the night of the day is being corrected. */
    freezeOffer: (bed: string, wake: string, edit = false) => (state ? S.freezeOffer(edit ? S.withoutNight(state, today) : state, today, bed, wake) : null),
    addTodayNightFrozen: (bed: string, wake: string) => (state ? apply(S.addNightWithFreeze(state, today, bed, wake)) : 'Chargement…'),
    /** Yesterday not saved: the « Gel de série » to propose first, or null (Ewen, 29/12). */
    dayFreezeOffer: state ? S.dayFreezeOffer(state, today) : null,
    /** Freezes yesterday, then saves the night being entered, if any. */
    freezeYesterday(night?: { bed: string; wake: string }) {
      if (!state) return 'Chargement…';
      const r = S.freezeYesterday(state, today);
      return apply(r.state && night ? S.addNight(r.state, today, night.bed, night.wake) : r);
    },
    /** Yesterday's forgotten night, to fill with a gel (Ewen, 29/12), or null. */
    fillOffer: state ? S.fillOffer(state, today) : null,
    fillYesterday: (bed: string, wake: string) => (state ? apply(S.fillYesterday(state, today, bed, wake)) : 'Chargement…'),
    refuseDayFreeze() { if (state) save({ ...state, freezeNo: today - 1 }); },
    addTodayNap: (start: string, end: string) => (state ? apply(S.addNap(state, today, start, end)) : 'Chargement…'),
    setBounds: (b: Bounds) => (state ? apply(S.setBounds(state, b)) : 'Chargement…'),
    /** Message about your window (Ewen, 29/12). */
    windowOffer: state ? windowOffer(state, today) : null,
    acceptWindow() { if (state) save(acceptOffer(state, today)); },
    /** « Garder »: 14 days; `days`: 1 when the sheet is only closed. */
    declineWindow(days?: number) { if (state) save(declineOffer(state, today, days)); },
    /** Trades pdv for a shop item (Ewen, 17/12); returns the error message, or null. */
    buy: (itemId: string) => (state ? apply(buy(state, itemId, today)) : 'Chargement…'),
    evening,
    /** simulation: switch between morning and 20:00 */
    toggleEvening: () => setSimEvening(!evening),
    /** The recap of the week starting on `monday` was seen. */
    markRecapSeen(monday: Day) {
      if (state && (state.recapSeen === null || state.recapSeen < monday + 7)) save({ ...state, recapSeen: monday + 7 });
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
    loadAheadDemo() {
      setSimEvening(false);
      save(S.aheadDemoState(dayNum(new Date())));
    },
    loadGaugeDemo() {
      setSimEvening(false);
      save(S.gaugeDemoState(dayNum(new Date())));
    },
    loadMissedDemo() {
      setSimEvening(false);
      save(S.missedDemoState(dayNum(new Date())));
    },
    loadLateDemo() {
      setSimEvening(false);
      save(S.lateDemoState(dayNum(new Date())));
    },
    loadExtendDemo() {
      setSimEvening(false);
      save(S.extendDemoState(dayNum(new Date())));
    },
    nextDay() {
      setSimEvening(false);
      if (state) save({ ...state, simDays: state.simDays + 1 });
    },
    resetDay() {
      if (state) save({ ...state, simDays: 0 });
    },
  };
}

export type SleepApp = ReturnType<typeof useSleepApp>;
