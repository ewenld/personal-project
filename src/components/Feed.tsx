import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Day } from '../domain/types.ts';
import { fmtDur, fmtLong } from '../domain/time.ts';
import { fmtClock } from '../domain/scoring.ts';
import { windowOf } from '../domain/nights.ts';
import type { Bet, FeedPost, LadderRow, NewsPost, Social, Talk } from '../data/social.ts';
import { Avatar } from './Avatar.tsx';
import { BetLine, BetsTop, useBets } from './Bets.tsx';

/**
 * Fil des nuits (maquette du prototype, Ewen 14/12 → 20/12), 2e onglet en bas de l'app.
 * Ce matin puis hier : ta nuit et celles des membres de tes groupes, partagées d'office. Les nuits plus anciennes se
 * chargent quand on arrive en bas (scroll infini, Ewen 27/12).
 * Post façon Strava : « Horaire de sommeil » (21h40 → 7h30) puis « Durée », et le petit graphique de la semaine
 * de l'auteur, la nuit du post en couleur pleine. Une nuit courte n'affiche ni heures ni graphique (ton bienveillant).
 * Un like (pouce levé, un par personne) avec les petites photos de ceux qui ont liké, comme Strava ; le texte reste
 * « N vagues d'encouragement » (Ewen, 23/12). Une bulle
 * pour commenter ; « N commentaires » ouvre la discussion, sans aperçu du dernier (Ewen, 20/12).
 */
