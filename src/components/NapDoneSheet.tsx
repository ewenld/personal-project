import type { Nap } from '../domain/types.ts';
import { RULES } from '../domain/scoring.ts';
import { fmtHM, fmtMin, fmtPts } from '../domain/time.ts';
import { BoostPill } from './ActionCard.tsx';
import { Sheet } from './Sheet.tsx';

/** Shown right after saving a nap. */
export function NapDoneSheet({ nap, onClose }: { nap: Nap; onClose: () => void }) {
  const r = nap.res;
  return (
    <Sheet label="Sieste enregistrée" onClose={onClose}>
      <p className="note">Sieste enregistrée</p>
      <h2>{fmtMin(r.dur)} de sieste, {fmtHM(nap.start)} → {fmtHM(nap.end)}</h2>
      <p className="total-row"><span className="fb-total">+{r.pts} pdv</span>{r.boost && <BoostPill />}</p>
      <ul className="fb-lines">
        <li><span>{fmtMin(r.dur)} comptées comme dans les bornes × {RULES.perHourNap}</span><span className="pts">+{fmtPts(r.base)}</span></li>
        {r.boost && <li><span>Boost semaine parfaite</span><span className="pts">× 2</span></li>}
        <li className="sum"><span>Total de la sieste</span><span className="pts">+{r.pts} pdv</span></li>
      </ul>
      <p className="note">La sieste donne des points. Elle ne rend pas une nuit parfaite et ne compte pas dans la régularité.</p>
      <div className="btns"><button type="button" className="btn primary" onClick={onClose} autoFocus>Continuer</button></div>
    </Sheet>
  );
}
