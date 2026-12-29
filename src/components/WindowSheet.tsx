import type { Bounds } from '../domain/types.ts';
import type { WindowOffer } from '../domain/window.ts';
import { fmtClock } from '../domain/scoring.ts';
import { Sheet } from './Sheet.tsx';

const range = (b: Bounds) => `${fmtClock(b.start)} → ${fmtClock(b.end)}`;

/**
 * After the night of the day (Ewen, 29/12): your nights keep falling outside the window, or 4 of the last 5
 * are regular. `onNo`: keep the window; `onClose` (cross, tap outside): asked again tomorrow.
 */
export function WindowSheet({ offer, bounds, onYes, onNo, onClose }: { offer: WindowOffer; bounds: Bounds; onYes: () => void; onNo: () => void; onClose: () => void }) {
  const next = <b>{range(offer.bounds)}</b>;
  return (
    <Sheet label="Ma fenêtre de sommeil" onClose={onClose} className="window-sheet" above>
      {offer.kind === 'adjust' ? (
        <>
          <h2>Tu dors plutôt de {fmtClock(offer.usual.bed)} à {fmtClock(offer.usual.wake)}</h2>
          <p>Passe ta fenêtre à {next} pour remplir ta jauge de régularité.</p>
        </>
      ) : (
        <>
          <h2>Quelle régularité !<br />On ajoute {offer.by} min ?</h2>
          <p>{offer.regular === 5 ? '5 nuits de suite' : `${offer.regular} nuits sur 5`} à tes heures, bravo ! Couche-toi un peu plus tôt : ta fenêtre passe à {next}.</p>
        </>
      )}
      <button type="button" className="btn primary" autoFocus onClick={onYes}>{offer.kind === 'adjust' ? 'Changer ma fenêtre' : `Ajouter ${offer.by} min`}</button>
      <button type="button" className="btn secondary" onClick={onNo}>Garder {range(bounds)}</button>
    </Sheet>
  );
}
