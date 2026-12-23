import { useEffect, useMemo, useState } from 'react';
import type { Day } from '../domain/types.ts';
import { weekStats } from '../domain/scoring.ts';
import { avgText, fmtShort } from '../domain/time.ts';
import type { FriendWeek, LadderRow, Social } from '../data/social.ts';
import { SleepChart } from './SleepChart.tsx';
import { NightDoneScreen } from './NightDoneScreen.tsx';
import { WeeksSheet } from './WeeksSheet.tsx';
import { Avatar } from './Avatar.tsx';
import { HistoryIcon } from './icons.tsx';
import { FriendPage } from './Groups.tsx';

type Panel = 'none' | 'weeks' | 'detail' | 'profile';

/**
 * Home screen of a friend (Ewen, 16/12): touching a member of a group's ladder opens their home, with their nights
 * of the week on the same chart as yours, their pdv and their average. The history icon shows their past weeks;
 * their avatar on the top right opens their profile (this week against last week, perfect nights). At the bottom,
 * the same floating button as the history of your own home (« Voir la semaine en cours ») leaves this mode.
 */
export function FriendHome({ social, friend, monday, today, weeks, onExit, exitLabel = 'Revenir au classement' }: {
  social: Social;
  friend: LadderRow;
  /** your current week, the one shown first */
  monday: Day;
  today: Day;
  /** Mondays the history offers, current week first */
  weeks: Day[];
  /** back to where the friend was opened: the group's ladder, or the night feed */
  onExit: () => void;
  /** text of the bottom button (Ewen 23/12: « Revenir au classement » rather than « Revenir à mon accueil ») */
  exitLabel?: string;
}) {
  const [shown, setShown] = useState(monday);
  const [panel, setPanel] = useState<Panel>('none');
  const [detailDay, setDetailDay] = useState<Day | null>(null);
  const [week, setWeek] = useState<FriendWeek | null>(null);
  const [error, setError] = useState<string | null>(null);
  const past = shown !== monday;

  // Back office (Ewen, 20/12): which profile each player looks at.
  useEffect(() => social.logView(friend.userId, 'home'), [social, friend.userId]);
  useEffect(() => {
    if (panel === 'profile') social.logView(friend.userId, 'profile');
  }, [social, friend.userId, panel]);

  useEffect(() => {
    let alive = true;
    setWeek(null);
    setError(null);
    social.friendWeek(friend.userId, shown).then((w) => alive && setWeek(w), (e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [social, friend.userId, shown]);

  const st = useMemo(() => (week ? weekStats(shown, today, week.nights, week.naps, week.bonuses) : null), [week, shown, today]);
  const name = week?.name ?? friend.name;
  const close = () => setPanel('none');
  const detail = panel === 'detail' && detailDay !== null && week?.nights[detailDay];

  return (
    <main className="app friend-home">
      <button className="hist" onClick={() => setPanel('weeks')} aria-label={`Semaines précédentes de ${name}`}><HistoryIcon /></button>
      <p className="week-label past">Les nuits de {name}</p>
      <button className="gear me-btn" onClick={() => setPanel('profile')} aria-label={`Voir le profil de ${name}`}>
        <Avatar name={name} photo={week?.photo ?? friend.photo} dot={friend.nightToday} badge={friend.badge} />
      </button>

      <div className="chart-zone">
        <div className="pop-slot">
          {!past && week && !week.nights[today] && <p className="done-line friend-wait">{name} n'a pas encore saisi sa nuit.</p>}
        </div>
        {week ? (
          <SleepChart monday={shown} today={today} nights={week.nights} naps={week.naps} bounds={week.bounds}
            onPick={(d) => { setDetailDay(d); setPanel('detail'); }} />
        ) : (
          <p className="note friend-loading">{error ? '' : 'Chargement…'}</p>
        )}
      </div>

      {error && <p className="err">{error}</p>}
      {st && (
        <section className="stat">
          <p className="main">{st.pts} pdv {past ? 'cette semaine-là' : 'cette semaine'}</p>
          <p className="sub">{avgText(st)}</p>
          <p className="sub friend-week">Semaine du {fmtShort(shown)} au {fmtShort(shown + 6)}</p>
          {past && <button type="button" className="link friend-now" onClick={() => setShown(monday)}>Revenir à cette semaine</button>}
        </section>
      )}

      {panel === 'profile' && <FriendPage social={social} friend={friend} monday={monday} today={today} onBack={close} />}
      {panel !== 'weeks' && panel !== 'detail' && (
        <button className="btn primary float-cta friend-exit" onClick={onExit}>{exitLabel}</button>
      )}
      {panel === 'weeks' && (
        <WeeksSheet title={`Les semaines de ${name}`} empty="Pas encore de semaine passée. La première apparaîtra ici lundi prochain." weeks={weeks} current={monday} shown={shown} onClose={close}
          onPick={(w) => { setShown(w); close(); }} />
      )}
      {detail && detailDay !== null && week && (
        <NightDoneScreen night={detail} bounds={week.bounds} day={detailDay} naps={week.naps[detailDay] ?? []}
          showTip={false} friendName={name} onClose={close} />
      )}
    </main>
  );
}

