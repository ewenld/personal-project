import { useState } from 'react';
import type { Bounds } from '../domain/types.ts';
import { boundsError, windowOf } from '../domain/nights.ts';
import { RULES } from '../domain/scoring.ts';
import { fmtDur, fmtHM, parseHM, round10 } from '../domain/time.ts';

/** Bedtime and wake-up bounds being edited: the draft, its error and the window length. */
export function useBoundsDraft(bounds: Bounds) {
  const [start, setStart] = useState(fmtHM(bounds.start));
  const [end, setEnd] = useState(fmtHM(bounds.end));
  const draft = start && end ? { start: round10(parseHM(start)), end: round10(parseHM(end)) } : null;
  const error = !draft ? 'Indique les deux bornes.' : boundsError(draft);
  const len = draft ? windowOf(draft).len : 0;
  return { start, end, setStart, setEnd, draft, error, len };
}

type Draft = ReturnType<typeof useBoundsDraft>;

/** The two time fields and the line under them (shared by Réglages and the first-time step). */
export function BoundsFields({ d, labels = ['Borne du soir', 'Borne du matin'] }: { d: Draft; labels?: [string, string] }) {
  return (
    <>
      <div className="fields">
        <div className="field">
          <label htmlFor="sStart">{labels[0]}</label>
          <input type="time" id="sStart" step={600} value={d.start} onChange={(e) => d.setStart(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="sEnd">{labels[1]}</label>
          <input type="time" id="sEnd" step={600} value={d.end} onChange={(e) => d.setEnd(e.target.value)} />
        </div>
      </div>
      {d.error ? (
        <p className="err">{d.error}</p>
      ) : (
        <p className="note">Fenêtre de {fmtDur(d.len)}. Une nuit ratée = moins de {fmtDur(round10(d.len * RULES.offTrackThreshold))} dans les bornes (70 %).</p>
      )}
    </>
  );
}
