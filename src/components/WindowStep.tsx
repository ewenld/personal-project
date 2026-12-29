import type { Bounds } from '../domain/types.ts';
import { boundsError, windowFor } from '../domain/nights.ts';
import { fmtClock } from '../domain/scoring.ts';
import { BoundsFields, useBoundsDraft } from './BoundsFields.tsx';

interface Props {
  onSave: (b: Bounds) => string | null;
  onDone: () => void;
}

/** Hours shown first: near the real ones of most players, instead of 22:00 → 08:00 (proposal of Claude). */
const FIRST: Bounds = { start: 0, end: 8 * 60 };

/** First sign-in, right after the name: the real hours of now, for a window within reach (Ewen, 29/12). */
export function WindowStep({ onSave, onDone }: Props) {
  const d = useBoundsDraft(FIRST);
  const next = d.draft && windowFor(d.draft);
  const error = next ? boundsError(next) : d.error;
  return (
    <main className="app auth">
      <div className="stack">
        <h1>Tes vraies heures</h1>
        <p>À quelle heure tu t’endors et tu te réveilles en ce moment ? Mets la réalité, pas ton idéal : tu pars d’un objectif atteignable, et Slip t’aide à dormir plus petit à petit.</p>
        <BoundsFields d={{ ...d, error }} labels={['Je m’endors vers', 'Je me réveille vers']} list24 showSummary={false} />
        {next && next !== d.draft && <p className="note">Ta fenêtre de sommeil sera {fmtClock(next.start)} → {fmtClock(next.end)} : elle fait 7h au moins.</p>}
        <button className="btn primary" disabled={!!error}
          onClick={() => { if (next && !onSave(next)) onDone(); }}>
          Valider ma fenêtre de sommeil
        </button>
        <p className="note">Tu pourras la changer dans les réglages.</p>
      </div>
    </main>
  );
}
