import type { Metric, WeekCompare } from '../domain/activity.ts';
import { fmtDur } from '../domain/time.ts';

const DAY2 = ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];

/** This week against last week up to the same day, as running totals Monday → Sunday (profile, and AheadScreen). */
export function WeekCompareCard({ c, metric: m }: { c: WeekCompare; metric: Metric }) {
  const fmt = (v: number) => (m === 'pts' ? <>{v} <small>pdv</small></> : fmtDur(v));
  const X = (i: number) => 24 + i * (272 / 6);
  const top = 16, h = 150;
  const max = Math.max(1, ...c.cur.slice(0, c.idx + 1), ...(c.prev ?? [])) * 1.08;
  const Y = (v: number) => top + h - (v / max) * h;
  const path = (arr: number[], a: number, b: number) =>
    arr.slice(a, b + 1).map((v, k) => `${k ? 'L' : 'M'}${X(a + k).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ');

  return (
    <section className="cmp-card">
      <div className="cmp-head">
        <div><p className="cmp-lbl cur">Cette semaine</p><p className="cmp-val">{fmt(c.curV)}</p></div>
        <div>
          <p className="cmp-lbl prev">La semaine dernière</p>
          {c.prevV !== null ? <p className="cmp-val prev">{fmt(c.prevV)}</p> : <p className="cmp-none">Pas encore de semaine passée</p>}
        </div>
      </div>
      <svg className="cmp-chart" viewBox="0 0 320 196" role="img"
        aria-label={`Cumul ${m === 'pts' ? 'des pdv' : 'des heures de sommeil'} jour par jour, cette semaine et la semaine dernière`}>
        <line x1={X(c.idx)} x2={X(c.idx)} y1={top - 6} y2={top + h + 4} className="today-line" />
        {c.prev && c.prevV !== null && (
          <>
            <path d={path(c.prev, 0, c.idx)} className="l-prev" />
            {c.idx < 6 && <path d={path(c.prev, c.idx, 6)} className="l-prev dash" />}
            <circle cx={X(c.idx)} cy={Y(c.prevV)} r={5} className="d-prev" />
          </>
        )}
        <path d={path(c.cur, 0, c.idx)} className="l-cur" />
        <circle cx={X(c.idx)} cy={Y(c.curV)} r={6} className="d-cur" />
        {DAY2.map((t, i) => (
          <text key={t} x={X(i)} y={top + h + 26} textAnchor="middle" className={i === c.idx ? 'on' : undefined}>{t}</text>
        ))}
      </svg>
    </section>
  );
}
