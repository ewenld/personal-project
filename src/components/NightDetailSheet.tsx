import type { Bounds, Day, Nap, Night } from '../domain/types.ts';
import { RULES } from '../domain/scoring.ts';
import { fmtBorne, fmtDur, fmtHM, fmtLong, fmtMin, fmtPts, pct } from '../domain/time.ts';
import { BoostPill } from './ActionCard.tsx';
import { Sheet } from './Sheet.tsx';

interface Props {
  day: Day;
  night: Night;
  naps: Nap[];
  /** current bounds, for the advice about tomorrow */
  bounds: Bounds;
  /** true right after saving; false when opened from a bar of the chart (then the day's naps show too) */
  justSaved: boolean;
  /** a friend's night, read only: their name in the title, no advice for tomorrow */
  friendName?: string;
  onClose: () => void;
}

/**
 * Night confirmation: title, regularity and time inside the bounds, bold total, point lines,
 * dashed « Bonus pour demain » box, OK. Gold for a perfect night.
 * The same content is the detail sheet opened from a bar of the chart.
 */
export function NightDetailSheet({ day, night, naps, bounds, justSaved, friendName, onClose }: Props) {
  const r = night.res;
  const napMin = naps.reduce((t, p) => t + p.res.dur, 0);
  const showNaps = !justSaved && naps.length > 0;
  const regTxt = r.isFirst ? '1re nuit' : r.prevMissing ? '0 % (hier non saisi)' : pct(r.sim ?? 0);
  const slept = `${fmtDur(r.dur)}${showNaps ? ` + ${fmtMin(napMin)} de sieste` : ''}`;

  const who = friendName ? `${friendName} a dormi` : 'Vous avez dormi';
  let tip = '';
  if (friendName) {
    /* no advice on a friend's night */
  } else if (r.ratee) {
    tip = `Bonus pour demain : dors au moins ${pct(RULES.offTrackThreshold)} de la fenêtre entre ${fmtBorne(bounds.start)} et ${fmtBorne(bounds.end)} et gagne 25 % de pdv en plus.`;
  } else if (!r.isFirst && !r.perfect && r.inWin >= r.winLen) {
    tip = `Garde ces horaires demain, à 30 min près, pour une nuit parfaite : +${RULES.perfectBonus} pdv.`;
  } else if (r.isFirst) {
    tip = 'Première nuit : la régularité se calcule à partir de demain.';
  }

  return (
    <Sheet label={`${who} ${slept}`} onClose={onClose} className={`confirm${r.perfect ? ' gold-sheet' : ''}`}>
      {r.perfect ? (
        <p className="kicker">{justSaved ? 'Nuit parfaite' : `${fmtLong(day)} · nuit parfaite`}</p>
      ) : (
        !justSaved && <p className="note">{fmtLong(day)}</p>
      )}
      <h2>{who} {slept}</h2>
      <dl className="fb-stats">
        <div><dt>Régularité avec hier</dt><dd>{regTxt}</dd></div>
        <div><dt>Dans les bornes</dt><dd>{fmtDur(r.inWin)} sur {fmtDur(r.winLen)}</dd></div>
      </dl>
      <p className="total-row">
        <span className="fb-total">+{r.pts} pdv</span>
        {r.boost && <BoostPill />}
      </p>
      <ul className="fb-lines">
        <li><span>{fmtDur(r.inWin)} dans la fenêtre</span><span className="pts">+{Math.round(r.ptsIn)}</span></li>
        {r.outside > 0 && <li><span>{fmtDur(r.outside)} hors fenêtre</span><span className="pts">+{Math.round(r.ptsOut)}</span></li>}
        {r.simBonus > 0 && <li><span>Régularité &gt; {pct(RULES.similarityThreshold)}</span><span className="pts">+{r.simBonus}</span></li>}
        {r.perfectBonus > 0 && <li><span>Nuit parfaite</span><span className="pts">+{r.perfectBonus}</span></li>}
        {r.buff && <li><span>Retour dans les rails</span><span className="pts">+25 %</span></li>}
        {r.boost && <li><span>Boost semaine parfaite</span><span className="pts">× 2</span></li>}
      </ul>
      {showNaps && (
        <ul className="naps-list" aria-label="Siestes du jour">
          {naps.map((p, i) => (
            <li key={i}>
              <span>Sieste {fmtHM(p.start)} → {fmtHM(p.end)} · {fmtMin(p.res.dur)}</span>
              <span className="pts">+{p.res.pts} pdv {p.res.boost && <BoostPill />}</span>
            </li>
          ))}
        </ul>
      )}
      {tip && <p className="tip">{tip}</p>}
      <button type="button" className="btn primary" onClick={onClose} autoFocus>OK</button>
    </Sheet>
  );
}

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
