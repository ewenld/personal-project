import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import type { NightResult } from '../domain/types.ts';
import { GAUGE_CELLS, GAUGE_LOSS, gaugePct } from '../domain/gauge.ts';

const nights = (n: number) => `${n} nuit${n > 1 ? 's' : ''} régulière${n > 1 ? 's' : ''}`;
const plural = (n: number) => `${n} case${n > 1 ? 's' : ''}`;

/**
 * The regularity gauge (Ewen, 28/12): five cells, one per regular night.
 * `fresh`: the last cell fills on screen; `lost`: cells that have just emptied, or are about to.
 */
export function Gauge({ cells, fresh = false, lost = 0, big = false }: { cells: number; fresh?: boolean; lost?: number; big?: boolean }) {
  return (
    <span className={`gauge${cells >= GAUGE_CELLS ? ' is-full' : ''}${big ? ' is-big' : ''}`} role="img" aria-label={`Jauge : ${cells} sur ${GAUGE_CELLS}`}>
      {Array.from({ length: GAUGE_CELLS }, (_, i) => (
        <i key={i} className={i < cells ? `on${fresh && i === cells - 1 ? ' fresh' : ''}` : i < cells + lost ? 'lost' : ''} />
      ))}
    </span>
  );
}

/** Home screen, under the week. `atRisk`: yesterday's night is missing. */
export function GaugeCard({ cells, atRisk }: { cells: number; atRisk: boolean }) {
  const left = GAUGE_CELLS - cells;
  return (
    <section className={`gauge-card${left <= 0 ? ' is-full' : ''}`} aria-label="Bonus de régularité">
      <p className="gc-top"><b>Bonus de régularité</b><b className="gc-pct">{cells ? `+${gaugePct(cells)}\u00a0%` : '0\u00a0%'}</b></p>
      <Gauge cells={cells} />
      <p className="note">{atRisk && cells ? `Ta nuit d’hier manque : ${plural(Math.min(cells, GAUGE_LOSS))} en jeu.`
        : left <= 0 ? 'Chargé à fond : tu en profites à chaque nuit régulière.'
        : `${cells ? 'Encore ' : ''}${nights(left)} pour le charger à fond (+${gaugePct(GAUGE_CELLS)}\u00a0%).`}</p>
    </section>
  );
}

/** Night result: the cell that fills with the pdv it brings, or the cells lost. */
export function GaugeResult({ r }: { r: NightResult }) {
  const cells = r.cells ?? 0, lost = r.cellsLost ?? 0;
  // first cell after an off-track night with an empty gauge: filled, but no bonus yet
  const warm = cells === 1 && !r.gaugePct && !lost && !r.freeze;
  const regular = !!r.gaugePct || warm;
  return (
    <div className="nd-gauge">
      <Gauge cells={cells} fresh={regular && cells < GAUGE_CELLS} lost={regular ? 0 : lost} />
      {warm && <p><b>1re case remplie.</b> Ton bonus revient à la prochaine nuit régulière.</p>}
      {!warm && regular && <p>Bonus de régularité <b>+{r.gaugePct}{'\u00a0'}% (+{r.simBonus} pdv)</b></p>}
      {r.prevMissing && !r.freeze && lost > 0 && regular && <p>{plural(lost + 1)} perdues pour hier, 1 regagnée</p>}
      {r.freeze === 'night' ? <p>Gel de série utilisé : <b>ta jauge ne bouge pas</b></p>
        : !regular && lost > 0 ? <p><b>{plural(lost)} perdue{lost > 1 ? 's' : ''}.</b> Une nuit à tes heures habituelles en remplit une.</p>
        : !regular && <p>Une nuit à tes heures habituelles remplit une case.</p>}
    </div>
  );
}

/** Animation of the full charge, in ms: one cell every STEP, then the burst. */
const START = 350, STEP = 260;
const SPARKS = Array.from({ length: 18 }, (_, i) => ({ angle: i * 20 + (i % 3) * 5, far: 120 + (i % 4) * 28, size: 4 + (i % 3) * 2 }));

/**
 * Full screen when the gauge fills up, before the pdv of the night (Ewen, 28/12 23:36). The cells charge one by one while the bonus climbs,
 * then a burst of light (Ewen, 28/12: « une animation quand la charge se charge au maximum »).
 */
export function GaugeFullScreen({ onClose }: { onClose: () => void }) {
  const [cells, setCells] = useState(() => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? GAUGE_CELLS : 0));
  const full = cells >= GAUGE_CELLS;
  useEffect(() => {
    if (full) return;
    const t = setTimeout(() => setCells(cells + 1), cells ? STEP : START);
    return () => clearTimeout(t);
  }, [cells, full]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className={`night-done goal${full ? ' is-charged' : ''}`} role="dialog" aria-modal="true" aria-labelledby="goalTitle">
      <div className="goal-pic">
        <p className="goal-pct" aria-hidden="true">+{gaugePct(cells)}{'\u00a0'}%</p>
        <div className="goal-gauge">
          <Gauge cells={cells} fresh={!full} big />
          {full && (
            <span className="burst" aria-hidden="true">
              <i className="ring" /><i className="ring late" />
              {SPARKS.map((k) => (
                <i key={k.angle} className="spark" style={{ '--a': `${k.angle}deg`, '--far': `${k.far}px`, width: k.size, height: k.size } as CSSProperties} />
              ))}
            </span>
          )}
        </div>
      </div>
      <div className="goal-text">
        <h2 id="goalTitle">Bonus chargé à fond</h2>
        <p>Tu gagnes <b>+{gaugePct(GAUGE_CELLS)}{'\u00a0'}%</b> à chaque prochaine nuit régulière, tant que ta jauge est pleine.</p>
      </div>
      <button type="button" className="nd-cta" onClick={onClose} autoFocus>Continuer</button>
    </div>
  );
}
