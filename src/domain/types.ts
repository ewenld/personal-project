/** A recorded night. Timestamps are epoch milliseconds. */
export interface Night {
  bed: number;
  wake: number;
  /** Example data shown on first launch, removable in one tap. */
  demo?: boolean;
}

/** The sleep window, in minutes since midnight (e.g. 22:00 = 1320). */
export interface Bounds {
  start: number;
  end: number;
}

export interface AppState {
  bounds: Bounds;
  nights: Night[];
  /** Days added to today's date, used to simulate several nights in a row. */
  simDays: number;
}
