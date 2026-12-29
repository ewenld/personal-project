import { afterLoss } from '../domain/gauge.ts';
import { fmtPts } from '../domain/shop.ts';
import { Gauge } from './Gauge.tsx';
import { Sheet } from './Sheet.tsx';

const lossOf = (cells: number) => {
  const lost = cells - afterLoss(cells);
  return { lost, text: `${lost} case${lost > 1 ? 's' : ''}` };
};

const cost = (price: number) => (price ? ` (${fmtPts(price)} pdv)` : '');

/** Proposes the « Gel de série » of the week when the night being saved would empty cells of the gauge (Ewen, 28/12); the cross goes back to the entry. */
export function FreezeSheet({ cells, price, error, onUse, onSkip, onClose }: { cells: number; price: number; error: string | null; onUse: () => void; onSkip: () => void; onClose: () => void }) {
  const { lost, text } = lossOf(cells);
  return (
    <Sheet label="Garder ta jauge" onClose={onClose} className="freeze-sheet" above>
      <Gauge cells={cells - lost} lost={lost} />
      <h2>Garder ta jauge ?</h2>
      <p>Cette nuit est loin de ta fenêtre : ta jauge va perdre <b>{text}</b>. Un gel peut l’éviter, une fois par semaine.</p>
      {error && <p className="err" role="alert">{error}</p>}
      <button type="button" className="btn primary" autoFocus onClick={onUse}>🧊 Utiliser un gel{cost(price)}</button>
      <button type="button" className="btn secondary" onClick={onSkip}>Perdre {text}</button>
    </Sheet>
  );
}

/**
 * Yesterday's night was forgotten: the gel of the week lets the player fill it (Ewen, 29/12). Opens by itself the day after (`onSkip`:
 * refused, the cells are lost), or when the empty column is touched. The gel is only used once the night is saved.
 */
export function FillSheet({ offer, night, cells = 0, onUse, onSkip, onClose }: { offer: { wait: number; missing: number; price: number }; night: string; cells?: number; onUse: () => void; onSkip?: () => void; onClose: () => void }) {
  const { lost, text } = lossOf(cells);
  const { wait, missing, price } = offer;
  return (
    <Sheet label="Remplir ta nuit" onClose={onClose} className="freeze-sheet" above>
      {lost > 0 && <Gauge cells={cells - lost} lost={lost} />}
      <h2>Tu as oublié ta nuit {night} ?</h2>
      {wait ? <p>Tu as déjà utilisé ton gel de la semaine. Le prochain arrive {wait === 1 ? 'demain' : `dans ${wait} jours`}.</p>
        : missing ? <p>Un gel permet de la remplir. Il te manque <b>{fmtPts(missing)} pdv</b>.</p>
        : <p>Avec un gel, tu peux encore la remplir : tu récoltes ses pdv et ta jauge ne bouge pas.</p>}
      {wait || missing ? <button type="button" className="btn primary" autoFocus onClick={onClose}>OK</button>
        : <button type="button" className="btn primary" autoFocus onClick={onUse}>🧊 Remplir ma nuit{cost(price)}</button>}
      {onSkip && <button type="button" className="btn secondary" onClick={onSkip}>{lost ? `Perdre ${text}` : 'Non merci'}</button>}
    </Sheet>
  );
}
