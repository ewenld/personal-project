import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Day } from '../domain/types.ts';
import { betResult, betTarget } from '../domain/bet.ts';
import { fmtClock } from '../domain/scoring.ts';
import { fmtHM } from '../domain/time.ts';
import type { Bet, BetApi, FeedPost } from '../data/social.ts';
import { Avatar } from './Avatar.tsx';
import { ActionCard } from './ActionCard.tsx';
import { Sheet } from './Sheet.tsx';

const NO_BETS: Bet[] = [];

/** The bets of the last days and of the next night. Read again every few seconds while yours waits for someone. */
export function useBets(api: BetApi | undefined, today: Day) {
  const [bets, setBets] = useState<Bet[]>(NO_BETS);
  const load = useCallback(() => (api ? api.list(today).then(setBets, () => undefined) : Promise.resolve()), [api, today]);
  useEffect(() => { load(); }, [load]);
  const waiting = bets.some((b) => b.owner.isMe && !b.taker && b.day > today);
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [waiting, load]);
  return { bets, load };
}

/**
 * Top of the feed (Ewen, 29/12): the button to bet on your own bedtime, then the bets of the next night, the first
 * one to accept takes it. The next day the result goes on the post of the night (BetLine); until that night is
 * saved, the bet stays here.
 */
export function BetsTop({ api, bets, posts, today, defaultTime, onChanged }: {
  api: BetApi; bets: Bet[]; posts: FeedPost[]; today: Day;
  /** your evening bound, in minutes: the time proposed */
  defaultTime: number;
  onChanged: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = (p: Promise<void>) => p.then(() => { setError(null); return onChanged(); }, (e: Error) => setError(e.message));
  const mine = bets.some((b) => b.owner.isMe && b.day === today + 1);
  const saved = (b: Bet) => posts.some((p) => p.author.userId === b.owner.userId && p.day === b.day);
  // yours first, then those you can accept or have accepted
  const rank = (b: Bet) => (b.owner.isMe ? 0 : !b.taker ? 1 : b.taker.isMe ? 2 : 3);
  const shown = bets.filter((b) => b.day > today || (b.taker && b.day >= today - 1 && !saved(b)))
    .sort((a, b) => b.day - a.day || rank(a) - rank(b));
  return (
    <>
      {!mine && <ActionCard label="Parier sur mon heure de coucher" onClick={() => setOpen(true)} />}
      {error && <p className="err" role="alert">{error}</p>}
      {shown.map((b) => (
        <BetCard key={`${b.owner.userId}|${b.day}`} bet={b} today={today}
          onTake={() => run(api.take(b.owner.userId, b.day))} onDrop={() => run(api.drop(b.day))} />
      ))}
      {open && (
        <BetSheet defaultTime={defaultTime} onClose={() => setOpen(false)}
          onSave={(target) => { setOpen(false); run(api.place(today + 1, target)); }} />
      )}
    </>
  );
}

function BetCard({ bet: b, today, onTake, onDrop }: { bet: Bet; today: Day; onTake: () => void; onDrop: () => void }) {
  const time = fmtClock(b.target), next = b.day > today;
  const who = b.owner.isMe ? 'Tu' : b.owner.name;
  const lost = !next && betResult(b.target, null, b.day < today) === 'lost';
  // a bet between two friends takes one line, so that the nights stay near the top
  if (b.taker && !b.owner.isMe && !b.taker.isMe) {
    return (
      <div className="bet-line">
        <Avatar name={b.owner.name} photo={b.owner.photo} />
        <p>
          <b>{b.owner.name} a parié avec {b.taker.name} : au lit à {time}</b>
          <span className="note">{next ? 'La nuit prochaine' : lost ? `Nuit jamais saisie : ${b.taker.name} gagne` : `Résultat dès que ${b.owner.name} aura saisi sa nuit`}</span>
        </p>
      </div>
    );
  }
  return (
    <article className="post bet-card" aria-label={`Pari de ${b.owner.name}`}>
      <div className="post-who">
        <Avatar name={b.owner.name} photo={b.owner.photo} />
        <span><b>{b.owner.name}</b>{b.owner.isMe && <span className="note"> (toi)</span>}<br />
          <span className="note">{next ? 'pari pour la nuit prochaine' : b.day === today ? 'pari de la nuit dernière' : "pari d'hier"}</span></span>
      </div>
      <p className="post-title">{next ? `« Je te parie que la nuit prochaine je me couche à ${time} »` : `${who} ${b.owner.isMe ? 'as' : 'a'} parié sur un coucher à ${time}`}</p>
      {b.taker && (
        <p className="bet-vs"><Avatar name={b.taker.name} photo={b.taker.photo} />{b.taker.isMe ? 'Tu as accepté le pari' : `${b.taker.name} a accepté le pari`}</p>
      )}
      {lost && <p className="note">Nuit jamais saisie : {b.taker?.isMe ? 'tu gagnes' : `${b.taker?.name} gagne`} le pari.</p>}
      {!next && !lost && <p className="note">Résultat dès que {b.owner.isMe ? 'tu auras saisi ta nuit' : `${b.owner.name} aura saisi sa nuit`}.</p>}
      {next && !b.taker && (b.owner.isMe ? (
        <div className="bet-wait"><span className="note">En attente de quelqu'un pour l'accepter…</span><button type="button" className="link" onClick={onDrop}>Retirer</button></div>
      ) : (
        <>
          <button type="button" className="btn primary" onClick={onTake}>Accepter le pari</button>
          <p className="note">Tu gagnes si {b.owner.name} se couche après {time}.</p>
        </>
      ))}
    </article>
  );
}

function BetSheet({ defaultTime, onSave, onClose }: { defaultTime: number; onSave: (target: number) => void; onClose: () => void }) {
  const [time, setTime] = useState(fmtHM(defaultTime));
  const [error, setError] = useState<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const target = betTarget(time);
    if (target === null) return setError('Choisis une heure entre 18h et 6h du matin.');
    onSave(target);
  };
  return (
    <Sheet label="Parier sur mon heure de coucher" onClose={onClose} className="time-sheet bet-sheet">
      <form className="stack" onSubmit={submit} noValidate>
        <h2>Je te parie que la nuit prochaine…</h2>
        <div className="time-rows">
          <div className={`time-row${error ? ' error' : ''}`}>
            <label htmlFor="bet-time">Je me couche à</label>
            <input type="time" id="bet-time" step={600} value={time} onChange={(e) => { setTime(e.target.value); setError(null); }} />
          </div>
        </div>
        {error && <p className="err" role="alert">{error}</p>}
        <p className="note">Tu gagnes si tu te couches à cette heure ou avant. Une seule personne de tes groupes peut accepter le pari.</p>
        <div className="btns"><button type="submit" className="btn primary">Lancer le pari</button></div>
      </form>
    </Sheet>
  );
}

/** Result of an accepted bet, on the post of the night it was about. A short night keeps its hours hidden. */
export function BetLine({ bet: b, post: p }: { bet: Bet; post: FeedPost }) {
  if (!b.taker) return null;
  const won = betResult(b.target, p.night, false) === 'won';
  const [w, l] = won ? [b.owner, b.taker] : [b.taker, b.owner];
  return (
    <div className={`bet-line${won ? ' won' : ''}`}>
      <Avatar name={w.name} photo={w.photo} />
      <p>
        <b>{w.isMe ? 'Tu as' : `${w.name} a`} gagné le pari contre {l.isMe ? 'toi' : l.name}</b>
        <span className="note">Coucher parié : {fmtClock(b.target)}{!p.night.res.ratee && ` · en vrai : ${fmtClock(p.night.bed)}`}</span>
      </p>
    </div>
  );
}
