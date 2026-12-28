import { useEffect } from 'react';
import type { Bounds, Day, Nap, Night } from '../domain/types.ts';
import { RULES, fmtClock, nightTip, sleepPts, windowSpan } from '../domain/scoring.ts';
import { fmtDur, fmtLong, fmtMin } from '../domain/time.ts';

interface Props {
  night: Night;
  /** current bounds, for the advice about tomorrow */
  bounds: Bounds;
  /** a past night opened from a bar of the chart: its date on top and the day's naps */
  day?: Day;
  naps?: Nap[];
  /** advice for tomorrow; off for an older night or a friend's night */
  showTip?: boolean;
  /** a friend's night, read only: their name on top */
  friendName?: string;
  onClose: () => void;
}

/**
 * Full screen night result (Figma Projet Rising 1771:2 and 1774:113, 02/12): big pdv number, « pdv récoltés »,
 * the window (bounds, gauge of the part slept, sentence with the pdv of the night's sleep), centred bonuses, Continuer.
 * Orange with a dark card for a perfect night or a boost; violet glow without a card otherwise.
 * Shown right after saving a night, and the same screen opens from a bar of the chart (yours or a friend's).
 */
const pct = (streak: number) => Math.round(streak * RULES.streakStep * 100);

export function NightDoneScreen({ night, bounds, day, naps = [], showTip = true, friendName, onClose }: Props) {
  const r = night.res;
  const b = night.bounds;
  // Écran orange pour une nuit parfaite seulement (Ewen, 21/12 : « L'écran jaune n'est que pour les nuit parfaite »).
  const warm = r.perfect;
  const tip = showTip && !friendName ? nightTip(r, bounds) : '';
  const { from, to } = windowSpan(night, b);
  const napMin = naps.reduce((t, p) => t + p.res.dur, 0);
  const napPts = naps.reduce((t, p) => t + p.res.pts, 0);

  // Escape closes it, like the sheets.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const kicker = [friendName ? `Nuit de ${friendName}` : '', day !== undefined ? fmtLong(day) : ''].filter(Boolean).join(' · ');
  const slept = `${fmtDur(r.inWin)} dormies sur ${fmtDur(r.winLen)} de fenêtre`;
  // Real bed and wake times above the ends of the gauge (Ewen, 06/12): a bedtime before the window starts at the left edge.
  // When the gauge is too short, both times huddle at its centre so they do not overlap.
  const narrow = to - from < 0.36;
  const mid = ((from + to) / 2) * 100;
  const bedStyle = narrow ? { left: `${mid.toFixed(1)}%`, transform: 'translateX(-100%)', paddingRight: 6 } : { left: `${(from * 100).toFixed(1)}%` };
  const wakeStyle = narrow ? { left: `${mid.toFixed(1)}%`, paddingLeft: 6 } : { right: `${((1 - to) * 100).toFixed(1)}%` };
  const who = friendName ? `${friendName} a dormi` : 'Tu as dormi';

  return (
    <div className={`night-done${warm ? ' is-gold' : r.freeze === 'night' ? ' is-ice' : ''}`} role="dialog" aria-modal="true" aria-labelledby="ndNum">
      <div className="nd-hero">
        {kicker && <p className="nd-kicker">{kicker}</p>}
        <p className="nd-num" id="ndNum">{r.pts}</p>
        <p className="nd-label">pdv récoltés</p>
      </div>
      <div className="nd-win">
        <p className={`nd-hours${r.perfect ? ' is-perfect' : ''}`} aria-label={`Couché à ${fmtClock(night.bed)}, levé à ${fmtClock(night.wake)}`}>
          <span style={bedStyle}>{fmtClock(night.bed)}</span>
          <span style={wakeStyle}>{fmtClock(night.wake)}</span>
        </p>
        <div className="nd-track" role="img" aria-label={slept}>
          <span style={{ left: `${(from * 100).toFixed(1)}%`, right: `${((1 - to) * 100).toFixed(1)}%` }} />
        </div>
        <p className="nd-sentence">
          {who} {fmtDur(r.dur)}
          {r.perfect && <> : <b className="nd-hl">nuit parfaite</b></>}{' '}
          <b className="nd-plus">(+{sleepPts(r)} pdv)</b>
        </p>
      </div>
      {(!r.isFirst || r.buff || r.boost) && (
        <div className="nd-bonus">
          <p className="nd-bonus-title">Bonus</p>
          {r.freeze && <p>Gel de série utilisé : <b>{r.freeze === 'day' ? 'pour hier' : `série gardée à +${pct(r.streak ?? 0)} %`}</b></p>}
          {!r.isFirst && r.freeze !== 'night' && (r.streak
            ? <p>{r.streak === 1 ? '1re nuit régulière' : r.streak >= RULES.streakMax ? `${RULES.streakMax} nuits régulières ou plus` : `${r.streak}e nuit régulière de suite`} <b>+{pct(r.streak)} % (+{r.simBonus} pdv)</b></p>
            : <p>Régularité avec hier <b>+{r.simBonus}</b></p>)}
          {r.buff && <p>Retour dans les rails <b>+25 %</b></p>}
          {r.boost && <p>Boost <b>x2</b></p>}
        </div>
      )}
      {naps.length > 0 && (
        <p className="nd-naps">
          Siestes du jour : {fmtMin(napMin)} <b>+{napPts}</b>
        </p>
      )}
      {tip && <p className="nd-tip">{tip}</p>}
      <button type="button" className="nd-cta" onClick={onClose} autoFocus>Continuer</button>
    </div>
  );
}
