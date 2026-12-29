import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Repository } from './data/repository.ts';
import type { Account } from './hooks/useAccount.ts';
import type { Group, LadderRow } from './data/social.ts';
import { useSleepApp } from './hooks/useSleepApp.ts';
import { useBedtimeReminder } from './hooks/useBedtimeReminder.ts';
import { morningText, reminderText } from './domain/reminder.ts';
import { RULES } from './domain/scoring.ts';
import { recapCardWeek, recapTarget, weekHasData } from './domain/state.ts';
import { compareWeeks, passesLastWeek } from './domain/activity.ts';
import { badgeOf } from './domain/badge.ts';
import type { Bounds, Day } from './domain/types.ts';
import { avgText, fmtLong, fmtShort, weekRange, weekdayIdx, weekdayName } from './domain/time.ts';
import { CHART_WIDTH, SleepChart, barX } from './components/SleepChart.tsx';
import { NapSheet, NightSheet } from './components/NightSheet.tsx';
import { NapDoneSheet } from './components/NapDoneSheet.tsx';
import { NightDoneScreen } from './components/NightDoneScreen.tsx';
import { AheadScreen } from './components/AheadScreen.tsx';
import { ProfilePage } from './components/ProfilePage.tsx';
import { Avatar } from './components/Avatar.tsx';
import { HistoryIcon } from './components/icons.tsx';
import { WindowStep } from './components/WindowStep.tsx';
import { WeeksSheet } from './components/WeeksSheet.tsx';
import { WeekRecap } from './components/WeekRecap.tsx';
import { ActionCard, BoostPill } from './components/ActionCard.tsx';
import { GroupNewPage, GroupPage, GroupsSection } from './components/Groups.tsx';
import { FriendHome } from './components/FriendHome.tsx';
import { BoundsSheet } from './components/Settings.tsx';
import { WindowSheet } from './components/WindowSheet.tsx';
import { GaugeCard, GaugeCellScreen, GaugeFullScreen } from './components/Gauge.tsx';
import { cellsBefore, gaugeNow } from './domain/scoring.ts';
import { GAUGE_CELLS, gaugePct } from './domain/gauge.ts';
import { FillSheet, FreezeSheet } from './components/FreezeSheet.tsx';
import type { FreezeOffer } from './domain/state.ts';
import { PdvPill, ShopPage } from './components/Shop.tsx';
import { FeedTab, TabBar } from './components/Feed.tsx';

type Panel = 'none' | 'entry' | 'edit' | 'fill' | 'fillEntry' | 'nap' | 'napDone' | 'profile' | 'weeks' | 'feedback' | 'goal' | 'cell' | 'ahead' | 'detail' | 'group' | 'newGroup' | 'shop';

interface Props {
  repo: Repository;
  /** online only: sign-in, friends and ladder */
  account?: Account;
  /** first sign-in, right after the name: ask for the sleep window first */
  onboarding?: { onDone: () => void };
}

