import { useMemo, useState } from 'react';
import type { AppState, Bounds, Day } from '../domain/types.ts';
import type { WeekStats } from '../domain/scoring.ts';
import { compareWeeks, type Metric } from '../domain/activity.ts';
import { fmtDur } from '../domain/time.ts';
import { badgeLabel, badgeOf } from '../domain/badge.ts';
import { Avatar, CameraIcon } from './Avatar.tsx';
import { BoundsFields, useBoundsDraft } from './BoundsFields.tsx';
import { PhotoMenu } from './PhotoMenu.tsx';
import { Page } from './Groups.tsx';
import type { BedtimeReminder } from '../hooks/useBedtimeReminder.ts';
import { morningText, reminderText } from '../domain/reminder.ts';

export interface ProfileAccount {
  email: string;
  name: string;
  photo: string | null;
  onRename: (name: string) => Promise<string | null>;
  onSignOut: () => void;
  onPickPhoto: (file: File) => Promise<string | null>;
  onRemovePhoto: () => Promise<string | null>;
}

interface Props {
  state: AppState;
  today: Day;
  /** this week's stats */
  stats: WeekStats;
  hasDemo: boolean;
  onSaveBounds: (b: Bounds) => string | null;
  onClearDemo: () => void;
  onBack: () => void;
  /** online only */
  account?: ProfileAccount;
  /** online only: the bedtime reminder of this phone */
  reminder?: BedtimeReminder;
}

/**
 * Your profile (Ewen, 05/12): reached from your avatar at the top right. Banner, photo, pseudo, pdv this week,
 * then the tabs « Activité » (default) and « Paramètres » (sleep window and account, formerly the Réglages sheet).
 */
export function ProfilePage({ state, today, stats, hasDemo, onSaveBounds, onClearDemo, onBack, account, reminder }: Props) {
  const [tab, setTab] = useState<'activity' | 'settings'>('activity');
  const [photoMenu, setPhotoMenu] = useState(false);
  const name = account?.name ?? '';
  const loggedToday = !!state.nights[today];
  const badge = useMemo(() => badgeOf(state.nights), [state.nights]);
  return (
    <Page label="Mon profil" onBack={photoMenu ? () => setPhotoMenu(false) : onBack} className="profile">
      <div className="prof-banner" aria-hidden="true" />
      <div className="prof-hero">
        {account ? (
          <button type="button" className="prof-av editable" onClick={() => setPhotoMenu(true)} aria-label="Photo de profil">
            <Avatar name={name} photo={account.photo} dot={loggedToday} badge={badge} />
            <span className="cam"><CameraIcon /></span>
          </button>
        ) : (
          <span className="prof-av"><Avatar name={name} dot={loggedToday} badge={badge} /></span>
        )}
        <h1>{name || 'Mon profil'}</h1>
        <p className="prof-pill">{stats.pts} pdv cette semaine</p>
        {badge && <p className="badge-pill">{badgeLabel(badge)}</p>}
      </div>
      <div className="prof-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'activity'} onClick={() => setTab('activity')}>Activité</button>
        <button role="tab" aria-selected={tab === 'settings'} onClick={() => setTab('settings')}>Paramètres</button>
      </div>
      {tab === 'activity' ? (
        <Activity data={state} today={today} stats={stats} />
      ) : (
        <Settings bounds={state.bounds} hasDemo={hasDemo} onSaveBounds={onSaveBounds} onClearDemo={onClearDemo} account={account} reminder={reminder} />
      )}
      {photoMenu && account && (
        <PhotoMenu hasPhoto={!!account.photo} onPick={account.onPickPhoto} onRemove={account.onRemovePhoto} onClose={() => setPhotoMenu(false)} />
      )}
    </Page>
  );
}

const DAY2 = ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];

/**
 * « Activité »: this week against last week up to the same day, in pdv or hours, as running totals Monday → Sunday.
 * Also the profile of a friend (Ewen, 13/12), with their nights of this week and last week.
 */
