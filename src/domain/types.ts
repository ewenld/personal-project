/** The sleep window, in minutes since midnight (e.g. 22:00 = 1320). */
export interface Bounds {
  start: number;
  end: number;
}

/**
 * A day is a local calendar date counted in days since 1970-01-01 (see `dayNum`).
 * A night belongs to the day you wake up on.
 */
export type Day = number;

/**
 * A night, in minutes on a timeline that starts at 00:00 the day before the wake-up day.
 * Bed 23:00 / wake 07:00 = { bed: 1380, wake: 1860 }.
 */
export interface NightTimes {
  bed: number;
  wake: number;
}

/** Everything the points of a night depend on. Computed once, when the night is saved. */
export interface NightResult {
  /** minutes slept */
  dur: number;
  /** minutes slept inside the window */
  inWin: number;
  /** minutes slept outside the window */
  outside: number;
  /** inWin / winLen */
  ratio: number;
  /** window length in minutes */
  winLen: number;
  /** 1 for a regular night (within 1 h of the window), else 0; before 29/12: regularity with yesterday, null for the first night */
  sim: number | null;
  isFirst: boolean;
  /** yesterday had no night: regularity 0 % */
  prevMissing: boolean;
  perfect: boolean;
  /** off-track night (< 70 % of the window, or regularity < 70 %) */
  ratee: boolean;
  ptsIn: number;
  ptsOut: number;
  /** cells of the regularity gauge after this night (0 to 5); missing on nights saved before this rule */
  cells?: number;
  /** cells lost since the night before */
  cellsLost?: number;
  /** share earned by a regular night, in % of the pdv of the hours slept */
  gaugePct?: number;
  /** a « Gel de série » was used for this night, too far from the window (a day not saved: AppState.frozenDays) */
  /** `day`: forgotten, then filled the day after with a gel (Ewen, 29/12 10:33: « une nuit gelée »): the gauge does not move, no bonus */
  freeze?: 'night' | 'day';
  /** pdv of the regularity bonus: 5 % of the hours' pdv per regular night in a row */
  simBonus: number;
  perfectBonus: number;
  base: number;
  /** back on track after an off-track night: × 1.25 */
  /** « Retour dans les rails » (+25 %), removed on 29/12 (Ewen): only on nights saved before */
  buff: boolean;
  /** perfect-week boost: × 2 */
  boost: boolean;
  pts: number;
}

export interface Night extends NightTimes {
  /** bounds when the night was saved (points are not recomputed when they change) */
  bounds: Bounds;
  res: NightResult;
  /** example data shown on first launch, removable in one tap */
  demo?: boolean;
}

export interface NapResult {
  dur: number;
  base: number;
  boost: boolean;
  pts: number;
}

/** A nap, in minutes since 00:00 of its day. */
export interface Nap {
  start: number;
  end: number;
  res: NapResult;
  demo?: boolean;
}

export interface AppState {
  version: 2;
  bounds: Bounds;
  /** keyed by Day */
  nights: Record<string, Night>;
  /** keyed by Day, at most 2 per day */
  naps: Record<string, Nap[]>;
  /** Monday after the last week whose recap was seen (the recap of week W sets W + 7), or null */
  recapSeen: Day | null;
  /** zone bonus pdv paid on Sunday 20h, keyed by the Monday of the week that earned them: in the shop total only (online only) */
  bonuses?: Record<string, number>;
  /** rewards bought with pdv in the shop, oldest first */
  purchases?: Purchase[];
  /** days without a night, kept by a « Gel de série » (Ewen, 29/12): the gauge skips them */
  frozenDays?: Day[];
  /** last day without a night for which the « Gel de série » was refused */
  freezeNo?: Day;
  /** message for a longer window: last day before the new window, no message before `askFrom` */
  windowPlan?: { since?: Day; askFrom?: Day };
  /** days added to today's date, used to simulate several days in a row (dev only) */
  simDays: number;
}

/** A reward bought in the shop (Ewen, 17/12). Pdv spent leave the counter, not the weekly ladder. */
export interface Purchase {
  item: string;
  /** pdv paid */
  price: number;
  /** day it was bought */
  day: Day;
  /** online: id of the row in public.purchases */
  id?: number;
}
