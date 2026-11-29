import { useLayoutEffect, useRef, useState } from 'react';
import { createLocalRepository } from './data/localRepository.ts';
import { useSleepApp } from './hooks/useSleepApp.ts';
import { RULES } from './domain/scoring.ts';
import { weekHasData } from './domain/state.ts';
import type { Day } from './domain/types.ts';
import { fmtDur, fmtLong, fmtMin, fmtShort, weekRange, weekdayIdx } from './domain/time.ts';
import { SHOW_SIMULATION } from './config';
import { CHART_WIDTH, SleepChart, barX } from './components/SleepChart.tsx';
import { NapSheet, NightSheet } from './components/NightSheet.tsx';
import { NapDoneSheet, NightDetailSheet } from './components/NightDetailSheet.tsx';
import { SettingsSheet } from './components/SettingsSheet.tsx';
import { WeeksSheet } from './components/WeeksSheet.tsx';
import { WeekRecap } from './components/WeekRecap.tsx';
import { ActionCard, BoostPill } from './components/ActionCard.tsx';

const repo = createLocalRepository();

type Panel = 'none' | 'entry' | 'nap' | 'napDone' | 'settings' | 'weeks' | 'feedback' | 'detail';

export function App() {
  const app = useSleepApp(repo);
  const [panel, setPanel] = useState<Panel>('none');
  const [popHidden, setPopHidden] = useState(false);
  const [detailDay, setDetailDay] = useState<Day | null>(null);
  const [viewWeek, setViewWeek] = useState<Day | null>(null);
  const [forceRecap, setForceRecap] = useState(false);
  const [flash, setFlash] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  const idx = weekdayIdx(app.today);
  useLayoutEffect(() => placePop(popRef.current, barX(idx) / CHART_WIDTH));

  if (!app.state || !app.derived) return <main className="app" />;
  const { state, derived, today } = app;
  const close = () => { setPanel('none'); setFlash(false); };
  const shown = viewWeek ?? derived.monday;
  const past = shown !== derived.monday;
  const st = app.statsOf(shown)!;
  const lastNap = state.naps[today]?.at(-1);

  const recapWeek = forceRecap ? derived.monday - 7 : derived.recapWeek;
  const showRecap = recapWeek !== null && panel === 'none' && weekHasData(state, recapWeek);

  const avgTxt = st.avg === null
    ? 'Moyenne : pas encore de nuit'
    : `Moyenne ${fmtDur(st.avg)} par nuit${st.napAvg >= 1 ? ` + ${fmtMin(st.napAvg)} de sieste` : ''}`;
  const boostText = past ? null : derived.boostText;

  const resetUi = () => { setPanel('none'); setPopHidden(false); setViewWeek(null); setForceRecap(false); setFlash(false); };

  return (
    <>
      {SHOW_SIMULATION && (
        <div className="sim">
          <span>Simulation · {fmtLong(today)}</span>
          <button className="sim-btn" onClick={() => { app.nextDay(); resetUi(); }}>Jour suivant →</button>
          {state.simDays > 0 && <button className="link" onClick={() => { app.resetDay(); resetUi(); }}>Aujourd'hui</button>}
          <button className="link" onClick={() => { app.loadDemo(); resetUi(); }}>Démo</button>
          <button className="link" onClick={() => { resetUi(); setForceRecap(true); }}>Revoir le récap</button>
        </div>
      )}
      <main className="app">
        <button className="hist" onClick={() => setPanel('weeks')} aria-label="Semaines précédentes"><HistoryIcon /></button>
        <p className={`week-label${past ? ' past' : ''}`}>
          {past ? `Semaine du ${weekRange(shown)}` : `Semaine du ${fmtShort(shown)} au ${fmtShort(shown + 6)}`}
        </p>
        <button className="gear" onClick={() => setPanel('settings')} aria-label="Réglages"><GearIcon /></button>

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
          <SleepChart monday={shown} today={today} nights={state.nights} naps={state.naps} bounds={state.bounds}
            onPick={(d) => { setDetailDay(d); setPanel('detail'); }} />
        </div>

        <section className="stat">
          <p className={`main${flash ? ' flash' : ''}`}>{st.pts} pdv {past ? 'cette semaine-là' : 'cette semaine'}</p>
          {boostText && <p className="boost-line"><BoostPill /><span>{boostText}</span></p>}
          <p className="sub">{avgTxt}</p>
        </section>

        {!past && (
          <ActionCard label="Ajouter une sieste" meta={`+${RULES.perHourNap} pdv/h`} disabled={derived.napsLeft <= 0}
            onClick={() => setPanel('nap')} />
        )}

        {derived.hasDemo && !past && (
          <p className="note demo-note">
            <span>Données d'exemple.</span>
            <button className="link" onClick={app.clearDemo}>Les effacer</button>
          </p>
        )}

        {past && <button className="btn primary float-cta" onClick={() => setViewWeek(null)}>Voir la semaine en cours</button>}

        {panel === 'entry' && (
          <NightSheet bounds={state.bounds} yesterday={state.nights[today - 1] ?? null} onClose={close}
            onSave={(bed, wake) => {
              const err = app.addTodayNight(bed, wake);
              if (!err) { setDetailDay(today); setPanel('feedback'); setFlash(true); }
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
        {panel === 'settings' && (
          <SettingsSheet bounds={state.bounds} hasDemo={derived.hasDemo} onClose={close}
            onSaveBounds={app.setBounds} onClearDemo={app.clearDemo} onWipe={() => { app.wipe(); resetUi(); }} />
        )}
        {panel === 'weeks' && (
          <WeeksSheet weeks={derived.weeks} current={derived.monday} shown={shown} onClose={close}
            onPick={(w) => { setViewWeek(w === derived.monday ? null : w); close(); }} />
        )}
        {(panel === 'feedback' || panel === 'detail') && detailDay !== null && state.nights[detailDay] && (
          <NightDetailSheet day={detailDay} night={state.nights[detailDay]} naps={state.naps[detailDay] ?? []}
            bounds={state.bounds} justSaved={panel === 'feedback'} onClose={close} />
        )}
        {showRecap && recapWeek !== null && (
          <WeekRecap key={recapWeek} monday={recapWeek} stats={app.statsOf(recapWeek)!}
            before={weekHasData(state, recapWeek - 7) ? app.statsOf(recapWeek - 7) : null}
            bounds={state.bounds}
            onEnd={() => { setForceRecap(false); app.markRecapSeen(); }} />
        )}
      </main>
    </>
  );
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

function HistoryIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 2.64-6.36L3 8.3" /><path d="M3 3.5v4.8h4.8" /><path d="M12 7.5V12l3 2" />
    </svg>
  );
}

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}
