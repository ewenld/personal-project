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

/** Every 10 minutes, in 24 h format: "00:00" … "23:50". */
const TIMES = Array.from({ length: 144 }, (_, i) => fmtHM(i * 10));

interface FieldsProps {
  d: Draft;
  labels?: [string, string];
  /** 24 h list instead of the browser's time input (which may show AM/PM and a clock icon) */
  list24?: boolean;
  /** the "Fenêtre de 10h. Une nuit ratée…" line */
  showSummary?: boolean;
}

/** The two time fields and the line under them (shared by the Paramètres tab of the profile and the first-time step). */
export function BoundsFields({ d, labels = ['Borne du soir', 'Borne du matin'], list24 = false, showSummary = true }: FieldsProps) {
  const field = (id: string, label: string, value: string, set: (v: string) => void) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {list24 ? (
        <select id={id} className="time-select" value={value} onChange={(e) => set(e.target.value)}>
          {TIMES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      ) : (
        <input type="time" id={id} step={600} value={value} onChange={(e) => set(e.target.value)} />
      )}
    </div>
  );
  return (
    <>
      <div className="fields">
        {field('sStart', labels[0], d.start, d.setStart)}
        {field('sEnd', labels[1], d.end, d.setEnd)}
      </div>
      {d.error ? (
        <p className="err">{d.error}</p>
      ) : showSummary && (
        <p className="note">Fenêtre de {fmtDur(d.len)}. Une nuit ratée = moins de {fmtDur(round10(d.len * RULES.offTrackThreshold))} dans les bornes (70 %).</p>
      )}
    </>
  );
}
