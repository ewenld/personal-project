import type { Bounds, Night } from '../domain/types.ts';
import { fmtPillBed, fmtPillWake, nightTip } from '../domain/scoring.ts';
import { fmtDur } from '../domain/time.ts';

interface Props {
  night: Night;
  /** current bounds, for the advice about tomorrow */
  bounds: Bounds;
  onClose: () => void;
}

/**
 * Full screen right after saving a night (Figma Projet Rising 1749:592, prototype of 30/11):
 * big pdv number, times pill, points in columns, Continuer. Boost: orange number and « Boost x2 ».
 * Perfect night: plain orange background, golden number. The bar detail stays a sheet.
 */
export function NightDoneScreen({ night, bounds, onClose }: Props) {
  const r = night.res;
  const tip = nightTip(r, bounds);
  const cls = `night-done${r.perfect ? ' is-gold' : ''}${r.boost ? ' is-boost' : ''}`;
  return (
    <div className={cls} role="dialog" aria-modal="true" aria-labelledby="ndNum">
      <div className="nd-hero">
        {r.perfect && <p className="nd-kicker">Nuit parfaite</p>}
        <p className="nd-num-row">
          <span className="nd-num" id="ndNum">{r.pts}</span>
          {r.boost && <span className="nd-boost">Boost x2</span>}
        </p>
        <p className="nd-label">pdv récoltés</p>
        <p className="nd-pill">{fmtPillBed(night.bed)} à {fmtPillWake(night.wake)}</p>
      </div>
      <ul className="nd-lines" aria-label="Détail des points">
        <Col label={`${fmtDur(r.inWin)} dans les bornes`} value={`+${Math.round(r.ptsIn)}`} />
        {r.outside > 0 && <Col label={`${fmtDur(r.outside)} hors bornes`} value={`+${Math.round(r.ptsOut)}`} />}
        {!r.isFirst && <Col label="Régularité avec hier" value={`+${r.simBonus}`} />}
        {r.perfectBonus > 0 && <Col label="Nuit parfaite" value={`+${r.perfectBonus}`} />}
        {r.buff && <Col label="Retour dans les rails" value="x1,25" />}
        {r.boost && <Col label="Boost semaine parfaite" value="x2" />}
      </ul>
      {tip && <p className="nd-tip">{tip}</p>}
      <button type="button" className="nd-cta" onClick={onClose} autoFocus>Continuer</button>
    </div>
  );
}

const Col = ({ label, value }: { label: string; value: string }) => (
  <li><span>{label}</span><b>{value}</b></li>
);
