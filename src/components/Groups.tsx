import { Fragment, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Day } from '../domain/types.ts';
import { fmtDur, weekRange } from '../domain/time.ts';
import { resultsCountdown } from '../domain/results.ts';
import { badgeLabel } from '../domain/badge.ts';
import { inviteLink, ladderZone, rankOf, sortLadder, type Group, type LadderMetric, type LadderRow, type Social } from '../data/social.ts';
import { useFriendWeek } from '../hooks/useFriendWeek.ts';
import { Activity } from './ProfilePage.tsx';
import { Sheet } from './Sheet.tsx';
import { Avatar } from './Avatar.tsx';
import { WeeksSheet } from './WeeksSheet.tsx';
import { GearIcon, HistoryIcon } from './icons.tsx';

/** Section « Amis » of the home screen: one card per group (name and your rank), then join or create. */
export function GroupsSection({ groups, error, onOpen, onNew }: {
  groups: Group[] | null;
  error: string | null;
  onOpen: (g: Group) => void;
  onNew: () => void;
}) {
  return (
    <section className="groups" aria-labelledby="gTitle">
      <h2 id="gTitle">Amis</h2>
      {error && <p className="err">{error}</p>}
      {/* Rendered once loaded: a scroll-snap row keeps its snapped card when cards are added before it. */}
      {(groups || error) && <div className="group-row">
        {groups?.map((g) => (
          <button key={g.id} type="button" className="group-card" onClick={() => onOpen(g)}
            aria-label={`${g.name}, ${g.myRank} sur ${g.members}`}>
            {g.top.length > 0 && (
              <span className="av-stack">{g.top.map((m) => <Avatar key={m.userId} name={m.name} photo={m.photo} />)}</span>
            )}
            <span className="gc-name">{g.name}</span>
            <span className="gc-rank"><b>{g.myRank}</b>/{g.members}</span>
          </button>
        ))}
        <button type="button" className="group-card join" onClick={onNew}><span>Rejoindre ou créer un groupe</span></button>
      </div>}
    </section>
  );
}

export function Page({ label, onBack, children, head, className = '' }: { label: string; onBack: () => void; children: ReactNode; head?: ReactNode; className?: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onBack();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onBack]);
  return (
    <div className={`page ${className}`} role="dialog" aria-modal="true" aria-label={label}>
      <header className="page-head">
        <button type="button" className="back" onClick={onBack} aria-label="Retour">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        {head}
      </header>
      {children}
    </div>
  );
}

/**
 * Full-screen page of a group (Ewen, 13/12): back arrow on the left; on the right the history (picks the week of
 * the ladder) and the settings of the group (invite, rename, remove a member and delete for the creator). Under the name, only
 * « Des pdv bonus pour le top 20 % chaque dimanche à 20h ! » and the time left (Ewen, 17/12). In the ladder, the zone bonus
 * (top 20 %) is set apart by a small wave. Two tabs: « Points de vie » first, then « Heures de sommeil » (naps included), each
 * with its own zone bonus (Ewen, 22/12). No banner above it (Ewen, 17/12 14:33).
 */
