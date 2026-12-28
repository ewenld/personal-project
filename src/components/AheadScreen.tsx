import { useEffect } from 'react';
import type { WeekCompare } from '../domain/activity.ts';
import { fmtMin } from '../domain/time.ts';
import { WeekCompareCard } from './WeekCompareCard.tsx';

/**
 * « Tu fais mieux que la semaine dernière » (Ewen, 28/12, after a screen of Alan): follows the « pdv récoltés » screen
 * the first time in the week the hours of sleep pass those of last week (passesLastWeek).
 */
export function AheadScreen({ compare, onClose }: { compare: WeekCompare; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="night-done ahead" role="dialog" aria-modal="true" aria-labelledby="aheadTitle">
      <WeekCompareCard c={compare} metric="sleep" />
      <div className="ahead-text">
        <h2 id="aheadTitle">Tu fais mieux que la semaine dernière pour ton sommeil !</h2>
        <p>Déjà <b>{fmtMin(compare.delta ?? 0)} de plus</b> au même jour, continue comme ça !</p>
      </div>
      <button type="button" className="nd-cta" onClick={onClose} autoFocus>Continuer</button>
    </div>
  );
}