export function App({ repo, account, onboarding }: Props) {
  const app = useSleepApp(repo);
  const reminder = useBedtimeReminder(account?.sb ?? null);
  const [reminderMsg, setReminderMsg] = useState<string | null>(null);
  /** the « Gel de série » proposed while saving a night that would empty cells of the gauge */
  const [freeze, setFreeze] = useState<{ offer: FreezeOffer; bed: string; wake: string; error: string | null } | null>(null);
  /** the « Bonus chargé à fond » animation was seen: the pdv of the night come next (Ewen, 28/12 23:36) */
  const [goalSeen, setGoalSeen] = useState(false);
  /** the night of the day was corrected: no second « Tu fais mieux que la semaine dernière » */
  const [edited, setEdited] = useState(false);
  const nightSaved = () => { setFreeze(null); setDayFreeze({ later: false, error: null }); setGoalSeen(false); setEdited(false); setDetailDay(today); setPanel('feedback'); setFlash(true); };
  // The morning notification (« Bien dormi ? ») opens the night entry: ?nuit=1 when Slip was closed,
  // a message from the service worker when it was open.
  const [wantEntry, setWantEntry] = useState(takeEntryFromUrl);
  // « X a commenté ta nuit » opens the discussion of that night, the same two ways (?fil=<day>, and &de=<id> for a friend's night).
  const [wantTalk, setWantTalk] = useState(takeTalkFromUrl);
  const openTalk = (day: Day, owner: string | null) => { setWantTalk({ day, owner }); setTab('feed'); setPanel('none'); setFriend(null); setViewWeek(null); };
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMsg = (e: MessageEvent) => {
      const m = e.data as { slip?: string; day?: number; owner?: string | null } | null;
      if (m?.slip === 'saisie') setWantEntry(true);
      if (m?.slip === 'fil' && typeof m.day === 'number') openTalk(m.day, m.owner ?? null);
    };
    navigator.serviceWorker.addEventListener('message', onMsg);
    return () => navigator.serviceWorker.removeEventListener('message', onMsg);
  }, []);
  const todayLogged = app.derived ? !!app.derived.todayNight : null;
  useEffect(() => {
    if (!wantEntry || todayLogged === null) return;
    setWantEntry(false);
    if (!todayLogged) setPanel('entry');
  }, [wantEntry, todayLogged]);
  const [panel, setPanel] = useState<Panel>('none');
  const [popHidden, setPopHidden] = useState(false);
  const [detailDay, setDetailDay] = useState<Day | null>(null);
  const [viewWeek, setViewWeek] = useState<Day | null>(null);
  const [forceRecap, setForceRecap] = useState(false);
  const [flash, setFlash] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  const idx = weekdayIdx(app.today);
  useLayoutEffect(() => placePop(popRef.current, barX(idx) / CHART_WIDTH));

  // Your groups and your rank in each this week, refreshed when your pdv change or a group page closes.
  const social = account?.social ?? null;
  const monday = app.derived?.monday ?? null;
  const today = app.today;
  const myPts = monday !== null ? app.statsOf(monday)?.pts : undefined;
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [groupsError, setGroupsError] = useState<string | null>(null);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [groupsReload, setGroupsReload] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  /** the friend whose home is shown (Ewen, 16/12), in place of yours */
  const [friend, setFriend] = useState<LadderRow | null>(null);
  /** where the friend's home was opened from, for its bottom button (Ewen 23/12: back to the ladder) */
  const [friendFrom, setFriendFrom] = useState<'group' | 'feed'>('group');
  /** yesterday not saved: the gel proposed on opening. `later`: closed with the cross; `night`: asked again while saving this night */
  const [dayFreeze, setDayFreeze] = useState<{ later: boolean; night?: { bed: string; wake: string }; error: string | null }>({ later: false, error: null });
  /** sheet to change the window, opened from the message, with the bounds it shows first (15 min later) */
  const [newBounds, setNewBounds] = useState<Bounds | null>(null);
  /** simulation: the first question, seen again */
  const [askHours, setAskHours] = useState(false);
  /** bottom tabs, online only: « Accueil » or « Fil » (the night feed) */
  const [tab, setTab] = useState<'home' | 'feed'>(wantTalk ? 'feed' : 'home');
  const onGroupPage = panel === 'group' || panel === 'newGroup' || panel === 'profile';
  useEffect(() => {
    if (!social || monday === null || onGroupPage) return;
    let alive = true;
    const t = setTimeout(() => social.groups(monday).then(
      (g) => {
        if (!alive) return;
        setGroups(g);
        setGroupsError(null);
        // Group pages then open at once (Ewen, 17/12: « ça met du temps à charger »).
        social.prefetchLadders(g.map((x) => x.id), monday, today);
      },
      (e: Error) => alive && setGroupsError(e.message),
    ), 300);
    return () => { alive = false; clearTimeout(t); };
  }, [social, monday, today, myPts, onGroupPage, groupsReload, account?.groupsVersion]);

  if (app.loadError) {
    return (
      <main className="app auth">
        <p className="err">{app.loadError}</p>
        <button className="btn primary" onClick={app.retryLoad}>Réessayer</button>
      </main>
    );
  }
  if (!app.state || !app.derived) return <main className="app" />;
  const { state, derived } = app;
  const myBadge = badgeOf(state.nights); // cheap: one pass over the nights
  if (onboarding || askHours) return <WindowStep onSave={app.setBounds} onDone={() => { setAskHours(false); onboarding?.onDone(); }} />;
  const close = () => { setPanel('none'); setFlash(false); };
  const shown = viewWeek ?? derived.monday;
  const past = shown !== derived.monday;
  const st = app.statsOf(shown)!;
  const lastNap = state.naps[today]?.at(-1);

  const recapWeek = forceRecap ? recapTarget(today, app.evening) : derived.recapWeek;
  const dayOffer = !past && (dayFreeze.night || (!dayFreeze.later && (panel === 'none' || panel === 'entry'))) ? app.dayFreezeOffer : null;
  const showRecap = !dayOffer && recapWeek !== null && panel === 'none' && weekHasData(state, recapWeek);
  // Card that reopens the recap, Sunday 20:00 → Monday 1 h before the wake-up bound (Ewen, 27/12).
  const now = new Date();
  const cardWeek = recapCardWeek(state, today, app.evening, app.simulate ? 0 : now.getHours() * 60 + now.getMinutes());

  const avgTxt = avgText(st);
  const showBoost = !past && derived.boost;
  const group = groups?.find((g) => g.id === groupId) ?? null;

  /** Saves the night being entered or corrected, with a gel or not; returns the error message, or null. */
  const saveNight = (bed: string, wake: string, useFreeze?: boolean): string | null => {
    const edit = panel === 'edit';
    const error = edit ? app.editTodayNight(bed, wake, useFreeze) : useFreeze ? app.addTodayNightFrozen(bed, wake) : app.addTodayNight(bed, wake);
    if (error) { if (freeze) setFreeze({ ...freeze, error }); return error; }
    // a cell already celebrated is not celebrated again
    const celebrated = edit && newCell;
    nightSaved();
    if (edit) { setEdited(true); setGoalSeen(celebrated); }
    return null;
  };
  /** « de dimanche à lundi »: « hier » could be read as last night */
  const fillNight = `de ${weekdayName(today - 2)} à ${weekdayName(today - 1)}`;
  const editToday = detailDay === today ? () => setPanel('edit') : undefined;
  const afterPts = () => (!edited && detailDay === today && passesLastWeek(state, today) ? setPanel('ahead') : close());
  /** the night of the day has just filled a cell: a screen before its pdv */
  const nightRes = detailDay === today ? state.nights[today]?.res : undefined;
  const cellsWere = cellsBefore(today, state.nights, state.frozenDays).cells;
  const newCell = nightRes?.cells !== undefined && nightRes.cells > cellsWere;
  const resetUi = () => { setPanel('none'); setPopHidden(false); setViewWeek(null); setForceRecap(false); setFlash(false); setFriend(null); setNewBounds(null); setDayFreeze({ later: false, error: null }); };
  const simBar = app.simulate && (
    <div className="sim">
      <span>Simulation · {fmtLong(today)}</span>
      <button className="sim-btn" onClick={() => { app.nextDay(); resetUi(); }}>Jour suivant →</button>
      <button className="link" onClick={() => { app.toggleEvening(); resetUi(); }}>{app.evening ? 'Revenir au matin' : 'Passer à 20 h'}</button>
      {state.simDays > 0 && <button className="link" onClick={() => { app.resetDay(); resetUi(); }}>Aujourd'hui</button>}
      <button className="link" onClick={() => { app.loadDemo(); resetUi(); }}>Démo</button>
      <button className="link" onClick={() => { app.wipe(); resetUi(); }}>Zéro</button>
      <button className="link" onClick={() => { resetUi(); setForceRecap(true); }}>Revoir le récap</button>
      <button className="link" onClick={() => { app.loadAheadDemo(); resetUi(); setTab('home'); setPanel('entry'); }}>Mieux que la semaine dernière</button>
      <button className="link" onClick={() => { app.loadGaugeDemo(); resetUi(); setTab('home'); }}>Jauge à 4 cases</button>
      <button className="link" onClick={() => { app.loadExtendDemo(); resetUi(); setTab('home'); }}>Ajouter 15 min</button>
      <button className="link" onClick={() => { app.loadMissedDemo(); resetUi(); setTab('home'); }}>Nuit d’hier oubliée</button>
      <button className="link" onClick={() => { app.loadLateDemo(); resetUi(); setTab('home'); }}>Fenêtre à ajuster</button>
      <button className="link" onClick={() => { resetUi(); setTab('home'); setAskHours(true); }}>Question du début</button>
      <button className="link" onClick={() => { resetUi(); setDetailDay(null); setTab('home'); setPanel('cell'); }}>Animation nouvelle case</button>
      <button className="link" onClick={() => { resetUi(); setDetailDay(null); setTab('home'); setPanel('goal'); }}>Animation jauge pleine</button>
    </div>
  );

  if (friend && social) {
    return (
      <>
        {simBar}
        <FriendHome key={friend.userId} social={social} friend={friend} monday={derived.monday} today={today} weeks={derived.weeks}
          exitLabel={friendFrom === 'feed' ? 'Revenir au fil' : 'Revenir au classement'}
          onExit={() => { setFriend(null); setViewWeek(null); setPanel(friendFrom === 'group' && groupId ? 'group' : 'none'); }} />
      </>
    );
  }

  const profilePage = panel === 'profile' && (
    <ProfilePage state={state} today={today} stats={app.statsOf(derived.monday)!} hasDemo={derived.hasDemo} onBack={close}
      onSaveBounds={app.setBounds} onClearDemo={app.clearDemo} reminder={account ? reminder : undefined}
      account={account?.profile?.name ? {
        email: account.email, name: account.profile.name, photo: account.profile.photo,
        onRename: account.rename, onSignOut: account.signOut, onPickPhoto: account.setPhoto, onRemovePhoto: account.removePhoto,
      } : undefined} />
  );
  const windowOffer = !past && panel === 'none' && !showRecap && derived.todayNight ? app.windowOffer : null;
  // hidden while a sheet or a page is open (weeks, night, nap, group, shop, profile…), or they would sit under it (Ewen 22/12)
  const tabBar = social && panel === 'none' && <TabBar tab={tab} onTab={(t) => { setTab(t); setPanel('none'); setViewWeek(null); window.scrollTo(0, 0); }} />;

  if (social && tab === 'feed') {
    return (
      <>
        {simBar}
        <main className="app with-tabs">
          <FeedTab social={social} today={today} openNight={wantTalk} onOpened={() => setWantTalk(null)} me={{ name: account?.profile?.name ?? '', photo: account?.profile?.photo ?? null }}
            onOpenProfile={() => setPanel('profile')} onOpenFriend={(r) => { setFriend(r); setFriendFrom('feed'); setPanel('none'); }} />
          {profilePage}
          {tabBar}
        </main>
      </>
    );
  }

  return (
    <>
      {simBar}
      <main className={`app${social ? ' with-tabs' : ''}`}>
        <button className="hist" onClick={() => setPanel('weeks')} aria-label="Semaines précédentes"><HistoryIcon /></button>
        <PdvPill state={state} onOpen={() => setPanel('shop')} />
        <p className={`week-label${past ? ' past' : ''}`}>
          {past ? `Semaine du ${weekRange(shown)}` : `Semaine du ${fmtShort(shown)} au ${fmtShort(shown + 6)}`}
        </p>
        <button className="gear me-btn" onClick={() => setPanel('profile')} aria-label="Mon profil">
          <Avatar name={account?.profile?.name ?? ''} photo={account?.profile?.photo} badge={myBadge} />
        </button>

        <div className="chart-zone">
          <div className="pop-slot">
            {!past && !derived.todayNight && (popHidden ? (
              <p className="done-line"><button className="link" onClick={() => setPanel('entry')}>Ajouter mon temps de sommeil</button></p>
            ) : (
              <div className="pop" ref={popRef}>
                <button className="pop-main" onClick={() => setPanel('entry')}>Ajouter mon temps de sommeil</button>
                <button className="pop-x" onClick={() => setPopHidden(true)} aria-label="Masquer">×</button>
              </div>
            ))}
          </div>
          <SleepChart monday={shown} today={today} nights={state.nights} frozenDays={state.frozenDays} naps={state.naps} bounds={state.bounds}
            onPick={(d) => { setDetailDay(d); setPanel('detail'); }}
            onFill={app.fillOffer ? () => setPanel('price' in app.fillOffer! && app.fillOffer!.frozen ? 'fillEntry' : 'fill') : undefined}
            onAdd={!past && !derived.todayNight ? () => setPanel('entry') : undefined} />
        </div>

        <section className="stat">
          <p className={`main${flash ? ' flash' : ''}`}>{st.pts} pdv {past ? 'cette semaine-là' : 'cette semaine'}</p>
          {showBoost && <p className="boost-line"><BoostPill /></p>}
          <p className="sub">{avgTxt}</p>
        </section>
        {/* gel refused for yesterday: its cells are gone at once */}
        {!past && <GaugeCard bounds={state.bounds} {...(state.freezeNo === today - 1 && !derived.todayNight
          ? { cells: cellsBefore(today, state.nights, state.frozenDays).cells, atRisk: false } : gaugeNow(today, state.nights, state.frozenDays))} />}

        {app.syncError && (
          <p className="banner err" role="alert">
            <span>{app.syncError}</span>
            <button className="link" onClick={app.dismissSyncError}>OK</button>
          </p>
        )}
        {account?.notice && (
          <p className="banner" role="status">
            <span>{account.notice}</span>
            <button className="link" onClick={account.dismissNotice}>OK</button>
          </p>
        )}
        {reminder.showOffer && !past && (
          <div className="banner offer" role="region" aria-label="Notifications">
            <span>Active les notifications : à {reminderText(state.bounds)} pour aller au lit, un « Bien dormi ? » à {morningText(state.bounds)}, et quand quelqu’un commente ta nuit ou te répond.</span>
            <span className="offer-btns">
              <button className="link" onClick={reminder.dismissOffer}>Plus tard</button>
              <button className="btn primary small" disabled={reminder.busy}
                onClick={async () => setReminderMsg((await reminder.enableAll()) ?? 'Notifications activées. Tu peux les régler dans ton profil.')}>
                Activer
              </button>
            </span>
          </div>
        )}
        {reminderMsg && (
          <p className="banner" role="status">
            <span>{reminderMsg}</span>
            <button className="link" onClick={() => setReminderMsg(null)}>OK</button>
          </p>
        )}
        {notice && (
          <p className="banner" role="status">
            <span>{notice}</span>
            <button className="link" onClick={() => setNotice(null)}>OK</button>
          </p>
        )}

        {!past && cardWeek !== null && (
          <section className="recap-card" aria-label="Récap de la semaine">
            <p>Tes résultats de la semaine sont là !</p>
            <button type="button" className="btn primary" onClick={() => setForceRecap(true)}>Voir mon récap</button>
          </section>
        )}

        {!past && (
          <ActionCard label="Ajouter une sieste" meta={`+${RULES.perHourNap} pdv/h`} disabled={derived.napsLeft <= 0}
            onClick={() => setPanel('nap')} />
        )}

        {social && !past && (
          <GroupsSection groups={groups} error={groupsError}
            onOpen={(g) => { setGroupId(g.id); setPanel('group'); }} onNew={() => setPanel('newGroup')} />
        )}

        {derived.hasDemo && !past && (
          <p className="note demo-note">
            <span>Données d'exemple.</span>
            <button className="link" onClick={app.clearDemo}>Les effacer</button>
          </p>
        )}

        {past && <button className="btn primary float-cta" onClick={() => setViewWeek(null)}>Voir la semaine en cours</button>}

        {(panel === 'entry' || panel === 'edit') && freeze && (
          <FreezeSheet offer={freeze.offer} error={freeze.error} onClose={() => setFreeze(null)}
            onUse={() => saveNight(freeze.bed, freeze.wake, true)}
            onSkip={() => saveNight(freeze.bed, freeze.wake, false)} />
        )}
        {(panel === 'entry' || panel === 'edit') && (
          <NightSheet bounds={state.bounds} yesterday={state.nights[today - 1] ?? null} saved={panel === 'edit' ? derived.todayNight : null} onClose={close}
            onSave={(bed, wake) => {
              if (app.dayFreezeOffer) { setDayFreeze({ later: true, night: { bed, wake }, error: null }); return null; }
              const offer = app.freezeOffer(bed, wake, panel === 'edit');
              if (offer) { setFreeze({ offer, bed, wake, error: null }); return null; }
              return saveNight(bed, wake);
            }} />
        )}
        {panel === 'fill' && app.fillOffer && <FillSheet offer={app.fillOffer} night={fillNight} onUse={() => setPanel('fillEntry')} onClose={close} />}
        {panel === 'fillEntry' && (
          <NightSheet bounds={state.bounds} yesterday={state.nights[today - 2] ?? null} title={`Ma nuit ${fillNight}`} onClose={close}
            onSave={(bed, wake) => {
              const err = app.fillYesterday(bed, wake);
              if (!err) { setDetailDay(today - 1); setPanel('detail'); setFlash(true); }
              return err;
            }} />
        )}
        {panel === 'nap' && (
          <NapSheet onClose={close}
            onSave={(a, b) => {
              const err = app.addTodayNap(a, b);
              if (!err) { setPanel('napDone'); setFlash(true); }
              return err;
            }} />
        )}
        {panel === 'napDone' && lastNap && <NapDoneSheet nap={lastNap} onClose={close} />}
        {profilePage}
        {panel === 'group' && social && group && (
          <GroupPage key={group.id} social={social} group={group} monday={derived.monday} today={today} weeks={derived.weeks} onBack={close}
            onChanged={() => setGroupsReload((n) => n + 1)}
            onOpenFriend={(r) => { setFriend(r); setFriendFrom('group'); setPanel('none'); }}
            onDeleted={(name) => { setGroups((gs) => gs?.filter((g) => g.id !== group.id) ?? null); setNotice(`Groupe « ${name} » supprimé.`); close(); }} />
        )}
        {panel === 'newGroup' && social && (
          <GroupNewPage social={social} onBack={close}
            onDone={(id) => {
              setGroupId(id);
              // Load the new group, then open its page.
              social.groups(derived.monday).then((g) => { setGroups(g); setPanel('group'); }, (e: Error) => setGroupsError(e.message));
            }} />
        )}
        {panel === 'shop' && <ShopPage state={state} today={today} onBuy={app.buy} onBack={close} />}
        {panel === 'weeks' && (
          <WeeksSheet weeks={derived.weeks} current={derived.monday} shown={shown} onClose={close}
            onPick={(w) => { setViewWeek(w === derived.monday ? null : w); close(); }} />
        )}
        {panel === 'feedback' && newCell && !goalSeen && (nightRes!.cells! >= GAUGE_CELLS ? <GaugeFullScreen onClose={() => setGoalSeen(true)} />
          : <GaugeCellScreen cells={nightRes!.cells!} fromPct={nightRes!.gaugePct ? gaugePct(cellsWere) : 0} pct={nightRes!.gaugePct ?? 0} onClose={() => setGoalSeen(true)} />)}
        {panel === 'feedback' && !(newCell && !goalSeen) && detailDay !== null && state.nights[detailDay] && (
          <NightDoneScreen night={state.nights[detailDay]} onEdit={editToday}
            onClose={afterPts} />
        )}
        {panel === 'goal' && <GaugeFullScreen onClose={close} />}
        {panel === 'cell' && <GaugeCellScreen cells={3} fromPct={15} pct={20} onClose={close} />}
        {panel === 'ahead' && <AheadScreen compare={compareWeeks(state, today, 'sleep')} onClose={close} />}
        {panel === 'detail' && detailDay !== null && state.nights[detailDay] && (
          <NightDoneScreen night={state.nights[detailDay]} day={detailDay} onEdit={editToday}
            naps={state.naps[detailDay] ?? []} onClose={close} />
        )}
        {showRecap && recapWeek !== null && (
          <WeekRecap key={recapWeek} monday={recapWeek} stats={app.statsOf(recapWeek)!}
            before={weekHasData(state, recapWeek - 7) ? app.statsOf(recapWeek - 7) : null}
            bounds={state.bounds} social={social} groups={groups}
            onEnd={() => { setForceRecap(false); app.markRecapSeen(recapWeek); }} />
        )}
        {/* once the night of the day is saved and its screens are closed (Ewen, 29/12: a sheet from the bottom) */}
        {windowOffer && (
          <WindowSheet offer={windowOffer} bounds={state.bounds} 
            onYes={() => { if (windowOffer.kind === 'extend') return app.acceptWindow(); setNewBounds(windowOffer.bounds); app.declineWindow(1); }} onNo={() => app.declineWindow()} onClose={() => app.declineWindow(1)} />
        )}
        {/* the first thing seen the day after a day without a night (Ewen, 29/12) */}
        {dayOffer && (
          <FreezeSheet offer={dayOffer} error={dayFreeze.error} onClose={() => setDayFreeze({ later: true, error: null })}
            onUse={() => {
              const error = app.freezeYesterday(dayFreeze.night);
              if (error) setDayFreeze({ ...dayFreeze, error }); else if (dayFreeze.night) nightSaved();
            }}
            onSkip={() => {
              if (!dayFreeze.night) return app.refuseDayFreeze();
              const error = app.addTodayNight(dayFreeze.night.bed, dayFreeze.night.wake);
              if (error) setDayFreeze({ ...dayFreeze, error }); else nightSaved();
            }} />
        )}
        {newBounds && <BoundsSheet bounds={newBounds} onSave={app.setBounds} onClose={() => setNewBounds(null)} />}
        {!past && !(showRecap && recapWeek !== null) && !windowOffer && !newBounds && !dayOffer && tabBar}
      </main>
    </>
  );
}

