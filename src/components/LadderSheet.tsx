import { useEffect, useState } from 'react';
import type { Day } from '../domain/types.ts';
import { weekRange } from '../domain/time.ts';
import { inviteLink, type LadderRow, type Social } from '../data/social.ts';
import { Sheet } from './Sheet.tsx';

interface Props {
  social: Social;
  monday: Day;
  inviteCode: string;
  onClose: () => void;
}

/** Weekly ladder: your pdv and your friends', best first, and the invite link. */
export function LadderSheet({ social, monday, inviteCode, onClose }: Props) {
  const [week, setWeek] = useState(monday);
  const [rows, setRows] = useState<LadderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shared, setShared] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setRows(null);
    setError(null);
    social.ladder(week).then((r) => alive && setRows(r), (e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [social, week]);

  const invite = async () => {
    const url = inviteLink(inviteCode);
    const text = 'Viens comparer tes nuits avec moi sur Sommeil 9 h.';
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Sommeil 9 h', text, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShared('Lien copié. Envoie-le à tes amis.');
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      setShared(url);
    }
  };

  const alone = rows !== null && rows.length <= 1;

  return (
    <Sheet label="Classement" onClose={onClose}>
      <h2>Classement</h2>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={week === monday} onClick={() => setWeek(monday)}>Cette semaine</button>
        <button role="tab" aria-selected={week === monday - 7} onClick={() => setWeek(monday - 7)}>Semaine dernière</button>
      </div>
      <p className="note">Semaine du {weekRange(week)} · pdv des nuits et des siestes</p>
      {error && <p className="err">{error}</p>}
      {!rows && !error && <p className="note">Chargement…</p>}
      {rows && (
        <ol className="ladder">
          {rows.map((r, i) => (
            <li key={r.userId} className={r.isMe ? 'me' : undefined}>
              <span className="rank">{rankOf(rows, i)}</span>
              <span className="who">{r.name}{r.isMe && <span className="note"> (toi)</span>}</span>
              <span className="pts">{r.pts} pdv</span>
            </li>
          ))}
        </ol>
      )}
      {alone && <p className="note">Tu es seul pour l’instant. Invite tes amis : ils apparaîtront ici dès qu’ils ouvrent ton lien.</p>}
      <button className="btn primary" onClick={invite}>Inviter un ami</button>
      {shared && <p className="note share-out">{shared}</p>}
      <div className="btns"><button type="button" className="btn secondary" onClick={onClose}>Fermer</button></div>
    </Sheet>
  );
}

/** 1, 2, 2, 4… : equal pdv share the same rank. */
export function rankOf(rows: LadderRow[], i: number): number {
  let k = i;
  while (k > 0 && rows[k - 1].pts === rows[i].pts) k--;
  return k + 1;
}
