import { useState } from 'react';
import type { Bounds, Day } from '../domain/types.ts';
import type { WeekStats } from '../domain/scoring.ts';
import { fmtBorne, fmtDur, fmtMin, weekRange } from '../domain/time.ts';
import { BoostPill } from './ActionCard.tsx';

interface Props {
  monday: Day;
  stats: WeekStats;
  /** the week before, or null if it has no data */
  before: WeekStats | null;
  bounds: Bounds;
  onEnd: () => void;
}

function Row({ label, a, b, fmt }: { label: string; a: number; b: number; fmt: (x: number) => string }) {
  const d = a - b;
  const dTxt = d === 0 ? '=' : `${d > 0 ? '+' : '−'} ${fmt(Math.abs(d))}`;
  return (
    <tr>
      <th scope="row">{label}</th>
      <td>{fmt(b)}</td>
      <td className={d > 0 ? 'up' : ''}>{fmt(a)} <span className="delta">{dTxt}</span></td>
    </tr>
  );
}

/** Recap shown once per new week, in 3 steps: the week, the comparison, the boost. */
export function WeekRecap({ monday, stats: s, before: p, bounds, onEnd }: Props) {
  const [step, setStep] = useState(1);
  const gold = step === 3 && s.isPerfect;

  let body;
  if (step === 1) {
    body = (
      <>
        <p className="kicker">Ta semaine du {weekRange(monday)}</p>
        <p className="big">{s.pts} <small>pdv gagnés</small></p>
        <dl className="fb-stats">
          <div><dt>Sommeil total</dt><dd>{fmtDur(s.nightMin)}</dd>{s.napMin > 0 && <dt>+ {fmtMin(s.napMin)} de sieste</dt>}</div>
          <div><dt>Moyenne par nuit</dt><dd>{fmtDur(s.avg ?? 0)}</dd>{s.napAvg >= 1 && <dt>+ {fmtMin(s.napAvg)} de sieste</dt>}</div>
          <div><dt>Nuits parfaites</dt><dd>{s.perfect} sur 7</dd></div>
        </dl>
      </>
    );
  } else if (step === 2) {
    body = !p ? (
      <>
        <p className="kicker">Comparaison</p>
        <h2>C'était ta première semaine</h2>
        <p>La comparaison avec la semaine précédente arrive dès la semaine prochaine.</p>
      </>
    ) : (
      <>
        <p className="kicker">Comparaison</p>
        <h2>{s.pts >= p.pts ? "Mieux que la semaine d'avant" : "Un peu moins bien que la semaine d'avant"}</h2>
        <p>
          {s.pts > p.pts ? `+${s.pts - p.pts} pdv par rapport à la semaine d'avant.`
            : s.pts < p.pts ? `${p.pts - s.pts} pdv de moins que la semaine d'avant.`
            : "Autant de pdv que la semaine d'avant."}
        </p>
        <table className="cmp">
          <thead><tr><th /><th scope="col">{weekRange(monday - 7)}</th><th scope="col">{weekRange(monday)}</th></tr></thead>
          <tbody>
            <Row label="Points de vie" a={s.pts} b={p.pts} fmt={(x) => `${x} pdv`} />
            <Row label="Sommeil total" a={s.nightMin} b={p.nightMin} fmt={fmtDur} />
            <Row label="Moyenne par nuit" a={s.avg ?? 0} b={p.avg ?? 0} fmt={fmtDur} />
            <Row label="Siestes" a={s.napMin} b={p.napMin} fmt={fmtMin} />
            <Row label="Nuits parfaites" a={s.perfect} b={p.perfect} fmt={String} />
          </tbody>
        </table>
      </>
    );
  } else {
    body = s.isPerfect ? (
      <>
        <p className="kicker">Semaine parfaite</p>
        <p className="big">× 2</p>
        <h2>Boost débloqué pour lundi</h2>
        <p>
          Tes 7 nuits ont rempli toute ta fenêtre, de {fmtBorne(bounds.start)} à {fmtBorne(bounds.end)}. Les siestes de ce
          lundi et ta nuit du lundi au mardi comptent double, en plus du × 1,25.
        </p>
        <p><BoostPill /> s'affichera à côté de chaque pdv gagné grâce au boost.</p>
      </>
    ) : (
      <>
        <p className="kicker">Boost</p>
        <h2>Pas de boost cette fois</h2>
        <p>{s.full} nuit{s.full > 1 ? 's' : ''} sur 7 {s.full > 1 ? 'ont' : 'a'} rempli toute ta fenêtre.</p>
        <p className="callout">
          Dors de {fmtBorne(bounds.start)} à {fmtBorne(bounds.end)} les 7 nuits de cette semaine pour gagner un <strong>boost × 2</strong> lundi prochain.
        </p>
      </>
    );
  }

  return (
    <div className={`recap${gold ? ' is-gold' : ''}`} role="dialog" aria-modal="true" aria-label="Récap de ta semaine">
      <div className="dots" aria-label={`Étape ${step} sur 3`}>
        {[1, 2, 3].map((i) => <span key={i} className={i <= step ? 'on' : ''} />)}
      </div>
      {body}
      <div className="btns">
        {step > 1 && <button type="button" className="btn secondary" onClick={() => setStep(step - 1)}>Retour</button>}
        {step < 3
          ? <button type="button" className="btn primary" onClick={() => setStep(step + 1)} autoFocus>Suivant</button>
          : <button type="button" className="btn primary" onClick={onEnd} autoFocus>C'est parti</button>}
      </div>
    </div>
  );
}