/** True once if the address has ?nuit=1 (morning notification), which is then removed from it. */
function takeEntryFromUrl(): boolean {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('nuit')) return false;
  url.searchParams.delete('nuit');
  window.history.replaceState(null, '', url.toString());
  return true;
}

/** ?fil=<day>[&de=<id>] in the address (« X a commenté ta nuit » notification): read once, then removed. */
function takeTalkFromUrl(): { day: Day; owner: string | null } | null {
  const url = new URL(window.location.href);
  const v = url.searchParams.get('fil');
  if (v === null) return null;
  const owner = url.searchParams.get('de');
  url.searchParams.delete('fil');
  url.searchParams.delete('de');
  window.history.replaceState(null, '', url.toString());
  return /^\d+$/.test(v) ? { day: Number(v), owner } : null;
}

/** Keeps the popover inside the screen, its arrow above today's bar. */
function placePop(pop: HTMLDivElement | null, ratio: number) {
  if (!pop?.parentElement) return;
  const slotW = pop.parentElement.clientWidth;
  const w = pop.offsetWidth;
  const target = slotW * ratio;
  const left = Math.max(0, Math.min(slotW - w, target - w / 2));
  pop.style.left = `${left}px`;
  pop.style.setProperty('--arrow', `${Math.max(10, Math.min(w - 10, target - left))}px`);
}
