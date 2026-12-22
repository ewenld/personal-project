import { useEffect, useState } from 'react';
import type { Bounds, Day } from '../domain/types.ts';
import type { WeekStats } from '../domain/scoring.ts';
import { fmtDur, fmtMin } from '../domain/time.ts';
import { fmtPts } from '../domain/shop.ts';
import { zonePts } from '../domain/results.ts';
import { ladderZone, rankOf, sortLadder, type Group, type LadderRow, type Social } from '../data/social.ts';
import { Avatar } from './Avatar.tsx';
import { PdvHeart } from './Shop.tsx';

interface Props {
  monday: Day;
  stats: WeekStats;
  /** the week before, or null if it has no data */
  before: WeekStats | null;
  bounds: Bounds;
  /** online only: your groups, for the first screen (your place in the ladder) */
  social?: Social | null;
  groups?: Group[] | null;
  onEnd: () => void;
}

interface Ladders { now: LadderRow[]; prev: LadderRow[] | null }

/**
 * Recap of the week, every Sunday from 20:00, like the weekly recap of Alan (Ewen, 20/12, two screenshots):
 * (1) your place in a group's ladder: you, the friends just above and below, the places won or lost since last week;
 * (2) your pdv of the week in big, 4 tiles and a message from Slip (the x2 boost is told there).
 * Without a group with friends (or offline), only the second screen. Choices of Claude to validate: the first group
 * is shown, chips switch to the others; the 4 tiles; no share button for now (Ewen: « pas besoin du bouton partager encore »).
 */
export function WeekRecap({ monday, stats: s, before: p, social, groups, onEnd }: Props) {
  const withFriends = (groups ?? []).filter((g) => g.members > 1);
  const steps = social && withFriends.length ? 2 : 1;
  const [step, setStep] = useState(1);
  const screen = steps === 1 ? 2 : step;

  return (
    <div className="recap rc" role="dialog" aria-modal="true" aria-label="Ton récap de la semaine">
      <div className="rc-progress" role="progressbar" aria-label={`Étape ${Math.min(step, steps)} sur ${steps}`}
        aria-valuemin={1} aria-valuemax={steps} aria-valuenow={Math.min(step, steps)}>
        <span style={{ width: `${(Math.min(step, steps) / steps) * 100}%` }} />
      </div>
      <div className="rc-head">
        {screen === 2 && steps === 2 && (
          <button type="button" className="rc-back" onClick={() => setStep(1)} aria-label="Retour">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
        )}
        <p>Ton récap de la semaine</p>
      </div>
      <div className="rc-body">
        {screen === 1 && social
          ? <LadderScreen social={social} groups={withFriends} monday={monday} />
          : <WeekScreen s={s} p={p} />}
      </div>
      <div className="rc-foot">
        {screen === 1
          ? <button type="button" className="btn primary" onClick={() => setStep(2)} autoFocus>Voir ma semaine</button>
          : <button type="button" className="btn primary" onClick={onEnd} autoFocus>Terminer</button>}
      </div>
    </div>
  );
}

