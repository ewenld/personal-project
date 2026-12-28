import type { FreezeOffer } from '../domain/state.ts';
import { fmtPts } from '../domain/shop.ts';
import { afterLoss } from '../domain/gauge.ts';
import { Gauge } from './Gauge.tsx';
import { Sheet } from './Sheet.tsx';

/** Proposes a « Gel de série » when the night being saved would empty cells of the gauge (Ewen, 28/12). The cross goes back to the entry. */
export function FreezeSheet({ offer, error, onUse, onSkip, onClose }: { offer: FreezeOffer; error: string | null; onUse: () => void; onSkip: () => void; onClose: () => void }) {
  const lost = offer.cells - afterLoss(offer.cells);
  return (
    <Sheet label="Garder ta jauge" onClose={onClose} className="freeze-sheet" above>
      <Gauge cells={offer.cells - lost} lost={lost} />
      <h2>Garder ta jauge ?</h2>
      <p>{offer.kind === 'day' ? 'Tu n’as pas saisi ta nuit d’hier' : 'Cette nuit est trop courte ou trop décalée'} : ta jauge va perdre <b>{lost} cases</b>.</p>
      {error && <p className="err" role="alert">{error}</p>}
      <button type="button" className="btn primary" autoFocus onClick={onUse}>
        {offer.price ? `🧊 Utiliser un gel (${fmtPts(offer.price)} pdv)` : '🧊 Utiliser mon gel'}
      </button>
      <button type="button" className="btn secondary" onClick={onSkip}>Perdre {lost} cases</button>
    </Sheet>
  );
}
