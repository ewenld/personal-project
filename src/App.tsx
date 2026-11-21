import { useMemo, useState } from 'react';
import { createLocalRepository } from './data/localRepository.ts';
import { useSleepApp } from './hooks/useSleepApp.ts';
import { evaluateNight } from './domain/scoring.ts';
import { dayKey, fmtTotal } from './domain/time.ts';
import { SleepChart } from './components/SleepChart.tsx';
import { NightSheet } from './components/NightSheet.tsx';
import { SettingsSheet } from './components/SettingsSheet.tsx';
import { FeedbackSheet } from './components/FeedbackSheet.tsx';

const repo = createLocalRepository();
const fmtSimDay = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const SHOW_SIMULATION = import.meta.env.VITE_SHOW_SIMULATION !== 'false';

type Panel = 'none' | 'night' | 'settings' | 'feedback';

export function App() {
  const app = useSleepApp(repo);
  const [panel, setPanel] = useState<Panel>('none');
  const [popoverHidden, setPopoverHidden] = useState(false);
  const [feedbackKey, setFeedbackKey] = useState<string | null>(null);

  const feedback = useMemo(() => {
    if (!app.state || !feedbackKey) return null;
    const n = app.state.nights.find((x) => dayKey(new Date(x.wake)) === feedbackKey);
    return n ? evaluateNight(app.state.nights, n, app.state.bounds) : null;
  }, [app.state, feedbackKey]);

  if (!app.state || !app.derived) return <main className="app" />;
  const { state, derived } = app;
  const close = () => setPanel('none');

  return (
    <main className="app">
      {SHOW_SIMULATION && (
        <div className="sim">
          <span>Simulation · {cap(fmtSimDay.format(app.now))}</span>
          <button className="sim-btn" onClick={() => { app.nextDay(); setPopoverHidden(false); }}>Jour suivant →</button>
          {state.simDays > 0 && <button className="link" onClick={app.resetDay}>Revenir à aujourd'hui</button>}
        </div>
      )}
      <button className="gear" onClick={() => setPanel('settings')} aria-label="Paramètres">
        <GearIcon />
      </button>

      {derived.hasDemo && (
        <div className="note">
          <span>Données d'exemple.</span>
          <button className="link" onClick={app.clearDemo}>Les effacer</button>
        </div>
      )}

      <SleepChart week={derived.week} nights={state.nights} bounds={state.bounds} />

      {!derived.todayNight && !popoverHidden && (
        <div className="pop-wrap">
          <div className="pop">
            <button className="pop-main" onClick={() => setPanel('night')}>Ajouter mon temps de sommeil</button>
            <button className="pop-x" onClick={() => setPopoverHidden(true)} aria-label="Masquer">×</button>
          </div>
          <div className="pop-arrow" aria-hidden="true" />
        </div>
      )}

      <section className="total">
        <p className="big">{derived.pdv} pdv cette semaine</p>
        <p className="hours">{fmtTotal(derived.totalHours)} de sommeil</p>
      </section>

      {panel === 'night' && (
        <NightSheet
          bounds={state.bounds}
          existing={derived.todayNight}
          onClose={close}
          onSave={(bed, wake) => {
            setFeedbackKey(app.addTodayNight(bed, wake));
            setPanel('feedback');
          }}
        />
      )}
      {panel === 'settings' && (
        <SettingsSheet
          bounds={state.bounds}
          onClose={close}
          onSaveBounds={(b) => { app.setBounds(b); close(); }}
          onAddNight={() => setPanel('night')}
          onWipe={() => { app.wipe(); close(); }}
        />
      )}
      {panel === 'feedback' && feedback && (
        <FeedbackSheet result={feedback} bounds={state.bounds} onClose={() => { setFeedbackKey(null); close(); }} />
      )}
    </main>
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
