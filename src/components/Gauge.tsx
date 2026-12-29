import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Bounds, NightResult } from '../domain/types.ts';
import { GAUGE_CELLS, GAUGE_LOSS, gaugePct } from '../domain/gauge.ts';
import { regularAdvice } from '../domain/scoring.ts';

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
export function GaugeCard({ cells, atRisk, bounds }: { cells: number; atRisk: boolean; bounds: Bounds }) {
  const left = GAUGE_CELLS - cells;
  return (
    <section className={`gauge-card${left <= 0 ? ' is-full' : ''}`} aria-label="Bonus de régularité">
      <p className="gc-top"><b>Bonus de régularité</b><b className="gc-pct">{cells ? `+${gaugePct(cells)}\u00a0%` : '0\u00a0%'}</b></p>
      <Gauge cells={cells} />
      <p className="note">{atRisk && cells ? `Ta nuit d’hier manque : ${plural(Math.min(cells, GAUGE_LOSS))} en jeu.`
        : left <= 0 ? 'Chargé à fond : tu en profites à chaque nuit régulière.'
        : `${regularAdvice(bounds)} pour remplir une case.`}</p>
    </section>
  );
}

/** Night result: the cell that fills with the pdv it brings, or the cells lost. `bounds`: your window, for the advice (none on a friend's night). */
export function GaugeResult({ r, bounds }: { r: NightResult; bounds?: Bounds }) {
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
        : !regular && lost > 0 && <p><b>{plural(lost)} perdue{lost > 1 ? 's' : ''}</b></p>}
      {!regular && !r.freeze && bounds && <p>{regularAdvice(bounds)} pour remplir une case.</p>}
    </div>
  );
}

/** Animation of the full charge, in ms: one cell every STEP, then the burst. */
const START = 350, STEP = 260;
const spark = (n: number, near: number, spread: number) => Array.from({ length: n }, (_, i) => ({
  angle: (i * 360) / n + (i % 3) * 5, far: near + (i % 4) * spread, size: 4 + (i % 3) * 2, late: i % 2, hue: i % 3,
}));
const SPARKS = spark(40, 130, 62), CELL_SPARKS = spark(12, 46, 10);

function Burst({ sparks, rings }: { sparks: typeof SPARKS; rings: number }) {
  return (
    <span className="burst" aria-hidden="true">
      {Array.from({ length: rings }, (_, i) => <i key={i} className="ring" style={{ animationDelay: `${i * 0.14}s` }} />)}
      {sparks.map((k, i) => (
        <i key={`s${i}`} className={`spark hue-${k.hue}`} style={{ '--a': `${k.angle}deg`, '--far': `${k.far}px`, width: k.size, height: k.size, animationDelay: `${k.late * 0.12}s` } as CSSProperties} />
      ))}
    </span>
  );
}

const lessMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function useEscape(onClose: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
}

/**
 * Full screen for each new cell, before the pdv of the night (Ewen, 29/12: « à chaque nouveau bloc acquis faut un écran qui arrive avant les pdv »).
 * The new cell fills, with a small burst, and the bonus goes from `fromPct` to `pct` (0: filled without a bonus yet).
 */
export function GaugeCellScreen({ cells, fromPct, pct, onClose }: { cells: number; fromPct: number; pct: number; onClose: () => void }) {
  const [filled, setFilled] = useState(lessMotion);
  useEffect(() => {
    if (filled) return;
    const t = setTimeout(() => setFilled(true), 650);
    return () => clearTimeout(t);
  }, [filled]);
  useEscape(onClose);
  const left = GAUGE_CELLS - cells;
  const shown = filled ? pct : fromPct;
  return (
    <div className={`night-done goal is-cell${filled ? ' is-charged' : ''}`} role="dialog" aria-modal="true" aria-labelledby="cellTitle">
      <div className="goal-pic">
        <p className="goal-pct" aria-hidden="true">{shown ? '+' : ''}{shown}{'\u00a0'}%</p>
        <div className="goal-gauge">
          <Gauge cells={filled ? cells : cells - 1} fresh={filled} big />
          {filled && <span className="cell-spot" style={{ left: `${((cells - 0.5) / GAUGE_CELLS) * 100}%` }}><Burst sparks={CELL_SPARKS} rings={1} /></span>}
        </div>
      </div>
      <div className="goal-text">
        <h2 id="cellTitle">{cells === 1 ? '1re case remplie' : 'Une case de plus'}</h2>
        {pct > 0
          ? <p>Ta nuit régulière te rapporte <b>+{pct}{'\u00a0'}%</b>. Encore {plural(left)} pour charger ton bonus à fond.</p>
          : <p>Ton bonus revient à la prochaine nuit régulière.</p>}
      </div>
      <button type="button" className="nd-cta" onClick={onClose} autoFocus>Continuer</button>
    </div>
  );
}

/**
 * Full screen when the gauge fills up, before the pdv of the night (Ewen, 28/12 23:36). The cells charge one by one while the bonus climbs
 * and the gauge shakes, then a flash, rays and a big burst (Ewen, 29/12: « une mega animation pour quand ça se rempli au max »).
 */
export function GaugeFullScreen({ onClose }: { onClose: () => void }) {
  const [cells, setCells] = useState(() => (lessMotion() ? GAUGE_CELLS : 0));
  const full = cells >= GAUGE_CELLS;
  useEffect(() => {
    if (full) return;
    const t = setTimeout(() => setCells(cells + 1), cells ? STEP : START);
    return () => clearTimeout(t);
  }, [cells, full]);
  useEscape(onClose);
  return (
    <div className={`night-done goal is-mega${full ? ' is-charged' : ''}`} role="dialog" aria-modal="true" aria-labelledby="goalTitle">
      {full && <span className="goal-fx" aria-hidden="true"><i className="goal-rays" /></span>}
      {full && <span className="goal-flash" aria-hidden="true" />}
      <div className="goal-pic">
        <p className="goal-pct" aria-hidden="true">+{gaugePct(cells)}{'\u00a0'}%</p>
        <div className="goal-gauge" style={{ '--shake': `${cells}px` } as CSSProperties}>
          <Gauge cells={cells} fresh={!full} big />
          {full && <Burst sparks={SPARKS} rings={3} />}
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
