// The regularity gauge (Ewen, 28/12: « j'adore le concept de la jauge »): five cells, one more per regular night.

/** Cells of the gauge; full from the 5th regular night in a row. */
export const GAUGE_CELLS = 5;
/** cells lost by a night that is not regular, too short, or not saved */
export const GAUGE_LOSS = 2;

export const afterLoss = (cells: number): number => Math.max(0, cells - GAUGE_LOSS);

/** Bonus of a regular night, in % of the pdv of the hours slept: +10 % then 5 more per cell, +30 % when full. */
export const gaugePct = (cells: number): number => (cells <= 0 ? 0 : 5 + 5 * Math.min(cells, GAUGE_CELLS));
