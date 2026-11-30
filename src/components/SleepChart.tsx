import type { Bounds, Day, Nap, Night } from '../domain/types.ts';
import { windowOf } from '../domain/nights.ts';
import { fmtBorne, fmtHM, fmtLong } from '../domain/time.ts';

interface Props {
  monday: Day;
  today: Day;
  nights: Record<string, Night>;
  naps: Record<string, Nap[]>;
  bounds: Bounds;
  /** a saved night was touched; without it the bars are not touchable (a friend's chart) */
  onPick?: (day: Day) => void;
}

// Geometry, in a viewBox 320 wide.
const G = { left: 10, right: 270, top: 30, h: 150, over: 26, bw: 21 };
const STEP = (G.right - G.left) / 7;
const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
export const barX = (i: number) => G.left + STEP * (i + 0.5);
export const CHART_WIDTH = 320;

/**
 * One column per day, Monday to Sunday, drawn between the two bounds of the settings.
 * Naps: small neon blue blocks stacked at the bottom of the column, above the day letter.
 */
export function SleepChart({ monday, today, nights, naps, bounds, onPick }: Props) {
  const win = windowOf(bounds);
  const px = G.h / win.len;
  const bottom = G.top + G.h;
  const limMin = G.over / px;
  const clampT = (t: number) => Math.max(-limMin, Math.min(win.len + limMin, t));

  return (
    <svg className="chart" viewBox={`0 0 ${CHART_WIDTH} ${bottom + G.over + 30}`} role="img"
      aria-label={`Nuits de la semaine entre ${fmtBorne(bounds.start)} et ${fmtBorne(bounds.end)}`}>
      <defs>
        <linearGradient id="napGrad" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#0a6cff" /><stop offset=".5" stopColor="var(--nap)" /><stop offset="1" stopColor="#0a6cff" />
        </linearGradient>
        <filter id="napGlow" x="-60%" y="-150%" width="220%" height="400%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="1.3" result="b" />
          <feFlood floodColor="#3cc8ff" floodOpacity=".45" />
          <feComposite in2="b" operator="in" result="g" />
          <feMerge><feMergeNode in="g" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      {LETTERS.map((letter, i) => {
        const d = monday + i;
        const cx = barX(i);
        const x = cx - G.bw / 2;
        const n = nights[d];
        const isToday = d === today;
        const label = fmtLong(d);

        // Naps: stacked 2 px apart, height proportional to duration (same scale as nights).
        // If the stack touches the night bar, it starts 2 px under the bar.
        const dayNaps = naps[d] ?? [];
        const gap = 2;
        const floor = bottom + G.over + 8;
        const barEnd = n ? G.top + clampT(n.wake - win.ws) * px : bottom;
        const hs = dayNaps.map((p) => Math.max(3, p.res.dur * px));
        const stack = hs.reduce((t, h) => t + h, 0) + gap * Math.max(0, hs.length - 1);
        let y = Math.max(barEnd + gap, floor - stack);
        const napRects = dayNaps.map((p, k) => {
          const y0 = y;
          y += hs[k] + gap;
          return (
            <rect key={`n${k}`} x={x} y={y0} width={G.bw} height={hs[k]} fill="url(#napGrad)" filter="url(#napGlow)">
              <title>Sieste {fmtHM(p.start)} → {fmtHM(p.end)}</title>
            </rect>
          );
        });

        let shape;
        if (n) {
          const s = clampT(n.bed - win.ws);
          const e = clampT(n.wake - win.ws);
          const bar = (
            <rect x={x} y={G.top + s * px} width={G.bw} height={Math.max(3, (e - s) * px)}
              fill={n.res.perfect ? 'var(--gold)' : 'var(--night-logged)'} />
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
              onClick={open} onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); open(); } }}>
              {/* Whole column is touchable, to tap a short night easily. */}
              <rect x={cx - STEP / 2} y={G.top - G.over} width={STEP} height={G.h + 2 * G.over} fill="transparent" />
              {bar}
              {napRects}
            </g>
          );
        } else if (d < today) {
          shape = (
            <rect x={x + 0.5} y={G.top + 0.5} width={G.bw - 1} height={G.h - 1} fill="var(--bg)" stroke="var(--ink-muted)" strokeDasharray="3 3">
              <title>{label} : nuit non saisie, comptée 0 h</title>
            </rect>
          );
        } else {
          shape = <rect x={x} y={G.top} width={G.bw} height={G.h} fill="var(--line)"><title>{label} : à venir</title></rect>;
        }

        return (
          <g key={d}>
            {shape}
            {!n && napRects}
            {isToday && !n && (
              <rect x={x - 3} y={G.top - G.over - 2} width={G.bw + 6} height={G.h + 2 * G.over + 4} fill="none" stroke="var(--ink)" strokeWidth={1.5} />
            )}
            <text x={cx} y={bottom + G.over + 22} textAnchor="middle" fontSize={12}
              fontWeight={isToday ? 600 : undefined} fill={isToday ? undefined : 'var(--ink-muted)'}>
              {letter}
            </text>
          </g>
        );
      })}
      <line x1={2} x2={G.right + 4} y1={G.top} y2={G.top} stroke="var(--ink)" pointerEvents="none" />
      <line x1={2} x2={G.right + 4} y1={bottom} y2={bottom} stroke="var(--ink)" pointerEvents="none" />
      <text x={G.right + 10} y={G.top + 4} fontSize={12}>{fmtBorne(bounds.start)}</text>
      <text x={G.right + 10} y={bottom + 4} fontSize={12}>{fmtBorne(bounds.end)}</text>
    </svg>
  );
}
