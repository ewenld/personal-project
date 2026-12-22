import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Day } from '../domain/types.ts';
import { fmtDur } from '../domain/time.ts';
import { fmtClock } from '../domain/scoring.ts';
import { windowOf } from '../domain/nights.ts';
import type { FeedPost, LadderRow, Social } from '../data/social.ts';
import { Avatar } from './Avatar.tsx';

/**
 * Fil des nuits (maquette du prototype, Ewen 14/12 → 20/12), 2e onglet en bas de l'app.
 * Ce matin puis hier : ta nuit et celles des membres de tes groupes, partagées d'office.
 * Post façon Strava : « Horaire de sommeil » (21h40 → 7h30) puis « Durée », et le petit graphique de la semaine
 * de l'auteur, la nuit du post en couleur pleine. Une nuit courte n'affiche ni heures ni graphique (ton bienveillant).
 * Un cœur (« vague d'encouragement », une par personne) et une bulle pour commenter ; « N commentaires » les déplie,
 * sans aperçu du dernier (Ewen, 20/12).
 */
export function FeedTab({ social, today, me, onOpenProfile, onOpenFriend }: {
  social: Social;
  today: Day;
  me: { name: string; photo: string | null };
  onOpenProfile: () => void;
  onOpenFriend: (r: LadderRow) => void;
}) {
  const [posts, setPosts] = useState<FeedPost[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => social.feed(today).then((p) => { setPosts(p); setError(null); }, (e: Error) => setError(e.message)), [social, today]);
  useEffect(() => { load(); }, [load]);

  const mine = posts?.filter((p) => p.day === today) ?? [];
  const yest = posts?.filter((p) => p.day !== today) ?? [];
  const props = { social, today, reload: load, onOpenFriend, setError };
  return (
    <>
      <button className="gear me-btn" onClick={onOpenProfile} aria-label="Mon profil"><Avatar name={me.name} photo={me.photo} /></button>
      <h1 className="feed-h1">Fil des nuits</h1>
      {error && <p className="err">{error}</p>}
      {posts === null && !error && <p className="note">Chargement…</p>}
      {mine.length > 0 && <><h2 className="feed-day">Ce matin</h2>{mine.map((p) => <Post key={p.author.userId + p.day} post={p} {...props} />)}</>}
      {yest.length > 0 && <><h2 className="feed-day">Hier</h2>{yest.map((p) => <Post key={p.author.userId + p.day} post={p} {...props} />)}</>}
      {posts?.length === 0 && <p className="note">Les nuits de tes amis apparaîtront ici chaque matin.</p>}
    </>
  );
}

function Post({ post: p, social, today, reload, onOpenFriend, setError }: {
  post: FeedPost; social: Social; today: Day; reload: () => void;
  onOpenFriend: (r: LadderRow) => void; setError: (e: string | null) => void;
}) {
  const [cheered, setCheered] = useState(p.cheered);
  const [writing, setWriting] = useState(false);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const r = p.night.res;
  const kind = r.perfect ? 'perfect' : r.ratee ? 'short' : 'ok';
  const who = p.author.isMe ? null : p.author.name;
  const when = p.day === today ? 'ce matin' : 'hier';
  const title = kind === 'perfect' ? 'Nuit parfaite ✨'
    : kind === 'short' ? (who ? `Nuit courte. ${who} repart ce soir 💪` : 'Nuit courte. Ce soir, on repart 💪')
    : `${fmtDur(r.dur)} de sommeil`;
  const cheers = p.cheers - (p.cheered ? 1 : 0) + (cheered ? 1 : 0);

  const toggle = () => {
    const on = !cheered;
    setCheered(on);
    social.cheer(p.author.userId, p.day, on).catch((e: Error) => { setCheered(!on); setError(e.message); });
  };
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    social.comment(p.author.userId, p.day, text).then(() => { setText(''); setWriting(false); setOpen(true); reload(); }, (err: Error) => setError(err.message));
  };
  const head = (
    <>
      <Avatar name={p.author.name} photo={p.author.photo} badge={p.author.badge} />
      <span><b>{p.author.name}</b>{p.author.isMe && <span className="note"> (toi)</span>}<br /><span className="note">{when}</span></span>
    </>
  );
  return (
    <article className={`post${kind === 'perfect' ? ' is-perfect' : ''}${kind === 'short' ? ' is-soft' : ''}`} aria-label={`Nuit de ${p.author.name}, ${when}`}>
      {p.author.isMe ? <div className="post-who">{head}</div> : (
        <button type="button" className="post-who" aria-label={`Voir l'accueil de ${p.author.name}`}
          onClick={() => onOpenFriend({ ...p.author, pts: 0, nightToday: p.day === today })}>{head}</button>
      )}
      <p className={`post-title${kind === 'perfect' ? ' pt-gold' : ''}`}>{title}</p>
      {kind === 'short' ? (
        <p className="post-meta">Seconde chance ce soir : {who ? 'ses' : 'tes'} pdv x1,25</p>
      ) : (
        <>
          <div className="post-stats">
            <div><span>Horaire de sommeil</span><b>{fmtClock(p.night.bed)} → {fmtClock(p.night.wake)}</b></div>
            <div><span>Durée</span><b>{fmtDur(r.dur)}</b></div>
          </div>
          <WeekMini post={p} today={today} />
        </>
      )}
      {(cheers > 0 || p.comments.length > 0) && (
        <div className="post-sum">
          <span>{cheers > 0 && `${cheers} vague${cheers > 1 ? 's' : ''} d'encouragement`}</span>
          {p.comments.length > 0 && (
            <button type="button" className="link" onClick={() => setOpen(!open)} aria-expanded={open}>
              {p.comments.length} commentaire{p.comments.length > 1 ? 's' : ''}
            </button>
          )}
        </div>
      )}
      <div className="post-acts">
        <button type="button" className={`act like${cheered ? ' on' : ''}`} onClick={toggle} aria-pressed={cheered} aria-label="Envoyer une vague d'encouragement">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z" /></svg>
        </button>
        <button type="button" className={`act${writing ? ' on-msg' : ''}`} onClick={() => setWriting(!writing)} aria-expanded={writing} aria-label="Commenter">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-9l-4.5 3.5v-3.5H4a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1z" /></svg>
        </button>
      </div>
      {open && (
        <ul className="words">
          {p.comments.map((c) => (
            <li key={c.id}><span className="w-av"><Avatar name={c.name} photo={c.photo} /></span><p><b>{c.name}</b> · {c.body}</p></li>
          ))}
        </ul>
      )}
      {writing && (
        <form className="inline post-write" onSubmit={send} noValidate>
          <input className="text-input" maxLength={300} value={text} onChange={(e) => setText(e.target.value)} autoFocus
            placeholder={p.author.isMe ? 'Ajouter un commentaire' : `Écrire à ${p.author.name}`} aria-label="Commentaire" />
          <button className="btn primary" type="submit" disabled={!text.trim()}>Envoyer</button>
        </form>
      )}
    </article>
  );
}

