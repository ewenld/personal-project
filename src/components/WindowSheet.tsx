import type { Bounds } from '../domain/types.ts';
import type { WindowOffer } from '../domain/window.ts';
import { fmtClock } from '../domain/scoring.ts';
import { Sheet } from './Sheet.tsx';

const range = (b: Bounds) => `${fmtClock(b.start)} → ${fmtClock(b.end)}`;

/**
 * After the night of the day (Ewen, 29/12): 4 of the last 5 are regular, or 4 of the last 7 start late. `onNo`: keep the window; `onClose` (cross, tap outside): asked again tomorrow.
 */
export function WindowSheet({ offer, bounds, onYes, onNo, onClose }: { offer: WindowOffer; bounds: Bounds; onYes: () => void; onNo: () => void; onClose: () => void }) {
  const next = <b>{range(offer.bounds)}</b>;
  return (
    <Sheet label="Ma fenêtre de sommeil" onClose={onClose} className="window-sheet" above>
      {offer.kind === 'extend' ? (
        <>
          <h2>Quelle régularité !<br />On ajoute {offer.by} min ?</h2>
          <p>{offer.regular === 5 ? '5 nuits de suite' : `${offer.regular} nuits sur 5`} à tes heures, bravo ! Couche-toi un peu plus tôt : ta fenêtre passe à {next}.</p>
        </>
      ) : (
        <>
          <h2>On décale ton objectif<br />de coucher de {offer.by} min ?</h2>
          <p>En ce moment, tu te couches souvent bien après ton heure. Un bon objectif, c’est un objectif atteignable : ta fenêtre passe à {next}.</p>
        </>
      )}
      <button type="button" className="btn primary" autoFocus onClick={onYes}>{offer.kind === 'extend' ? 'Ajouter' : 'Décaler de'} {offer.by} min</button>
      <button type="button" className="btn secondary" onClick={onNo}>Garder {range(bounds)}</button>
    </Sheet>
  );
}
