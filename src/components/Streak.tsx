import { useEffect } from 'react';
import type { NightResult } from '../domain/types.ts';
import { STREAK_GOAL, concept, flameTone, streakPct } from '../domain/streak.ts';

const nights = (n: number) => `${n} nuit${n > 1 ? 's' : ''} régulière${n > 1 ? 's' : ''}`;

/** Concept « jauge »: five cells, one per regular night in a row. `fresh`: the last cell fills on screen. */
export function Gauge({ streak, fresh = false, big = false }: { streak: number; fresh?: boolean; big?: boolean }) {
  const on = Math.min(streak, STREAK_GOAL);
  return (
    <span className={`gauge${on === STREAK_GOAL ? ' is-full' : ''}${big ? ' is-big' : ''}`} role="img" aria-label={`Jauge : ${on} sur ${STREAK_GOAL}`}>
      {Array.from({ length: STREAK_GOAL }, (_, i) => (
        <i key={i} className={i < on ? `on${fresh && i === on - 1 && streak <= STREAK_GOAL ? ' fresh' : ''}` : ''} />
      ))}
    </span>
  );
}

const TONES = {
  out: ['#6d6790', '#4a4469', '#8e88b0'],
  base: ['#ffb347', '#ff6a1f', '#ffe08a'],
  red: ['#ff5a4f', '#c3063c', '#ffb06b'],
  gold: ['#ffe27a', '#e8a317', '#fffbe0'],
} as const;

/** Concept « flamme »: a flame with the number of regular nights in a row; it changes colour from 5 on. */
export function Flame({ streak, size = 56, fresh = false }: { streak: number; size?: number; fresh?: boolean }) {
  const tone = streak <= 0 ? 'out' : streak >= STREAK_GOAL ? flameTone() : 'base';
  const [a, b, c] = TONES[tone];
  const id = `fl-${tone}`;
  return (
    <span className={`flame is-${tone}${fresh ? ' fresh' : ''}`} style={{ width: size, height: size * 1.2 }} role="img" aria-label={`Flamme : ${nights(streak)} de suite`}>
      <svg viewBox="0 0 50 60" aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
        </defs>
        <path d="M26 1c2 9 9 13 14 20 4 5 7 11 7 17 0 12-10 21-22 21S3 50 3 38c0-8 4-13 8-18 1 4 3 6 6 7-1-10 2-19 9-26z" fill={`url(#${id})`} />
        <path d="M25 27c2 5 11 9 11 18 0 7-5 12-11 12s-11-5-11-12c0-4 2-7 4-9 1 2 2 3 3 3 0-5 1-9 4-12z" fill={c} fillOpacity=".55" />
      </svg>
      <b style={{ fontSize: size * (streak > 9 ? 0.34 : 0.42) }}>{Math.max(0, streak)}</b>
    </span>
  );
}

/** Home screen, under the week: where the streak stands. `atRisk`: yesterday's night is missing. */
export function StreakCard({ streak, atRisk }: { streak: number; atRisk: boolean }) {
  const left = STREAK_GOAL - streak;
  const risk = 'Ta nuit d’hier manque : ta série est en danger.';
  if (concept() === 'gauge') {
    return (
      <section className={`streak-card is-gauge${left <= 0 ? ' is-full' : ''}`} aria-label="Bonus de régularité">
        <p className="sc-top"><b>Bonus de régularité</b><b className="sc-pct">{streak ? `+${streakPct(streak)} %` : '0 %'}</b></p>
        <Gauge streak={streak} />
        <p className="note">{atRisk && streak ? risk
          : left <= 0 ? 'Chargé à fond : tu en profites à chaque nuit régulière.'
          : streak ? `Encore ${nights(left)} pour le charger à fond (+${streakPct(STREAK_GOAL)} %).`
          : `${nights(STREAK_GOAL)} de suite pour le charger à fond (+${streakPct(STREAK_GOAL)} %).`}</p>
      </section>
    );
  }
  return (
    <section className={`streak-card is-flame${left <= 0 ? ` is-${flameTone()}` : ''}`} aria-label="Ta flamme">
      <Flame streak={streak} size={52} />
      <div>
        <p className="sc-top"><b>{streak ? `${nights(streak)} de suite` : 'Allume ta flamme'}</b></p>
        <p className="note">{atRisk && streak ? risk
          : left <= 0 ? `+${streakPct(streak)} % à chaque nuit régulière.`
          : streak ? `+${streakPct(streak)} % par nuit. Encore ${left} pour passer à +${streakPct(STREAK_GOAL)} %.`
          : `Dors aux mêmes heures deux nuits de suite : +${streakPct(1)} %.`}</p>
      </div>
    </section>
  );
}

/** Night result: the cell that fills or the flame that grows, with the pdv it brings; empty or out when the streak broke. */
export function StreakResult({ r }: { r: NightResult }) {
  const streak = r.streak ?? 0;
  const gauge = concept() === 'gauge';
  const picture = gauge ? <Gauge streak={streak} fresh={!r.freeze || r.freeze === 'day'} /> : <Flame streak={streak} size={58} fresh />;
  return (
    <div className="nd-streak">
      {picture}
      {r.freeze === 'night' ? <p>Gel de série utilisé : <b>{gauge ? 'ta jauge reste chargée' : 'ta flamme reste allumée'}</b></p>
        : streak ? <p>{gauge ? 'Bonus de régularité' : `${nights(streak)} de suite`} <b>+{r.streakPct ?? streakPct(streak)} % (+{r.simBonus} pdv)</b></p>
        : <p>{gauge ? 'Ta jauge est vide' : 'Ta flamme est éteinte'} : <b>{gauge ? 'elle se remplit' : 'elle se rallume'} dès ta prochaine nuit régulière</b></p>}
    </div>
  );
}

/** Full screen on the 5th regular night in a row, after the pdv. */
export function StreakGoalScreen({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const gauge = concept() === 'gauge';
  return (
    <div className={`night-done goal is-${gauge ? 'gauge' : flameTone()}`} role="dialog" aria-modal="true" aria-labelledby="goalTitle">
      <div className="goal-pic">{gauge ? <><p className="goal-pct">+{streakPct(STREAK_GOAL)} %</p><Gauge streak={STREAK_GOAL} big /></> : <Flame streak={STREAK_GOAL} size={170} fresh />}</div>
      <div className="goal-text">
        <h2 id="goalTitle">{gauge ? 'Bonus chargé à fond' : '5 nuits régulières de suite'}</h2>
        <p>{gauge ? <>Tu gagnes <b>+{streakPct(STREAK_GOAL)} %</b> à chaque prochaine nuit régulière, tant que ta série continue.</>
          : <>Ta flamme {flameTone() === 'red' ? 'passe au rouge' : 'devient dorée'} : <b>+{streakPct(STREAK_GOAL)} %</b> à chaque nuit régulière, au lieu de +{streakPct(1)} %.</>}</p>
      </div>
      <button type="button" className="nd-cta" onClick={onClose} autoFocus>Continuer</button>
    </div>
  );
}
