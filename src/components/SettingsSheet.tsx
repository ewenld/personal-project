import { useState } from 'react';
import type { Bounds } from '../domain/types.ts';
import { boundsError, windowOf } from '../domain/nights.ts';
import { RULES } from '../domain/scoring.ts';
import { fmtDur, fmtHM, parseHM, round10 } from '../domain/time.ts';
import { Sheet } from './Sheet.tsx';

interface Props {
  bounds: Bounds;
  hasDemo: boolean;
  onSaveBounds: (b: Bounds) => string | null;
  onClearDemo: () => void;
  /** offline only: nights saved online stay (they count in the ladder) */
  onWipe?: () => void;
  onClose: () => void;
  account?: {
    email: string;
    name: string;
    onRename: (name: string) => Promise<string | null>;
    onSignOut: () => void;
  };
}

export function SettingsSheet({ bounds, hasDemo, onSaveBounds, onClearDemo, onWipe, onClose, account }: Props) {
  const [start, setStart] = useState(fmtHM(bounds.start));
  const [end, setEnd] = useState(fmtHM(bounds.end));
  const draft = start && end ? { start: round10(parseHM(start)), end: round10(parseHM(end)) } : null;
  const error = !draft ? 'Indique les deux bornes.' : boundsError(draft);
  const len = draft ? windowOf(draft).len : 0;

  return (
    <Sheet label="Réglages" onClose={onClose}>
      <h2>Réglages</h2>
      <p className="note">Tes bornes définissent ta fenêtre de sommeil et l'axe du graphique.</p>
      <div className="fields">
        <div className="field">
          <label htmlFor="sStart">Borne du soir</label>
          <input type="time" id="sStart" step={600} value={start} onChange={(e) => setStart(e.target.value)} autoFocus />
        </div>
        <div className="field">
          <label htmlFor="sEnd">Borne du matin</label>
          <input type="time" id="sEnd" step={600} value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
      </div>
      {error ? (
        <p className="err">{error}</p>
      ) : (
        <p className="note">Fenêtre de {fmtDur(len)}. Une nuit ratée = moins de {fmtDur(round10(len * RULES.offTrackThreshold))} dans les bornes (70 %).</p>
      )}
      <p className="callout">Les nuits déjà saisies gardent leurs points : changer les bornes ne recalcule pas le passé.</p>
      <div className="btns">
        <button type="button" className="btn secondary" onClick={onClose}>Annuler</button>
        <button type="button" className="btn primary" disabled={!!error}
          onClick={() => { if (draft && !onSaveBounds(draft)) onClose(); }}>
          Enregistrer
        </button>
      </div>
      {hasDemo && <button type="button" className="link left" onClick={() => { onClearDemo(); onClose(); }}>Effacer les données d'exemple</button>}
      {onWipe && <button type="button" className="link left" onClick={() => { onWipe(); onClose(); }}>Tout effacer et repartir de zéro</button>}
      {account && <AccountBlock {...account} />}
    </Sheet>
  );
}

function AccountBlock({ email, name, onRename, onSignOut }: NonNullable<Props['account']>) {
  const [draft, setDraft] = useState(name);
  const [msg, setMsg] = useState<string | null>(null);
  const ok = draft.trim().length >= 1 && draft.trim().length <= 30 && draft.trim() !== name;
  return (
    <section className="account">
      <h3>Compte</h3>
      <p className="note">Connecté avec {email}</p>
      <div className="field">
        <label htmlFor="sName">Pseudo dans le classement</label>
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