export function FeedTab({ social, today, openNight, onOpened, me, bedtime, onOpenProfile, onOpenFriend }: {
  social: Social;
  today: Day;
  /** from the « X a commenté ta nuit » notification: open the discussion of my night of that day,
   * or of the night of `owner` (someone answered under a night I commented, Ewen 27/12) */
  openNight: { day: Day; owner: string | null } | null;
  onOpened: () => void;
  me: { name: string; photo: string | null };
  /** your evening bound, in minutes: the time proposed for a bet */
  bedtime: number;
  onOpenProfile: () => void;
  onOpenFriend: (r: LadderRow) => void;
}) {
  const [posts, setPosts] = useState<FeedPost[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** the oldest day already read: the next nights to load are before it */
  const [oldest, setOldest] = useState<Day>(today - 1);
  const [done, setDone] = useState(false);
  const fail = (e: Error): FeedPost[] => { setError(e.message); return []; };
  /** Reads every day from `from` to `to` and puts them in place of what the screen has for these days. */
  const reload = useCallback((from: Day, to: Day) => social.feed(today, to + 1, from).then((fresh) => {
    setPosts((old) => [...(old ?? []).filter((p) => p.day < from || p.day > to), ...fresh].sort((a, b) => b.day - a.day || b.night.wake - a.night.wake));
    setError(null);
    return fresh;
  }, fail), [social, today]);
  useEffect(() => { setOldest(today - 1); setDone(false); reload(today - 1, today); }, [reload, today]);

  const { bets, load: loadBets } = useBets(social.bets, today);
  const [news, setNews] = useState<NewsPost[]>([]);
  // no message shown if it can't be read: the nights matter more
  const loadNews = useCallback(() => social.news().then(setNews, () => undefined), [social]);
  useEffect(() => { loadNews(); }, [loadNews]);

  // endless scroll: the line at the bottom of the feed loads the two days before when it comes near the screen
  const end = useRef<HTMLParagraphElement>(null);
  const ready = posts !== null;
  useEffect(() => {
    if (!end.current || !ready || done) return;
    let alive = true, busy = false;
    const seen = new IntersectionObserver((es) => {
      if (busy || !es.some((x) => x.isIntersecting)) return;
      busy = true;
      social.feed(today, oldest).then((older) => {
        if (!alive) return;
        setError(null);
        if (older.length === 0) { setDone(true); return; }
        setPosts((old) => [...(old ?? []).filter((p) => p.day >= oldest), ...older]);
        setOldest(Math.min(...older.map((p) => p.day)));
      }, (e: Error) => { if (alive) fail(e); }).finally(() => { busy = false; });
    }, { rootMargin: '200px' });
    seen.observe(end.current);
    return () => { alive = false; seen.disconnect(); };
  }, [social, today, oldest, ready, done]);

  /** the post whose « Discussion » screen is open (slides in from the right, Ewen 22/12 with a Strava screenshot) */
  const [talk, setTalk] = useState<{ key: string } | null>(null);
  const keyOf = (p: FeedPost) => `${p.author.userId}|${p.day}`;
  useEffect(() => {
    if (!openNight) return;
    let alive = true;
    // the feed may already be on screen without the new comment: read it again first, down to that night if it is older
    const from = Math.min(openNight.day, oldest);
    reload(from, today).then((ps) => {
      if (!alive) return;
      if (ps.length > 0) setOldest(from);
      const night = ps.find((p) => (openNight.owner ? p.author.userId === openNight.owner : p.author.isMe) && p.day === openNight.day);
      if (night) setTalk({ key: keyOf(night) });
      onOpened();
    });
    return () => { alive = false; };
  }, [openNight]); // eslint-disable-line react-hooks/exhaustive-deps
  const talkNews = talk ? news.find((n) => n.id === talk.key) ?? null : null;
  const newsCard = (n: NewsPost) => (
    <NewsCard key={n.id} news={n} social={social} today={today} me={me} onLiked={loadNews} setError={setError} onTalk={() => setTalk({ key: n.id })} />
  );
  // each message sits above the nights of its day, and goes down with the feed
  const shownNews = news.filter((n) => n.day <= today && (done || n.day >= oldest));
  const newsBefore = (i: number) => shownNews.filter((n) => n.day >= posts![i].day && (i === 0 || n.day < posts![i - 1].day));
  const lastDay = posts?.length ? posts[posts.length - 1].day : Infinity;
  const talkPost = talk ? posts?.find((p) => keyOf(p) === talk.key) ?? null : null;
  const props = { social, today, me, onLiked: reload, onOpenFriend, setError, onTalk: (p: FeedPost) => setTalk({ key: keyOf(p) }) };
  return (
    <>
      <button className="gear me-btn" onClick={onOpenProfile} aria-label="Mon profil"><Avatar name={me.name} photo={me.photo} /></button>
      <h1 className="feed-h1">Fil des nuits</h1>
      {error && <p className="err">{error}</p>}
      {posts === null && !error && <p className="note">Chargement…</p>}
      {social.bets && posts && <BetsTop api={social.bets} bets={bets} posts={posts} today={today} defaultTime={bedtime} onChanged={loadBets} />}
      {/* no « Ce matin » / « Hier » headings: each post already says its day (Ewen 22/12) */}
      {posts?.map((p, i) => (
        <Fragment key={p.author.userId + p.day}>
          {newsBefore(i).map(newsCard)}
          <Post post={p} bet={bets.find((b) => b.owner.userId === p.author.userId && b.day === p.day)} {...props} />
        </Fragment>
      ))}
      {ready && shownNews.filter((n) => n.day < lastDay).map(newsCard)}
      {ready && !done && <p ref={end} className="note feed-more" role="status">Chargement…</p>}
      {done && posts?.length === 0 && <p className="note">Les nuits de tes amis apparaîtront ici chaque matin.</p>}
      {talk && talkPost && (
        <Discussion key={talk.key} talk={talkPost} onClose={() => setTalk(null)}
          onSend={(body) => social.comment(talkPost.author.userId, talkPost.day, body).then(async () => { await reload(talkPost.day, talkPost.day); })}>
          <NightHead post={talkPost} today={today} />
        </Discussion>
      )}
      {talkNews && (
        <Discussion key={talkNews.id} talk={talkNews} onClose={() => setTalk(null)}
          onSend={(body) => social.commentNews(talkNews.id, body).then(loadNews)}>
          <p className="post-title">{talkNews.title}</p>
          <p className="talk-meta">{newsWhen(talkNews.day, today)}</p>
        </Discussion>
      )}
    </>
  );
}

function postText(p: FeedPost, today: Day) {
  const r = p.night.res;
  const kind = r.perfect ? 'perfect' : r.ratee ? 'short' : 'ok';
  const who = p.author.isMe ? null : p.author.name;
  const when = p.day === today ? 'ce matin' : p.day === today - 1 ? 'hier' : fmtLong(p.day).toLowerCase();
  /** « ce soir » only makes sense for the last two nights */
  const recent = p.day >= today - 1;
  const title = kind === 'perfect' ? 'Nuit parfaite ✨'
    : kind === 'short' && !recent ? 'Nuit courte'
    : kind === 'short' ? (who ? `Nuit courte. ${who} repart ce soir 💪` : 'Nuit courte. Ce soir, on repart 💪')
    : `${fmtDur(r.dur)} de sommeil`;
  return { r, kind, when, title };
}

function Post({ post: p, bet, social, today, me, onLiked, onOpenFriend, setError, onTalk }: {
  post: FeedPost; bet?: Bet; social: Social; today: Day; me: { name: string; photo: string | null };
  onLiked: (from: Day, to: Day) => void;
  onOpenFriend: (r: LadderRow) => void; setError: (e: string | null) => void; onTalk: (p: FeedPost) => void;
}) {
  const { r, kind, when, title } = postText(p, today);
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
          onClick={() => onOpenFriend({ ...p.author, pts: 0, sleepMin: 0, nightToday: p.day === today })}>{head}</button>
      )}
      <p className={`post-title${kind === 'perfect' ? ' pt-gold' : ''}`}>{title}</p>
      {kind !== 'short' && (
        <>
          <div className="post-stats">
            <div><span>Horaire de sommeil</span><b>{fmtClock(p.night.bed)} → {fmtClock(p.night.wake)}</b></div>
            <div><span>Durée</span><b>{fmtDur(r.dur)}</b></div>
          </div>
          <WeekMini post={p} today={today} />
        </>
      )}
      {bet && <BetLine bet={bet} post={p} />}
      <PostFoot talk={p} me={me} onTalk={() => onTalk(p)} setError={setError}
        onCheer={(on) => social.cheer(p.author.userId, p.day, on)} onLiked={() => onLiked(p.day, p.day)} />
    </article>
  );
}

