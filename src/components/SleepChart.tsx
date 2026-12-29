import type { KeyboardEvent } from 'react';
import type { Bounds, Day, Nap, Night } from '../domain/types.ts';
import { windowOf } from '../domain/nights.ts';
import { fmtBorne, fmtHM, fmtLong } from '../domain/time.ts';

interface Props {
  monday: Day;
  today: Day;
  nights: Record<string, Night>;
  /** days without a night kept by a « Gel de série » */
  frozenDays?: Day[];
  naps: Record<string, Nap[]>;
  bounds: Bounds;
  /** a saved night was touched; without it the bars are not touchable */
  onPick?: (day: Day) => void;
  /** today has no night yet: its whole column opens the entry, like « Ajouter mon temps de sommeil » (Ewen, 05/12) */
  onAdd?: () => void;
  /** yesterday's forgotten night: touching its column proposes to fill it with a gel (Ewen, 29/12) */
  onFill?: () => void;
}

// Geometry, in a viewBox 320 wide. Wide rounded bars (Figma Prototypes 14:604 / 14:750, 05/12).
const G = { left: 10, right: 270, top: 30, h: 150, over: 26, bw: 30 };
const STEP = (G.right - G.left) / 7;
const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
export const barX = (i: number) => G.left + STEP * (i + 0.5);
export const CHART_WIDTH = 320;

/** Ice over a column (Ewen, 28/12: « un effet gel sur le jour gelé »): frost with icicles on top, facets, light edge and a snowflake. */
function Ice({ id, x, y, h }: { id: string; x: number; y: number; h: number }) {
  const w = G.bw, r = w / 2, cx = x + r, cy = y + h / 2 + 4;
  return (
    <g className="ice" pointerEvents="none" aria-hidden="true">
      <clipPath id={id}><rect x={x} y={y} width={w} height={h} rx={Math.min(r, h / 2)} /></clipPath>
      <g clipPath={`url(#${id})`}>
        <path d={`M${x} ${y + h * 0.42}l${w} ${-w * 0.8}v${w * 0.5}l${-w} ${w * 0.8}z`} fill="#fff" fillOpacity={0.28} />
        <path d={`M${x} ${y + h * 0.78}l${w} ${-w * 0.7}v${w * 0.22}l${-w} ${w * 0.7}z`} fill="#fff" fillOpacity={0.3} />
        <path d={`M${x} ${y + h}v${-w * 0.7}l${w * 0.55} ${w * 0.7}zM${x + w} ${y + h}v${-w}l${-w * 0.4} ${w}z`} fill="#2f8fe0" fillOpacity={0.3} />
        <path d={`M${x} ${y}h${w}v17q-1.5 7 -3 0q-1.5 -5 -3 0q-2 14 -4 0q-1.5 -5 -3 0q-2 8 -4 0q-1.5 -5 -3 0q-2 17 -4 0q-1.5 -5 -3 0q-1.5 8 -3 0z`} fill="#fff" fillOpacity={0.88} />
      </g>
      <rect x={x + 0.75} y={y + 0.75} width={w - 1.5} height={Math.max(0, h - 1.5)} rx={Math.min(r, h / 2) - 0.75} fill="none" stroke="#e8f8ff" strokeWidth={1.5} />
      {h > 60 && (
        <g stroke="#fff" strokeWidth={1.7} strokeLinecap="round" fill="none">
          {[0, 60, 120, 180, 240, 300].map((a) => <path key={a} transform={`rotate(${a} ${cx} ${cy})`} d={`M${cx} ${cy}v-9M${cx - 2.6} ${cy - 8}l2.6 2.6l2.6 -2.6`} />)}
        </g>
      )}
    </g>
  );
}

const onKeys = (fn: () => void) => (ev: KeyboardEvent) => {
  if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); fn(); }
};

/**
 * One column per day, Monday to Sunday, drawn between the two bounds of the settings.
 * Nights in violet, perfect nights in a gold gradient. Naps (05/12): one small rounded line per nap
 * under the column, above the day letter, in the colour of the night.
 */
export function SleepChart({ monday, today, nights, frozenDays = [], naps, bounds, onPick, onAdd, onFill }: Props) {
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
        <linearGradient id="iceGrad" x1="0" x2="0.4" y1="0" y2="1">
          <stop offset="0" stopColor="#d9f4ff" /><stop offset=".5" stopColor="#7fd0ff" /><stop offset="1" stopColor="#4aa3f0" />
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
          const frozen = n.res.freeze === 'night';
          const y = G.top + s * px, h = Math.max(3, (e - s) * px);
          const bar = (
            <>
              <rect x={x} y={y} width={G.bw} height={h} rx={r}
                fill={n.res.perfect ? 'url(#perfGrad)' : frozen ? 'url(#iceGrad)' : 'var(--night-logged)'} className={n.res.perfect ? 'perfect' : undefined} />
              {frozen && <Ice id={`ice${d}`} x={x} y={y} h={h} />}
            </>
          );
          const open = () => onPick?.(d);
          shape = !onPick ? (
            <g aria-label={`${label} : ${fmtHM(n.bed)} → ${fmtHM(n.wake)}`}>
              <title>{label} : {fmtHM(n.bed)} → {fmtHM(n.wake)}</title>
              {bar}
              {napRects}
            </g>
          ) : (
            <g className="bar" role="button" tabIndex={0} aria-label={`${label} : ${fmtHM(n.bed)} → ${fmtHM(n.wake)}, voir le détail${n.res.freeze === 'night' ? ', nuit gelée' : ''}`}
              onClick={open} onKeyDown={onKeys(open)}>
              {/* Whole column is touchable, to tap a short night easily. */}
              {column}
              {bar}
              {napRects}
            </g>
          );
        } else if (d < today && frozenDays.includes(d)) {
          // Not saved, but kept by a « Gel de série » used for that day: an empty block of ice.
          shape = (
            <g>
              <title>{label} : jour gelé, ta série continue</title>
              <rect x={x} y={G.top} width={G.bw} height={G.h} rx={r} fill="url(#iceGrad)" fillOpacity={0.35} />
              <Ice id={`ice${d}`} x={x} y={G.top} h={G.h} />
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
        if (d === today - 1 && !n && onFill) {
          return (
            <g key={d}>
              <g className="add-night" role="button" tabIndex={0} aria-label={`${label} : remplir ma nuit`} onClick={onFill} onKeyDown={onKeys(onFill)}>
                {column}{shape}
                {!frozenDays.includes(d) && <path d={`M${cx - 6} ${G.top + G.h / 2}h12M${cx} ${G.top + G.h / 2 - 6}v12`} stroke="var(--ink-muted)" strokeWidth={2} strokeLinecap="round" pointerEvents="none" />}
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
