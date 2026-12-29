import type { Bounds } from '../domain/types.ts';
import type { WindowOffer } from '../domain/window.ts';
import { fmtClock } from '../domain/scoring.ts';
import { Sheet } from './Sheet.tsx';

const range = (b: Bounds) => `${fmtClock(b.start)} → ${fmtClock(b.end)}`;

/**
 * After the night of the day (Ewen, 29/12): your nights keep falling outside the window, or the gauge is full after it
 * was shortened. `onNo`: keep the window; `onClose` (cross, tap outside): asked again tomorrow.
 */
export function WindowSheet({ offer, bounds, onYes, onNo, onClose }: { offer: WindowOffer; bounds: Bounds; onYes: () => void; onNo: () => void; onClose: () => void }) {
  const next = <b>{range(offer.bounds)}</b>;
  return (
    <Sheet label="Ma fenêtre de sommeil" onClose={onClose} className="window-sheet" above>
      {offer.kind === 'adjust' ? (
        <>
          <h2>La régularité est la clé d’un bon sommeil !</h2>
          <p>
            {offer.alike === 5 ? 'Tes 5 dernières nuits sont' : `Sur tes 5 dernières nuits, ${offer.alike} sont`} entre <b>{fmtClock(offer.from)}</b> et <b>{fmtClock(offer.to)}</b>.
          </p>
          <p>Change ta fenêtre à {next} pour remplir ta jauge de régularité !</p>
        </>
      ) : (
        <>
          <h2>Jauge pleine ! On ajoute {offer.by} min ?</h2>
          <p>Couche-toi un peu plus tôt : ta fenêtre passe à {next}.</p>
        </>
      )}
      <button type="button" className="btn primary" autoFocus onClick={onYes}>{offer.kind === 'adjust' ? 'Changer ma fenêtre' : `Ajouter ${offer.by} min`}</button>
      <button type="button" className="btn secondary" onClick={onNo}>Garder {range(bounds)}</button>
    </Sheet>
  );
}