/** Under a post: who liked, how many comments, then the like and comment buttons. */
function PostFoot({ talk: p, me, onCheer, onLiked, onTalk, setError }: {
  talk: Talk; me: { name: string; photo: string | null };
  onCheer: (on: boolean) => Promise<void>;
  /** the like is saved: read the post again, so that the discussion shows it too */
  onLiked: () => void;
  onTalk: () => void; setError: (e: string | null) => void;
}) {
  const [cheered, setCheered] = useState(p.cheered);
  useEffect(() => setCheered(p.cheered), [p.cheered]);
  const likes = p.cheers - (p.cheered ? 1 : 0) + (cheered ? 1 : 0);
  // your photo comes and goes at once, without waiting for the server
  const others = p.cheerers.filter((m) => !m.isMe);
  const likers = (cheered ? [{ userId: 'me', ...me }, ...others] : others).slice(0, 3);
  const lastTap = useRef(0);

  const toggle = () => {
    const on = !cheered, tap = ++lastTap.current;
    setCheered(on);
    onCheer(on).then(
      () => { if (tap === lastTap.current) onLiked(); },
      (e: Error) => { setCheered(!on); setError(e.message); },
    );
  };
  return (
    <>
      {(likes > 0 || p.comments.length > 0) && (
        <div className="post-sum">
          <span className="post-likes">{likes > 0 && <><Likers people={likers} />{likes} vague{likes > 1 ? 's' : ''} d'encouragement</>}</span>
          {p.comments.length > 0 && (
            <button type="button" className="link" onClick={() => onTalk()}>
              {p.comments.length} commentaire{p.comments.length > 1 ? 's' : ''}
            </button>
          )}
        </div>
      )}
      <div className="post-acts">
        <button type="button" className={`act like${cheered ? ' on' : ''}`} onClick={toggle} aria-pressed={cheered} aria-label="Envoyer une vague d'encouragement">
          {ICON_LIKE}
        </button>
        <button type="button" className="act" onClick={() => onTalk()} aria-label="Commenter">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-9l-4.5 3.5v-3.5H4a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1z" /></svg>
        </button>
      </div>
    </>
  );
}

/** « aujourd'hui », « hier », « vendredi 25 décembre » */
const newsWhen = (day: Day, today: Day) => (day >= today ? "aujourd'hui" : day === today - 1 ? 'hier' : fmtLong(day).toLowerCase());

/** A message of Slip (Ewen, 28/12: « Mise à jour : … »): no author, a violet card, liked and commented like a night. */
function NewsCard({ news: n, social, today, me, onLiked, onTalk, setError }: {
  news: NewsPost; social: Social; today: Day; me: { name: string; photo: string | null };
  onLiked: () => void; onTalk: () => void; setError: (e: string | null) => void;
}) {
  return (
    <article className="post post-news" aria-label={n.title}>
      <span className="note">{newsWhen(n.day, today)}</span>
      <p className="post-title">{n.title}</p>
      {n.body.map((t) => <p key={t}>{t}</p>)}
      <PostFoot talk={n} me={me} onTalk={onTalk} setError={setError} onCheer={(on) => social.cheerNews(n.id, on)} onLiked={onLiked} />
    </article>
  );
}

const ICON_LIKE = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 10.5V20H4.2A1.2 1.2 0 0 1 3 18.8v-7.1a1.2 1.2 0 0 1 1.2-1.2z" />
    <path d="M7 10.5 10.8 3.2c1.6 0 2.7 1.1 2.7 2.7V9h5a2 2 0 0 1 2 2.3l-1.15 7A2 2 0 0 1 17.4 20H7z" />
  </svg>
);