export function Activity({ data, today, stats }: { data: Pick<AppState, 'nights' | 'naps'>; today: Day; stats: Pick<WeekStats, 'perfect' | 'avg'> }) {
  const [m, setM] = useState<Metric>('pts');
  const c = compareWeeks(data, today, m);
  const fmt = (v: number) => (m === 'pts' ? <>{v} <small>pdv</small></> : fmtDur(v));
  const unit = (v: number) => (m === 'pts' ? `${v} pdv` : fmtDur(v));

  const X = (i: number) => 24 + i * (272 / 6);
  const top = 16, h = 150;
  const max = Math.max(1, ...c.cur.slice(0, c.idx + 1), ...(c.prev ?? [])) * 1.08;
  const Y = (v: number) => top + h - (v / max) * h;
  const path = (arr: number[], a: number, b: number) =>
    arr.slice(a, b + 1).map((v, k) => `${k ? 'L' : 'M'}${X(a + k).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ');

  return (
    <>
      <div className="seg" role="tablist" aria-label="Mesure">
        <button role="tab" aria-selected={m === 'pts'} onClick={() => setM('pts')}>Points de vie</button>
        <button role="tab" aria-selected={m === 'sleep'} onClick={() => setM('sleep')}>Heures de sommeil</button>
      </div>
      <section className="cmp-card">
        <div className="cmp-head">
          <div><p className="cmp-lbl cur">Cette semaine</p><p className="cmp-val">{fmt(c.curV)}</p></div>
          <div>
            <p className="cmp-lbl prev">La semaine dernière</p>
            {c.prevV !== null ? <p className="cmp-val prev">{fmt(c.prevV)}</p> : <p className="cmp-none">Pas encore de semaine passée</p>}
          </div>
        </div>
        <svg className="cmp-chart" viewBox="0 0 320 196" role="img"
          aria-label={`Cumul ${m === 'pts' ? 'des pdv' : 'des heures de sommeil'} jour par jour, cette semaine et la semaine dernière`}>
          <line x1={X(c.idx)} x2={X(c.idx)} y1={top - 6} y2={top + h + 4} className="today-line" />
          {c.prev && c.prevV !== null && (
            <>
              <path d={path(c.prev, 0, c.idx)} className="l-prev" />
              {c.idx < 6 && <path d={path(c.prev, c.idx, 6)} className="l-prev dash" />}
              <circle cx={X(c.idx)} cy={Y(c.prevV)} r={5} className="d-prev" />
            </>
          )}
          <path d={path(c.cur, 0, c.idx)} className="l-cur" />
          <circle cx={X(c.idx)} cy={Y(c.curV)} r={6} className="d-cur" />
          {DAY2.map((t, i) => (
            <text key={t} x={X(i)} y={top + h + 26} textAnchor="middle" className={i === c.idx ? 'on' : undefined}>{t}</text>
          ))}
        </svg>
      </section>
      {c.delta !== null && (
        <p className="cmp-delta">
          {c.delta > 0 ? <><b className="up">+{unit(c.delta)}</b> par rapport à la semaine dernière au même jour.</>
            : c.delta < 0 ? <><b className="down">−{unit(-c.delta)}</b> par rapport à la semaine dernière au même jour.</>
            : 'Pile comme la semaine dernière au même jour.'}
        </p>
      )}
      <h2 className="prof-h">Cette semaine</h2>
      <div className="tiles">
        <div className="tile"><b>{stats.perfect}</b><span>nuit{stats.perfect > 1 ? 's' : ''} parfaite{stats.perfect > 1 ? 's' : ''}</span></div>
        <div className="tile"><b>{stats.avg === null ? '–' : fmtDur(stats.avg)}</b><span>en moyenne par nuit</span></div>
      </div>
    </>
  );
}

/** « Paramètres »: the sleep window, then the account (formerly the Réglages sheet). */
function Settings({ bounds, hasDemo, onSaveBounds, onClearDemo, account, reminder }: {
  bounds: Bounds;
  hasDemo: boolean;
  onSaveBounds: (b: Bounds) => string | null;
  onClearDemo: () => void;
  account?: ProfileAccount;
  reminder?: BedtimeReminder;
}) {
  const d = useBoundsDraft(bounds);
  const [msg, setMsg] = useState<string | null>(null);
  const same = !!d.draft && d.draft.start === bounds.start && d.draft.end === bounds.end;
  return (
    <>
      <BoundsFields d={d} />
      <button type="button" className="btn primary" disabled={!!d.error || same}
        onClick={() => { if (d.draft) setMsg(onSaveBounds(d.draft) ?? 'Bornes enregistrées.'); }}>
        Enregistrer
      </button>
      {msg && <p className="note" role="status">{msg}</p>}
      {hasDemo && <button type="button" className="link left" onClick={onClearDemo}>Effacer les données d'exemple</button>}
      {reminder && <ReminderBlock reminder={reminder} bounds={bounds} />}
      {account && <AccountBlock {...account} />}
    </>
  );
}

/** « Notifications »: 20 min before the start of the window, « Bien dormi ? » at its end (Ewen, 06/12), comments on your night (Ewen, 23/12), on this phone. */
function ReminderBlock({ reminder, bounds }: { reminder: BedtimeReminder; bounds: Bounds }) {
  const [msg, setMsg] = useState<string | null>(null);
  const { status, busy } = reminder;
  const can = status === 'on' || status === 'off';
  return (
    <section className="account reminder">
      <h3>Notifications</h3>
      <label className="switch-row">
        <span>Le soir à {reminderText(bounds)}, 20 min avant ton coucher</span>
        <input type="checkbox" role="switch" className="switch" checked={reminder.evening} disabled={!can || busy}
          onChange={async (e) => setMsg(await reminder.set('evening', e.target.checked))} />
      </label>
      <label className="switch-row">
        <span>Le matin à {morningText(bounds)}, « Bien dormi ? » si ta nuit n’est pas encore notée</span>
        <input type="checkbox" role="switch" className="switch" checked={reminder.morning} disabled={!can || busy}
          onChange={async (e) => setMsg(await reminder.set('morning', e.target.checked))} />
      </label>
      <label className="switch-row">
        <span>Quand quelqu’un commente ta nuit</span>
        <input type="checkbox" role="switch" className="switch" checked={reminder.comments} disabled={!can || busy}
          onChange={async (e) => setMsg(await reminder.set('comments', e.target.checked))} />
      </label>
      {status === 'install-first' && (
        <p className="note">Sur iPhone, les notifications marchent seulement dans l’app : ouvre Slip depuis ton écran d’accueil (iOS 16.4 ou plus).</p>
      )}
      {status === 'denied' && (
        <p className="note">Tu as refusé les notifications de Slip. Pour les autoriser, va dans les réglages du téléphone › Notifications › Slip.</p>
      )}
      {status === 'unsupported' && <p className="note">Ce navigateur ne peut pas recevoir de notifications.</p>}
      {msg && <p className="note" role="status">{msg}</p>}
    </section>
  );
}

function AccountBlock({ email, name, onRename, onSignOut }: ProfileAccount) {
  const [draft, setDraft] = useState(name);
  const [msg, setMsg] = useState<string | null>(null);
  const ok = draft.trim().length >= 1 && draft.trim().length <= 30 && draft.trim() !== name;
  return (
    <section className="account">
      <h3>Compte</h3>
      <p className="note">Connecté avec {email}</p>
      <div className="field">
        <label htmlFor="sName" className="sr-only">Pseudo</label>
        <div className="inline">
          <input id="sName" className="text-input" maxLength={30} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <button type="button" className="btn secondary" disabled={!ok}
            onClick={async () => setMsg((await onRename(draft)) ?? 'Pseudo enregistré.')}>OK</button>
        </div>
      </div>
      {msg && <p className="note">{msg}</p>}
      <button type="button" className="link left" onClick={onSignOut}>Se déconnecter</button>
    </section>
  );
}