function LadderScreen({ social, groups, monday }: { social: Social; groups: Group[]; monday: Day }) {
  const [groupId, setGroupId] = useState(groups[0].id);
  const [full, setFull] = useState(false);
  const [data, setData] = useState<Record<string, Ladders>>({});
  const [error, setError] = useState<string | null>(null);
  const g = groups.find((x) => x.id === groupId) ?? groups[0];

  useEffect(() => {
    if (data[g.id]) return;
    let alive = true;
    // The whole week (to Sunday), and the week before for the places won or lost.
    Promise.all([
      social.ladder(g.id, monday, monday + 6),
      social.ladder(g.id, monday - 7, monday - 1).catch(() => null),
    ]).then(
      ([now, prev]) => alive && setData((d) => ({ ...d, [g.id]: { now, prev } })),
      (e: Error) => alive && setError(e.message),
    );
    return () => { alive = false; };
  }, [social, g.id, monday, data]);

  const lad = data[g.id];
  const chips = groups.length > 1 && (
    <div className="rc-chips" role="group" aria-label="Choisir le groupe">
      {groups.map((x) => (
        <button key={x.id} type="button" className={`rc-chip${x.id === g.id ? ' on' : ''}`} aria-pressed={x.id === g.id}
          onClick={() => { setGroupId(x.id); setFull(false); }}>{x.name}</button>
      ))}
    </div>
  );
  if (!lad) {
    return <>{chips}<section className="rc-card">{error ? <p className="err">{error}</p> : <p className="note">Chargement…</p>}</section></>;
  }

  const rows = lad.now;
  const i = Math.max(0, rows.findIndex((r) => r.isMe));
  const rank = rankOf(rows, i);
  const j = lad.prev ? lad.prev.findIndex((r) => r.isMe) : -1;
  const prevHasPts = !!lad.prev && lad.prev.some((r) => r.pts > 0);
  const delta = lad.prev && j >= 0 && prevHasPts ? rankOf(lad.prev, j) - rank : null;
  // One zone bonus per ladder: pdv and hours of sleep (Ewen, 22/12).
  const bySleep = sortLadder(rows, 'sleepMin');
  const si = bySleep.findIndex((r) => r.isMe);
  const ptsBonus = i < ladderZone(rows) ? zonePts(rank) : 0;
  const sleepBonus = si >= 0 && si < ladderZone(bySleep, 'sleepMin') ? zonePts(rankOf(bySleep, si, 'sleepMin')) : 0;
  const from = full ? 0 : Math.max(0, Math.min(i - 1, rows.length - 3));
  const shown = full ? rows : rows.slice(from, from + 3);
  const pl = (n: number) => `${n} place${n > 1 ? 's' : ''}`;
  let msg = rank === 1 ? 'Tu finis premier du groupe, bravo !'
    : delta !== null && delta > 0 ? `Tu as gagné ${pl(delta)}, continue comme ça !`
    : delta !== null && delta < 0 ? `Tu as perdu ${pl(-delta)}, la semaine prochaine sera ta revanche !`
    : delta === 0 ? 'Même place que la semaine dernière. Quelques nuits de plus dans ta fenêtre et tu montes !'
    : 'La semaine prochaine, on vise plus haut !';
  if (ptsBonus && sleepBonus) msg += ` Tu finis dans les deux zones bonus : +${ptsBonus} pdv pour tes points de vie et +${sleepBonus} pdv pour tes heures de sommeil.`;
  else if (ptsBonus) msg += ` Tu finis dans la zone bonus : +${ptsBonus} pdv pour toi.`;
  else if (sleepBonus) msg += ` Tu finis dans la zone bonus des heures de sommeil : +${sleepBonus} pdv pour toi.`;

  return (
    <>
      <section className="rc-hero">
        <p className="rc-k">Tu as fini</p>
        <p className="rc-big">#{rank}</p>
        <p className="rc-sub">sur {rows.length} dans {g.name}</p>
      </section>
      {chips}
      <section className="rc-card">
        <h2>{g.name}</h2>
        <ol className="ladder rc-ladder">
          {shown.map((r) => {
            const k = rows.indexOf(r);
            return (
              <li key={r.userId} className={[r.isMe ? 'me' : '', rankOf(rows, k) === 1 ? 'first' : ''].join(' ')}>
                <span className="rank">{rankOf(rows, k)}</span>
                <span className="who">
                  <Avatar name={r.name} photo={r.photo} badge={r.badge} />
                  <span className="who-name">{r.name}</span>
                  {r.isMe && delta ? <span className={`rc-delta ${delta > 0 ? 'up' : 'down'}`}>{delta > 0 ? `▲ +${delta}` : `▼ −${-delta}`}</span> : null}
                </span>
                <span className="pts">{fmtPts(r.pts)}</span>
              </li>
            );
          })}
        </ol>
        <p className="rc-msg">{msg}</p>
        {rows.length > 3 && (
          <button type="button" className="rc-link" onClick={() => setFull(!full)}>{full ? 'Voir moins' : 'Voir le classement complet'}</button>
        )}
      </section>
    </>
  );
}

function WeekScreen({ s, p }: { s: WeekStats; p: WeekStats | null }) {
  const d = p ? s.pts - p.pts : 0;
  const nights = (n: number) => `nuit${n > 1 ? 's' : ''} parfaite${n > 1 ? 's' : ''}`;
  const tiles: [string, string, string][] = [
    ['✨', `${s.full}/7`, nights(s.full)],
    ['🌙', fmtDur(s.avg ?? 0), 'en moyenne par nuit'],
    p
      ? ['📈', d > 0 ? `+${fmtPts(d)}` : d < 0 ? fmtPts(-d) : '=', d > 0 ? "pdv de plus que la semaine d'avant" : d < 0 ? "pdv de moins que la semaine d'avant" : "autant que la semaine d'avant"]
      : ['📈', '1re', 'semaine sur Slip'],
    ['😴', s.napMin ? fmtMin(s.napMin) : '0 min', 'de sieste'],
  ];
  // Boost x2 (Ewen, 20/12) : une nuit parfaite de plus que la semaine d'avant (N+1), ou une semaine parfaite.
  const target = Math.min(7, s.full + 1);
  const note = s.isPerfect
    ? 'Semaine parfaite ! Tes 7 nuits ont rempli toute ta fenêtre. Ta nuit de dimanche à lundi et tes siestes de lundi comptent double, en plus du x1,25.'
    : s.boost
      ? `${s.full} ${nights(s.full)} cette semaine, contre ${s.prevFull} la semaine d'avant : bravo ! Ta nuit de dimanche à lundi et tes siestes de lundi comptent double.`
      : `${s.full ? `${s.full} ${nights(s.full)}` : 'Aucune nuit parfaite'} cette semaine. Fais-en au moins ${target} d'ici dimanche prochain pour décrocher le boost x2 le lundi suivant.`;
  return (
    <>
      <section className="rc-hero">
        <p className="rc-k">Tu as gagné</p>
        <p className="rc-big rc-pdv">{fmtPts(s.pts)}</p>
        <p className="rc-sub">pdv cette semaine</p>
      </section>
      <div className="rc-tiles">
        {tiles.map(([ic, n, l]) => (
          <div key={l} className="rc-tile"><span className="rc-ic" aria-hidden="true">{ic}</span><b>{n}</b><span>{l}</span></div>
        ))}
      </div>
      <section className="rc-card rc-note">
        <span className="rc-from" aria-hidden="true"><PdvHeart /></span>
        <div>
          <p>{note}</p>
          {s.boost && <p className="rc-boost">Boost x2 débloqué pour lundi</p>}
        </div>
      </section>
    </>
  );
}
