import { useState, type FormEvent, type ReactNode } from 'react';
import type { Bounds } from '../domain/types.ts';
import { windowOf } from '../domain/nights.ts';
import { fmtBorne, fmtDur } from '../domain/time.ts';
import type { BedtimeReminder } from '../hooks/useBedtimeReminder.ts';
import { BoundsFields, useBoundsDraft } from './BoundsFields.tsx';
import type { ProfileAccount } from './ProfilePage.tsx';
import { Sheet } from './Sheet.tsx';
import { BellIcon, ChevronIcon, MailIcon, MessageIcon, MoonIcon, SunIcon, UserIcon } from './icons.tsx';

interface Props {
  bounds: Bounds;
  hasDemo: boolean;
  onClearDemo: () => void;
  onOpenWindow: () => void;
  onOpenName: () => void;
  /** online only */
  account?: ProfileAccount;
  /** online only: the notifications of this phone */
  reminder?: BedtimeReminder;
}

/**
 * « Paramètres » tab of the profile (Ewen, 23/12: tidier, like Alan or Gallack): one card per subject, one row per setting.
 * The sleep window and the pseudo open a sheet. No photo row: it changes by touching the avatar at the top.
 */
export function Settings({ bounds, hasDemo, onClearDemo, onOpenWindow, onOpenName, account, reminder }: Props) {
  return (
    <>
      <Group title="Sommeil">
        <Row icon={<MoonIcon />} label="Fenêtre de sommeil" detail={`${fmtDur(windowOf(bounds).len)} par nuit`}
          value={`${fmtBorne(bounds.start)} à ${fmtBorne(bounds.end)}`} onOpen={onOpenWindow} />
      </Group>
      {reminder && <Reminders reminder={reminder} />}
      {account && (
        <>
          <Group title="Compte">
            <Row icon={<UserIcon />} label="Pseudo" value={account.name} onOpen={onOpenName} />
            <Row icon={<MailIcon />} label="E-mail" value={account.email} />
          </Group>
          <button type="button" className="set-out" onClick={account.onSignOut}>Se déconnecter</button>
        </>
      )}
      {hasDemo && <button type="button" className="link left" onClick={onClearDemo}>Effacer les données d'exemple</button>}
    </>
  );
}

function Group({ title, after, children }: { title: string; after?: ReactNode; children: ReactNode }) {
  return (
    <section className="set-group">
      <h2>{title}</h2>
      <div className="set-card">{children}</div>
      {after}
    </section>
  );
}

/** A setting with its value; with `onOpen`, a button with a chevron. */
function Row({ icon, label, detail, value, onOpen }: { icon: ReactNode; label: string; detail?: string; value: string; onOpen?: () => void }) {
  const inner = (
    <>
      {icon}
      <span className="set-in">
        <span className="set-tx"><b>{label}</b>{detail && <small>{detail}</small>}</span>
        <span className="set-val">{value}</span>
        {onOpen && <ChevronIcon />}
      </span>
    </>
  );
  return onOpen
    ? <button type="button" className="set-row" onClick={onOpen}>{inner}</button>
    : <div className="set-row">{inner}</div>;
}

/** The notifications of this phone: 20 min before the window, at its end (Ewen, 06/12), comments on your night (Ewen, 23/12) or on one you commented (Ewen, 27/12). */
function Reminders({ reminder }: { reminder: BedtimeReminder }) {
  const [msg, setMsg] = useState<string | null>(null);
  const { status, busy } = reminder;
  const can = status === 'on' || status === 'off';
  const row = (kind: 'evening' | 'morning' | 'comments', icon: ReactNode, label: string, detail: string) => (
    <label className="set-row">
      {icon}
      <span className="set-in">
        <span className="set-tx"><b>{label}</b><small>{detail}</small></span>
        <input type="checkbox" role="switch" className="switch" checked={reminder[kind]} disabled={!can || busy}
          onChange={async (e) => setMsg(await reminder.set(kind, e.target.checked))} />
      </span>
    </label>
  );
  return (
    <Group title="Rappels" after={
      <>
        {status === 'install-first' && (
          <p className="note">Sur iPhone, les notifications marchent seulement dans l’app : ouvre Slip depuis ton écran d’accueil (iOS 16.4 ou plus).</p>
        )}
        {status === 'denied' && (
          <p className="note">Tu as refusé les notifications de Slip. Pour les autoriser, va dans les réglages du téléphone › Notifications › Slip.</p>
        )}
        {status === 'unsupported' && <p className="note">Ce navigateur ne peut pas recevoir de notifications.</p>}
        {msg && <p className="note" role="status">{msg}</p>}
      </>
    }>
      {row('evening', <BellIcon />, 'Rappel du soir', '20 min avant ton coucher')}
      {row('morning', <SunIcon />, 'Rappel du matin', 'Pour te souhaiter une bonne journée')}
      {row('comments', <MessageIcon />, 'Commentaires', 'Sous ta nuit, ou une nuit que tu as commentée')}
    </Group>
  );
}

/** Sheet behind « Fenêtre de sommeil » and the message to go to bed later: the two bounds, `bounds` first; saving closes it. */
export function BoundsSheet({ bounds, onSave, onClose }: { bounds: Bounds; onSave: (b: Bounds) => string | null; onClose: () => void }) {
  const d = useBoundsDraft(bounds);
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    if (!d.draft) return;
    const err = onSave(d.draft);
    if (err) setError(err);
    else onClose();
  };
  return (
    <Sheet label="Fenêtre de sommeil" onClose={onClose} above>
      <h2>Fenêtre de sommeil</h2>
      <BoundsFields d={d} />
      {error && <p className="err" role="alert">{error}</p>}
      <button type="button" className="btn primary" disabled={!!d.error} onClick={save}>Enregistrer</button>
    </Sheet>
  );
}

/** Sheet behind « Pseudo »; saving closes it. */
export function NameSheet({ name, onSave, onClose }: { name: string; onSave: (name: string) => Promise<string | null>; onClose: () => void }) {
  const [draft, setDraft] = useState(name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next = draft.trim();
    if (next.length < 1 || next.length > 30) { setError('Le pseudo doit faire de 1 à 30 caractères.'); return; }
    if (next === name) { onClose(); return; }
    setBusy(true);
    setError(null);
    const err = await onSave(next);
    setBusy(false);
    if (err) setError(err);
    else onClose();
  };
  return (
    <Sheet label="Pseudo" onClose={onClose} above>
      <h2>Pseudo</h2>
      <form className="set-form" onSubmit={submit} noValidate>
        <input className="text-input" aria-label="Pseudo" maxLength={30} autoComplete="off" enterKeyHint="done" autoFocus
          value={draft} onChange={(e) => setDraft(e.target.value)} />
        {error && <p className="err" role="alert">{error}</p>}
        <button type="submit" className="btn primary" disabled={busy}>Enregistrer</button>
      </form>
    </Sheet>
  );
}