export function GroupPage({ social, group, monday, today, weeks, onBack, onChanged, onDeleted, onOpenFriend }: {
  social: Social;
  group: Group;
  monday: Day;
  today: Day;
  /** Mondays the history offers, current week first */
  weeks: Day[];
  onBack: () => void;
  /** the name changed */
  onChanged: () => void;
  onDeleted: (name: string) => void;
  /** a member was touched: their home opens (Ewen, 16/12) */
  onOpenFriend: (friend: LadderRow) => void;
}) {
  const [week, setWeek] = useState(monday);
  const [rows, setRows] = useState<LadderRow[] | null>(() => social.cachedLadder(group.id, monday, today));
  const [metric, setMetric] = useState<LadderMetric>('pts');
  const ladder = rows && sortLadder(rows, metric);
  const zone = ladder ? ladderZone(ladder, metric) : 0;
  const [error, setError] = useState<string | null>(null);
  const [shared, setShared] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(group.name);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [picking, setPicking] = useState(false);
  const [menu, setMenu] = useState(false);
  /** removing a member (creator only, Ewen 14/12): the list of members, then the one to confirm */
  const [kick, setKick] = useState<'list' | LadderRow | null>(null);
  /** bumped to load the ladder again once a member is removed */
  const [reload, setReload] = useState(0);
  const countdown = useCountdown();

  useEffect(() => {
    let alive = true;
    // The ladder already loaded (home screen, earlier visit) shows at once; the fresh one replaces it.
    setRows(social.cachedLadder(group.id, week, today));
    setError(null);
    social.ladder(group.id, week, today).then((r) => alive && setRows(r), (e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [social, group.id, week, today, reload]);

  const invite = async () => {
    const url = inviteLink(group.code);
    const text = `Rejoins le groupe « ${group.name} » sur Slip pour comparer nos nuits.`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Slip', text, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShared(`Lien copié. Envoie-le à tes amis. ${url}`);
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      setShared(url);
    }
  };

  const rename = async (e: FormEvent) => {
    e.preventDefault();
    const v = name.trim();
    if (!v || v.length > 30) return setError('Le nom du groupe doit faire de 1 à 30 caractères.');
    try {
      await social.renameGroup(group.id, v);
      setRenaming(false);
      setError(null);
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const remove = async () => {
    try {
      await social.deleteGroup(group.id);
      onDeleted(group.name);
    } catch (err) {
      setMenu(false);
      setError((err as Error).message);
    }
  };

  const removeMember = async (r: LadderRow) => {
    try {
      await social.removeMember(group.id, r.userId);
      setKick(null);
      setMenu(false);
      setError(null);
      setReload((n) => n + 1);
      onChanged();
    } catch (err) {
      setKick(null);
      setMenu(false);
      setError((err as Error).message);
    }
  };

  const closeMenu = () => {
    setMenu(false);
    setKick(null);
    setConfirmDelete(false);
    setShared(null);
  };

  return (
    <Page label={group.name} onBack={picking ? () => setPicking(false) : menu ? closeMenu : onBack} className="group-page" head={<>
      <button type="button" className="hist page-hist" onClick={() => setPicking(true)} aria-label="Choisir la semaine"><HistoryIcon /></button>
      <button type="button" className="gear page-gear" onClick={() => setMenu(true)} aria-label="Réglages du groupe"><GearIcon /></button>
    </>}>
      {renaming ? (
        <form className="inline" onSubmit={rename} noValidate>
          <input className="text-input" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} aria-label="Nom du groupe" autoFocus />
          <button className="btn primary" type="submit">OK</button>
        </form>
      ) : (
        <h1>{group.name}</h1>
      )}
      <div className="results-info">
        <p className="ri-main">Des pdv bonus pour le top 20 % chaque dimanche à 20h !</p>
        {week === monday && <p className="ri-left">{countdown}</p>}
      </div>
      {error && <p className="err">{error}</p>}
      {week !== monday && (
        <p className="week-pick">
          <b>Semaine du {weekRange(week)}</b>
          <button type="button" className="link" onClick={() => setWeek(monday)}>Revenir à cette semaine</button>
        </p>
      )}
      {!rows && !error && <p className="note">Chargement…</p>}
      {ladder && (
        <div className="seg" role="tablist" aria-label="Classer par">
          <button type="button" role="tab" aria-selected={metric === 'pts'} onClick={() => setMetric('pts')}>Points de vie</button>
          <button type="button" role="tab" aria-selected={metric === 'sleepMin'} onClick={() => setMetric('sleepMin')}>Heures de sommeil</button>
        </div>
      )}
      {ladder && (
        <ol className="ladder">
          {ladder.map((r, i) => (
            <Fragment key={r.userId}>
            {i === zone && <li className="zone-line" aria-hidden="true"><span>Zone bonus</span></li>}
            <li className={[r.isMe ? 'me' : '', rankOf(ladder, i, metric) === 1 ? 'first' : '', i < zone ? 'in-zone' : ''].join(' ')}
              aria-label={i < zone ? 'Dans la zone bonus' : undefined}>
              <span className="rank">{rankOf(ladder, i, metric)}</span>
              {r.isMe ? (
                <span className="who"><Avatar name={r.name} photo={r.photo} dot={r.nightToday} badge={r.badge} /><span className="who-name">{r.name}<span className="note"> (toi)</span></span></span>
              ) : (
                <button type="button" className="who who-link" onClick={() => onOpenFriend(r)} aria-label={`Voir les nuits de ${r.name}`}>
                  <Avatar name={r.name} photo={r.photo} dot={r.nightToday} badge={r.badge} /><span className="who-name">{r.name}</span>
                </button>
              )}
              <span className="pts">{metric === 'pts' ? `${r.pts} pdv` : fmtDur(r.sleepMin)}</span>
            </li>
            </Fragment>
          ))}
        </ol>
      )}
      {picking && (
        <WeeksSheet title="Classement de quelle semaine ?" weeks={weeks.includes(monday - 7) ? weeks : [monday, monday - 7]}
          current={monday} shown={week} above onClose={() => setPicking(false)}
          onPick={(w) => { setWeek(w); setPicking(false); }} />
      )}
      {menu && kick && (
        <Sheet label="Retirer un membre" onClose={closeMenu} className="photo-sheet" above>
          <h2>Retirer un membre</h2>
          {kick === 'list' ? (
            !rows ? <p className="note">Chargement…</p>
              : rows.filter((r) => !r.isMe).length === 0 ? <p className="note">Personne d'autre n'a encore rejoint le groupe.</p>
              : (
                <ul className="kick-list">
                  {rows.filter((r) => !r.isMe).map((r) => (
                    <li key={r.userId}>
                      <span className="who"><Avatar name={r.name} photo={r.photo} /><span className="who-name">{r.name}</span></span>
                      <button type="button" className="btn danger small" onClick={() => setKick(r)}>Retirer</button>
                    </li>
                  ))}
                </ul>
              )
          ) : (
            <div className="confirm-del" role="alertdialog" aria-labelledby="kickQ">
              <p id="kickQ"><strong>Retirer {kick.name} du groupe ?</strong> {kick.name} ne verra plus « {group.name} » ni son classement. Ses nuits et ses pdv ne changent pas.</p>
              <div className="btns">
                <button type="button" className="btn secondary" onClick={() => setKick('list')}>Annuler</button>
                <button type="button" className="btn danger" onClick={() => removeMember(kick)}>Retirer</button>
              </div>
            </div>
          )}
        </Sheet>
      )}
      {menu && !kick && (
        <Sheet label={`Réglages de ${group.name}`} onClose={closeMenu} className="photo-sheet" above>
          <h2>{group.name}</h2>
          <button type="button" className="btn primary" onClick={invite}>Inviter dans ce groupe</button>
          {shared && <p className="note share-out">{shared}</p>}
          {group.isCreator && (
            <button type="button" className="btn secondary" onClick={() => { closeMenu(); setName(group.name); setRenaming(true); }}>Renommer le groupe</button>
          )}
          {group.isCreator && (
            <button type="button" className="btn secondary" onClick={() => { setWeek(monday); setKick('list'); }}>Retirer un membre</button>
          )}
          {group.isCreator && (confirmDelete ? (
            <div className="confirm-del" role="alertdialog" aria-labelledby="delQ">
              <p id="delQ"><strong>Supprimer « {group.name} » ?</strong> Le groupe et son classement disparaissent pour tous les membres. Vos nuits et vos pdv ne changent pas.</p>
              <div className="btns">
                <button type="button" className="btn secondary" onClick={() => setConfirmDelete(false)}>Annuler</button>
                <button type="button" className="btn danger" onClick={remove}>Supprimer</button>
              </div>
            </div>
          ) : (
            <button type="button" className="btn danger" onClick={() => setConfirmDelete(true)}>Supprimer le groupe</button>
          ))}
        </Sheet>
      )}
    </Page>
  );
}

/** Time left until the results, refreshed every minute. */
function useCountdown(): string {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  return resultsCountdown(now);
}

/**
 * Profile of a group member (Ewen, 13/12): the same page as your own profile, tab « Activité » only
 * (this week against last week, in pdv or hours, perfect nights and average), without their settings.
 * Opened from their avatar on their home (FriendHome, Ewen 16/12); the back arrow returns to it.
 */
export function FriendPage({ social, friend, monday, today, onBack }: {
  social: Social;
  friend: LadderRow;
  monday: Day;
  today: Day;
  onBack: () => void;
}) {
  const { week, stats, error } = useFriendWeek(social, friend.userId, monday, today);
  const name = week?.name ?? friend.name;
  return (
    <Page label={`Profil de ${name}`} onBack={onBack} className="profile with-cta">
      <div className="prof-banner" aria-hidden="true" />
      <div className="prof-hero">
        <span className="prof-av"><Avatar name={name} photo={week?.photo ?? friend.photo} dot={friend.nightToday} badge={friend.badge} /></span>
        <h1>{name}</h1>
        {stats && <p className="prof-pill">{stats.pts} pdv cette semaine</p>}
        {friend.badge && <p className="badge-pill">{badgeLabel(friend.badge)}</p>}
      </div>
      <div className="prof-tabs" role="tablist">
        <button role="tab" aria-selected>Activité</button>
      </div>
      {error && <p className="err">{error}</p>}
      {!week && !error && <p className="note">Chargement…</p>}
      {week && stats && <Activity data={week} today={today} stats={stats} />}
    </Page>
  );
}

/** Reads the code from a pasted invite link (…?invite=CODE), or a bare code. */
export function inviteCodeOf(text: string): string | null {
  const t = text.trim();
  const m = /[?&]invite=([^&#\s]+)/.exec(t);
  if (m) return decodeURIComponent(m[1]);
  return /^[A-Za-z0-9]{4,20}$/.test(t) ? t : null;
}

/** Full-screen page: create a group, or join one with a link. */
export function GroupNewPage({ social, onBack, onDone }: {
  social: Social;
  onBack: () => void;
  /** a group was created or joined: open it */
  onDone: (groupId: string) => void;
}) {
  const [name, setName] = useState('');
  const [link, setLink] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    try {
      onDone(await fn());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const create = (e: FormEvent) => {
    e.preventDefault();
    const v = name.trim();
    if (!v || v.length > 30) return setError('Le nom du groupe doit faire de 1 à 30 caractères.');
    void run(() => social.createGroup(v));
  };
  const join = (e: FormEvent) => {
    e.preventDefault();
    const code = inviteCodeOf(link);
    if (!code) return setError('Colle le lien complet reçu de ton ami (il contient « invite= »).');
    void run(async () => (await social.joinGroup(code)).id);
  };

  return (
    <Page label="Rejoindre ou créer un groupe" onBack={onBack}>
      <h1>Rejoindre ou créer un groupe</h1>
      <form className="stack" onSubmit={create} noValidate>
        <h2>Créer un groupe</h2>
        <div className="field">
          <label htmlFor="gNew">Nom du groupe</label>
          <input id="gNew" className="text-input" maxLength={30} placeholder="Ex. Les lève-tôt" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <button className="btn primary" type="submit" disabled={busy}>Créer le groupe</button>
      </form>
      <form className="stack" onSubmit={join} noValidate>
        <h2>Rejoindre un groupe</h2>
        <p className="note">Ouvre le lien qu'un ami t'a envoyé, ou colle-le ici.</p>
        <div className="field">
          <label htmlFor="gLink">Lien d'invitation</label>
          <input id="gLink" className="text-input" placeholder="https://…?invite=…" value={link} onChange={(e) => setLink(e.target.value)} />
        </div>
        <button className="btn secondary" type="submit" disabled={busy}>Rejoindre</button>
      </form>
      {error && <p className="err">{error}</p>}
    </Page>
  );
}