/** Small round photos of the last people who liked (the letter of the name without a photo). */
function Likers({ people }: { people: { userId: string; name: string; photo: string | null }[] }) {
  if (people.length === 0) return null;
  return (
    <span className="av-stack" role="img" aria-label={`Encouragements de ${people.map((m) => m.name).join(', ')}`}>
      {people.map((m) => <Avatar key={m.userId} name={m.name} photo={m.photo} />)}
    </span>
  );
}

/** « il y a 19 heures », like Strava. */
export function ago(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} heure${h > 1 ? 's' : ''}`;
  const d = Math.floor(h / 24);
  return `il y a ${d} jour${d > 1 ? 's' : ''}`;
}

/**
 * « Discussion » screen of a night, as on Strava (Ewen, 22/12 with a screenshot): it slides in from the right,
 * the back arrow sends it back to the right. Top: the week chart, the title, « name · ce matin · duration »,
 * the likes with the photos of who liked, then the comments; « Ajouter un commentaire » + « Envoyer » at the bottom.
 */
function Discussion({ talk: p, children, onClose, onSend }: {
  talk: Talk;
  /** what it is about: the night, or the message of Slip */
  children: ReactNode;
  onClose: () => void; onSend: (body: string) => Promise<void>;
}) {
  const [leaving, setLeaving] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const back = () => { setLeaving(true); setTimeout(onClose, 220); };
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    onSend(text).then(() => { setText(''); setErr(null); }, (x: Error) => setErr(x.message)).finally(() => setBusy(false));
  };
  return (
    <div className={`page talk-page${leaving ? ' leaving' : ''}`} role="dialog" aria-modal="true" aria-label="Discussion">
      <header className="talk-head">
        <button type="button" className="back" onClick={back} aria-label="Retour">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <h1>Discussion</h1>
      </header>
      <div className="talk-body">
        {children}
        <div className="talk-cheers">
          {ICON_LIKE}
          <b>{p.cheers}</b>
          <Likers people={p.cheerers} />
        </div>
        {p.comments.length === 0 && <p className="note">Pas encore de commentaire. Lance la discussion !</p>}
        <ul className="talk-list">
          {p.comments.map((c) => (
            <li key={c.id}>
              <Avatar name={c.name} photo={c.photo} />
              <div><p className="talk-who">{c.name} · {ago(c.at)}</p><p className="talk-txt">{c.body}</p></div>
            </li>
          ))}
        </ul>
      </div>
      <form className="talk-write" onSubmit={send} noValidate>
        {err && <p className="err">{err}</p>}
        <input className="talk-input" maxLength={300} value={text} onChange={(e) => setText(e.target.value)}
          placeholder="Ajouter un commentaire" aria-label="Commentaire" />
        <button type="submit" className="talk-send" disabled={!text.trim() || busy}>Envoyer</button>
      </form>
    </div>
  );
}

/** Top of the discussion of a night: the week chart, the title, « name · ce matin · duration ». */
function NightHead({ post: p, today }: { post: FeedPost; today: Day }) {
  const { r, kind, when, title } = postText(p, today);
  return (
    <>
      {kind !== 'short' && <WeekMini post={p} today={today} />}
      <p className="post-title">{title}</p>
      <p className="talk-meta">{p.author.name} · {when}{kind !== 'short' && ` · ${fmtDur(r.dur)}`}</p>
    </>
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
