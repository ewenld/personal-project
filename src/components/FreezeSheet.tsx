import type { FreezeOffer } from '../domain/state.ts';
import { fmtPts } from '../domain/shop.ts';
import { RULES } from '../domain/scoring.ts';
import { Sheet } from './Sheet.tsx';

/** Proposes a « Gel de série » when the night being saved breaks the streak (Ewen, 28/12). The cross goes back to the entry. */
export function FreezeSheet({ offer, error, onUse, onSkip, onClose }: { offer: FreezeOffer; error: string | null; onUse: () => void; onSkip: () => void; onClose: () => void }) {
  const bonus = `+${Math.round(offer.streak * RULES.streakStep * 100)} %`;
  return (
    <Sheet label="Garder ta série" onClose={onClose} className="freeze-sheet" above>
      <span className="si-emoji" aria-hidden="true">🧊</span>
      <h2>Garder ta série ?</h2>
      <p>{offer.kind === 'day' ? 'Tu n’as pas saisi ta nuit d’hier' : 'Cette nuit est trop courte ou trop décalée'} : ta série à <b>{bonus}</b> va s’arrêter.</p>
      {error && <p className="err" role="alert">{error}</p>}
      <button type="button" className="btn primary" autoFocus onClick={onUse}>
        {offer.price ? `Utiliser un gel (${fmtPts(offer.price)} pdv)` : 'Utiliser mon gel'}
      </button>
      <button type="button" className="btn secondary" onClick={onSkip}>Laisser ma série s’arrêter</button>
    </Sheet>
  );
}
