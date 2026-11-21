import type { Bounds, Night } from '../domain/types.ts';
import type { WeekDay } from '../domain/nights.ts';
import { span, winHours } from '../domain/nights.ts';
import { evaluateNight } from '../domain/scoring.ts';
import { fmtH, hm } from '../domain/time.ts';

const fmtWeekday = new Intl.DateTimeFormat('fr-FR', { weekday: 'long' });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

interface Props {
  week: WeekDay[];
  nights: Night[];
  bounds: Bounds;
}

const TOP = 22, H = 150, LEFT = 8, RIGHT = 296, BAR = 26;

function barGeometry(n: Night, b: Bounds) {
  const W = winHours(b), px = H / W, lim = 1.5;
  const { s, e } = span(n, b);
  const cs = Math.max(-lim, Math.min(W + lim, s));
  const ce = Math.max(-lim, Math.min(W + lim, e));
  return { y: TOP + cs * px, h: Math.max(2, (ce - cs) * px) };
}

/** One bar per day of the week, drawn between the two bounds. */
export function SleepChart({ week, nights, bounds }: Props) {
  const step = (RIGHT - LEFT) / 7;
  const bottom = TOP + H;
  return (
    <svg className="chart" viewBox={`0 0 340 ${bottom + 50}`} role="img"
      aria-label={`Horaires de sommeil de la semaine entre ${fmtH(bounds.start)} et ${fmtH(bounds.end)}`}>
      {week.map((d, i) => {
        const x = LEFT + step * (i + 0.5) - BAR / 2;
        const g = d.night ? barGeometry(d.night, bounds) : { y: TOP, h: H };
        const perfect = d.night ? evaluateNight(nights, d.night, bounds).perfect : false;
        const fill = !d.night ? 'var(--bar-empty)' : perfect ? 'var(--bar-perfect)' : 'var(--bar)';
        const label = d.night
          ? `${cap(fmtWeekday.format(d.date))} : ${hm(new Date(d.night.bed))} à ${hm(new Date(d.night.wake))}`
          : `${cap(fmtWeekday.format(d.date))} : pas de nuit enregistrée`;
        return (
          <rect key={i} x={x} y={g.y} width={BAR} height={g.h} rx={4} fill={fill}>
            <title>{label}</title>
          </rect>
        );
      })}
      <line x1={4} x2={RIGHT + 4} y1={TOP} y2={TOP} stroke="currentColor" />
      <line x1={4} x2={RIGHT + 4} y1={bottom} y2={bottom} stroke="currentColor" />
      <text x={RIGHT + 8} y={TOP + 4} fontSize={13}>{fmtH(bounds.start)}</text>
      <text x={RIGHT + 8} y={bottom + 4} fontSize={13}>{fmtH(bounds.end)}</text>
      {week.map((d, i) => (
        <text key={`l${i}`} x={LEFT + step * (i + 0.5)} y={bottom + 40} textAnchor="middle" fontSize={12}
          fontWeight={d.isToday ? 600 : 400} opacity={d.isToday ? 1 : 0.55}>
          {d.letter}
        </text>
      ))}
    </svg>
  );
}
