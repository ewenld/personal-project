import type { Bounds } from '../domain/types.ts';
import type { WindowOffer } from '../domain/window.ts';
import { fmtClock } from '../domain/scoring.ts';

const range = (from: number, to: number) => `${fmtClock(from)} → ${fmtClock(to)}`;

/** Home screen (Ewen, 29/12): your nights keep falling outside the window, or the gauge is full after it was shortened. */
export function WindowCard({ offer, bounds, onYes, onNo }: { offer: WindowOffer; bounds: Bounds; onYes: () => void; onNo: () => void }) {
  const next = range(offer.bounds.start, offer.bounds.end);
  const adjust = offer.kind === 'adjust';
  return (
    <section className="window-card" aria-label="Ma fenêtre de sommeil">
      <h2>{adjust ? `Tu dors plutôt de ${fmtClock(offer.usual.bed)} à ${fmtClock(offer.usual.wake)}` : `Jauge pleine ! On ajoute ${offer.by} min ?`}</h2>
      <p>{adjust
        ? <>Passe ta fenêtre à <b>{next}</b> pour remplir ta jauge.</>
        : <>Couche-toi un peu plus tôt : ta fenêtre passe à <b>{next}</b>.</>}</p>
      <div className="wc-btns">
        <button type="button" className="btn primary" onClick={onYes}>{adjust ? 'Ajuster ma fenêtre' : `Ajouter ${offer.by} min`}</button>
        <button type="button" className="btn secondary" onClick={onNo}>Garder {range(bounds.start, bounds.end)}</button>
      </div>
    </section>
  );
}
