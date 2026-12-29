import type { FillOffer, FreezeOffer } from '../domain/state.ts';
import { fmtPts } from '../domain/shop.ts';
import { afterLoss, gaugePct } from '../domain/gauge.ts';
import { Gauge } from './Gauge.tsx';
import { Sheet } from './Sheet.tsx';

/**
 * Proposes a « Gel de série »: when the night being saved would empty cells of the gauge (Ewen, 28/12; the cross goes back
 * to the entry), or on opening the app after a day without a night (Ewen, 29/12).
 */
export function FreezeSheet({ offer, error, onUse, onSkip, onClose }: { offer: FreezeOffer; error: string | null; onUse: () => void; onSkip: () => void; onClose: () => void }) {
  const lost = offer.cells - afterLoss(offer.cells);
  const day = offer.kind === 'day';
  return (
    <Sheet label="Garder ta jauge" onClose={onClose} className="freeze-sheet" above>
      <Gauge cells={offer.cells - lost} lost={lost} />
      <h2>{day ? 'On gèle ta journée d’hier ?' : 'Garder ta jauge ?'}</h2>
      {day ? <p>Ta nuit d’hier n’est pas saisie. Avec un gel, tu gardes ta régularité et ton bonus de <b>+{gaugePct(offer.cells)}{'\u00a0'}%</b>.</p>
        : <p>Cette nuit est loin de ta fenêtre : ta jauge va perdre <b>{lost} cases</b>.</p>}
      {error && <p className="err" role="alert">{error}</p>}
      <button type="button" className="btn primary" autoFocus onClick={onUse}>
        {offer.price ? `🧊 ${day ? 'Geler hier' : 'Utiliser un gel'} (${fmtPts(offer.price)} pdv)` : '🧊 Utiliser mon gel'}
      </button>
      <button type="button" className="btn secondary" onClick={onSkip}>Perdre {lost} cases</button>
    </Sheet>
  );
}

/** Yesterday's empty column was touched: a gel lets the player fill that night (Ewen, 29/12). It is only spent once the night is saved. */
export function FillSheet({ offer, night, onUse, onClose }: { offer: FillOffer; night: string; onUse: () => void; onClose: () => void }) {
  const can = 'price' in offer;
  return (
    <Sheet label="Remplir ta nuit" onClose={onClose} className="freeze-sheet" above>
      <h2>Tu as oublié ta nuit {night} ?</h2>
      {can ? <p>Utilise un gel pour la remplir maintenant. Tu récoltes ses pdv et ta jauge ne bouge pas.</p>
        : offer.wait ? <p>Il te faut un gel pour la remplir. Le prochain est disponible {offer.wait === 1 ? 'demain' : `dans ${offer.wait} jours`}.</p>
          : <p>Il te faut un gel pour la remplir. Il te manque <b>{fmtPts(offer.missing)} pdv</b>.</p>}
      {can ? <button type="button" className="btn primary" autoFocus onClick={onUse}>{offer.price ? `🧊 Utiliser un gel (${fmtPts(offer.price)} pdv)` : '🧊 Utiliser mon gel'}</button>
        : <button type="button" className="btn primary" autoFocus onClick={onClose}>OK</button>}
    </Sheet>
  );
}