/** The author's week (Monday → Sunday) between their bounds; the night of the post in full colour, the others pale. */
function WeekMini({ post: p, today }: { post: FeedPost; today: Day }) {
  const win = windowOf(p.bounds);
  const W = 280, top = 10, h = 124, step = W / 7, bw = 22;
  const y = (m: number) => top + Math.max(0, Math.min(1, (m - win.ws) / win.len)) * h;
  const monday = p.day - (((p.day + 3) % 7) + 7) % 7;
  const byDay = new Map(p.week.map((n) => [n.day, n]));
  return (
    <svg className="post-chart" viewBox={`0 0 ${W} ${top + h + 28}`} role="img" aria-label={`Nuits de la semaine de ${p.author.name}`}>
      <defs><linearGradient id="pcGold" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fef0a9" /><stop offset="1" stopColor="#edad51" /></linearGradient></defs>
      <line x1="0" x2={W} y1={top} y2={top} stroke="rgba(255,255,255,.1)" />
      <line x1="0" x2={W} y1={top + h} y2={top + h} stroke="rgba(255,255,255,.1)" />
      {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((l, i) => {
        const d = monday + i, n = byDay.get(d), cx = step * (i + 0.5), x = cx - bw / 2, on = d === p.day;
        let bar;
        if (n) {
          const a = y(n.bed), b = Math.max(a + 3, y(n.wake));
          bar = <rect x={x} y={a} width={bw} height={b - a} rx={bw / 2} fill={n.perfect ? 'url(#pcGold)' : '#9a78dc'} opacity={on ? 1 : 0.45} />;
        } else if (d < today) {
          bar = <rect x={x + 0.5} y={top + 0.5} width={bw - 1} height={h - 1} rx={bw / 2} fill="none" stroke="rgba(255,255,255,.18)" strokeDasharray="3 3" />;
        } else {
          bar = <rect x={x} y={top} width={bw} height={h} rx={bw / 2} fill="#9a78dc" opacity={0.08} />;
        }
        return (
          <g key={i}>
            {bar}
            <text x={cx} y={top + h + 20} textAnchor="middle" fontSize="11" fontWeight="700" fill={on ? '#e3d8fb' : 'rgba(255,255,255,.4)'}>{l}</text>
          </g>
        );
      })}
    </svg>
  );
}

const ICON_HOME = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" /></svg>;
const ICON_FEED = <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="6.5" rx="2" /><rect x="4" y="13.5" width="16" height="6.5" rx="2" /></svg>;

/** Two tabs fixed at the bottom of the screen, just above the iPhone gesture bar (Ewen, 17/12 and 20/12). */
export function TabBar({ tab, onTab }: { tab: 'home' | 'feed'; onTab: (t: 'home' | 'feed') => void }) {
  const item = (k: 'home' | 'feed', icon: JSX.Element, label: string) => (
    <button type="button" className={`tab${tab === k ? ' on' : ''}`} aria-current={tab === k ? 'page' : undefined} onClick={() => onTab(k)}>
      {icon}<span>{label}</span>
    </button>
  );
  return <nav className="tabbar" aria-label="Onglets">{item('home', ICON_HOME, 'Accueil')}{item('feed', ICON_FEED, 'Fil')}</nav>;
}
