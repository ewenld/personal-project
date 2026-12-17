import type { KeyboardEvent } from 'react';
import type { Bounds, Day, Nap, Night } from '../domain/types.ts';
import { windowOf } from '../domain/nights.ts';
import { fmtBorne, fmtHM, fmtLong } from '../domain/time.ts';

interface Props {
  monday: Day;
  today: Day;
  nights: Record<string, Night>;
  naps: Record<string, Nap[]>;
  bounds: Bounds;
  /** a saved night was touched; without it the bars are not touchable */
  onPick?: (day: Day) => void;
  /** today has no night yet: its whole column opens the entry, like « Ajouter mon temps de sommeil » (Ewen, 05/12) */
  onAdd?: () => void;
}

// Geometry, in a viewBox 320 wide. Wide rounded bars (Figma Prototypes 14:604 / 14:750, 05/12).
const G = { left: 10, right: 270, top: 30, h: 150, over: 26, bw: 30 };
const STEP = (G.right - G.left) / 7;
const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
export const barX = (i: number) => G.left + STEP * (i + 0.5);
export const CHART_WIDTH = 320;

const onKeys = (fn: () => void) => (ev: KeyboardEvent) => {
  if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); fn(); }
};

/**
 * One column per day, Monday to Sunday, drawn between the two bounds of the settings.
 * Nights in violet, perfect nights in a gold gradient. Naps (05/12): one small rounded line per nap
 * under the column, above the day letter, in the colour of the night.
 */
export function SleepChart({ monday, today, nights, naps, bounds, onPick, onAdd }: Props) {
  const win = windowOf(bounds);
  const px = G.h / win.len;
  const bottom = G.top + G.h;
  const limMin = G.over / px;
  const clampT = (t: number) => Math.max(-limMin, Math.min(win.len + limMin, t));
  const r = G.bw / 2;

  return (
    <svg className="chart" viewBox={`0 0 ${CHART_WIDTH} ${bottom + G.over + 40}`} role="img"
      aria-label={`Nuits de la semaine entre ${fmtBorne(bounds.start)} et ${fmtBorne(bounds.end)}`}>
      <defs>
        <linearGradient id="perfGrad" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#fef0a9" /><stop offset="1" stopColor="#edad51" />
        </linearGradient>
      </defs>
      {/* Bound lines behind the bars (Ewen, 05/12) */}
      <line x1={2} x2={G.right + 4} y1={G.top} y2={G.top} stroke="var(--grid)" pointerEvents="none" />
      <line x1={2} x2={G.right + 4} y1={bottom} y2={bottom} stroke="var(--grid)" pointerEvents="none" />
      {LETTERS.map((letter, i) => {
        const d = monday + i;
        const cx = barX(i);
        const x = cx - r;
        const n = nights[d];
        const isToday = d === today;
        const label = fmtLong(d);
        const column = <rect x={cx - STEP / 2} y={G.top - G.over} width={STEP} height={G.h + 2 * G.over} fill="transparent" />;

        const napColor = n?.res.perfect ? 'var(--gold-mark)' : 'var(--bar)';
        const napRects = (naps[d] ?? []).map((p, k) => (
          <rect key={`n${k}`} x={x} y={bottom + G.over + 4 + k * 8} width={G.bw} height={5} rx={2.5} fill={napColor}>
            <title>Sieste {fmtHM(p.start)} → {fmtHM(p.end)}</title>
          </rect>
        ));

        let shape;
        if (n) {
          const s = clampT(n.bed - win.ws);
          const e = clampT(n.wake - win.ws);
          const bar = (
            <rect x={x} y={G.top + s * px} width={G.bw} height={Math.max(3, (e - s) * px)} rx={r}
              fill={n.res.perfect ? 'url(#perfGrad)' : 'var(--night-logged)'} className={n.res.perfect ? 'perfect' : undefined} />
          );
          const open = () => onPick?.(d);
          shape = !onPick ? (
            <g aria-label={`${label} : ${fmtHM(n.bed)} → ${fmtHM(n.wake)}`}>
              <title>{label} : {fmtHM(n.bed)} → {fmtHM(n.wake)}</title>
              {bar}
              {napRects}
            </g>
          ) : (
            <g className="bar" role="button" tabIndex={0} aria-label={`${label} : ${fmtHM(n.bed)} → ${fmtHM(n.wake)}, voir le détail`}
              onClick={open} onKeyDown={onKeys(open)}>
              {/* Whole column is touchable, to tap a short night easily. */}
              {column}
              {bar}
              {napRects}
            </g>
          );
        } else if (d < today) {
          shape = (
            <rect x={x + 0.5} y={G.top + 0.5} width={G.bw - 1} height={G.h - 1} rx={r - 0.5} fill="none" stroke="var(--grid)" strokeDasharray="3 3">
              <title>{label} : nuit non saisie, hors moyenne</title>
            </rect>
          );
        } else {
          shape = <rect x={x} y={G.top} width={G.bw} height={G.h} rx={r} fill="var(--bar)" fillOpacity={0.18}><title>{label} : à venir</title></rect>;
        }
        const sel = isToday && !n && (
          <rect x={x - 3} y={G.top - G.over - 2} width={G.bw + 6} height={G.h + 2 * G.over + 4} rx={r + 3} fill="none" stroke="var(--bar)" strokeWidth={1.5} />
        );
        const txt = (
          <text x={cx} y={bottom + G.over + 34} textAnchor="middle" fontSize={14} fontWeight={700} className={isToday ? 'today' : undefined}>
            {letter}
          </text>
        );

        if (isToday && !n && onAdd) {
          return (
            <g key={d}>
              <g className="add-night" role="button" tabIndex={0} aria-label="Ajouter mon temps de sommeil" onClick={onAdd} onKeyDown={onKeys(onAdd)}>
                {column}{shape}{sel}
              </g>
              {napRects}
              {txt}
            </g>
          );
        }
        return (
          <g key={d}>
            {shape}
            {!n && napRects}
            {sel}
            {txt}
          </g>
        );
      })}
      <text className="borne" x={G.right + 10} y={G.top + 4} fontSize={12}>{fmtBorne(bounds.start)}</text>
      <text className="borne" x={G.right + 10} y={bottom + 4} fontSize={12}>{fmtBorne(bounds.end)}</text>
    </svg>
  );
}
