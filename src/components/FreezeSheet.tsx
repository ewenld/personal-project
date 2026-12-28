import type { FreezeOffer } from '../domain/state.ts';
import { fmtPts } from '../domain/shop.ts';
import { concept, streakPct } from '../domain/streak.ts';
import { Flame, Gauge } from './Streak.tsx';
import { Sheet } from './Sheet.tsx';

/** Proposes a « Gel de série » when the night being saved breaks the streak (Ewen, 28/12). The cross goes back to the entry. */
export function FreezeSheet({ offer, error, onUse, onSkip, onClose }: { offer: FreezeOffer; error: string | null; onUse: () => void; onSkip: () => void; onClose: () => void }) {
  const bonus = `+${streakPct(offer.streak)} %`;
  const gauge = concept() === 'gauge';
  return (
    <Sheet label="Garder ta série" onClose={onClose} className="freeze-sheet" above>
      {gauge ? <Gauge streak={offer.streak} /> : <Flame streak={offer.streak} size={64} />}
      <h2>{gauge ? 'Garder ta jauge ?' : 'Garder ta flamme ?'}</h2>
      <p>{offer.kind === 'day' ? 'Tu n’as pas saisi ta nuit d’hier' : 'Cette nuit est trop courte ou trop décalée'} : {gauge ? <>ta jauge à <b>{bonus}</b> va se vider</> : <>ta flamme de <b>{offer.streak} nuits</b> va s’éteindre</>}.</p>
      {error && <p className="err" role="alert">{error}</p>}
      <button type="button" className="btn primary" autoFocus onClick={onUse}>
        {offer.price ? `🧊 Utiliser un gel (${fmtPts(offer.price)} pdv)` : '🧊 Utiliser mon gel'}
      </button>
      <button type="button" className="btn secondary" onClick={onSkip}>{gauge ? 'Laisser ma jauge se vider' : 'Laisser ma flamme s’éteindre'}</button>
    </Sheet>
  );
}
