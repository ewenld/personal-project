import type { Bounds } from '../domain/types.ts';
import { RULES, type NightResult } from '../domain/scoring.ts';
import { fmtH, fmtTotal } from '../domain/time.ts';
import { Sheet } from './Sheet.tsx';

const pct = (x: number) => `${Math.round(x * 100)} %`;

interface Props {
  result: NightResult;
  bounds: Bounds;
  onClose: () => void;
}

function Stats({ r }: { r: NightResult }) {
  return (
    <>
      <dl className="fb-stats">
        <div><dt>Similitude avec hier</dt><dd>{r.sim === null ? 'Pas de nuit hier' : pct(r.sim)}</dd></div>
        <div><dt>Dans les bornes</dt><dd>{fmtTotal(r.inWindow)} sur {fmtTotal(r.W)} · {pct(r.ratio)}</dd></div>
      </dl>
      <p className="fb-pdv">+{r.pdv} pdv</p>
      <ul className="fb-lines">
        <li><span>{fmtTotal(r.inWindow)} dans la fenêtre</span><span>+{Math.round(r.ptsIn)}</span></li>
        {r.outside > 0 && <li><span>{fmtTotal(r.outside)} hors fenêtre, à moitié</span><span>+{Math.round(r.ptsOut)}</span></li>}
        {r.simBonus > 0 && <li><span>Similitude au-dessus de {pct(RULES.similarityThreshold)}</span><span>+{r.simBonus}</span></li>}
        {r.perfectBonus > 0 && <li><span>Nuit parfaite</span><span>+{r.perfectBonus}</span></li>}
        {r.comeback && <li><span>Retour dans les rails</span><span>+{Math.round(RULES.comebackBoost * 100)} %</span></li>}
      </ul>
    </>
  );
}

/** Shown right after saving a night. Gold full page for a perfect night. */
export function FeedbackSheet({ result: r, bounds, onClose }: Props) {
  if (r.perfect) {
    return (
      <div className="gold" role="dialog" aria-modal="true" aria-label="Jour exceptionnel">
        <p className="gold-kicker">Jour exceptionnel</p>
        <h2 className="gold-title">Vous avez dormi {fmtTotal(r.hours)}</h2>
        <p>Mêmes horaires qu'hier et toute la fenêtre de {fmtH(bounds.start)} à {fmtH(bounds.end)} dormie.</p>
        <Stats r={r} />
        <button type="button" className="btn" onClick={onClose}>Continuer</button>
      </div>
    );
  }
  return (
    <Sheet title={`Vous avez dormi ${fmtTotal(r.hours)}`} onClose={onClose}>
      <Stats r={r} />
      {r.offTrack && (
        <p className="fb-buff">
          Bonus pour demain : dors au moins {pct(RULES.offTrackThreshold)} de la fenêtre entre {fmtH(bounds.start)} et {fmtH(bounds.end)} et
          gagne {Math.round(RULES.comebackBoost * 100)} % de pdv en plus.
        </p>
      )}
      <div className="row">
        <button type="button" className="btn" onClick={onClose}>OK</button>
      </div>
    </Sheet>
  );
}
