import { useState } from 'react';
import type { Bounds } from '../domain/types.ts';
import { Sheet } from './Sheet.tsx';
import { BoundsFields, useBoundsDraft } from './BoundsFields.tsx';

interface Props {
  bounds: Bounds;
  hasDemo: boolean;
  onSaveBounds: (b: Bounds) => string | null;
  onClearDemo: () => void;
  onClose: () => void;
  account?: {
    email: string;
    name: string;
    onRename: (name: string) => Promise<string | null>;
    onSignOut: () => void;
  };
}

export function SettingsSheet({ bounds, hasDemo, onSaveBounds, onClearDemo, onClose, account }: Props) {
  const d = useBoundsDraft(bounds);
  const { draft, error } = d;

  return (
    <Sheet label="Réglages" onClose={onClose}>
      <h2>Réglages</h2>
      <p className="note">Tes bornes définissent ta fenêtre de sommeil et l'axe du graphique.</p>
      <BoundsFields d={d} />
      <div className="btns">
        <button type="button" className="btn secondary" onClick={onClose}>Annuler</button>
        <button type="button" className="btn primary" disabled={!!error}
          onClick={() => { if (draft && !onSaveBounds(draft)) onClose(); }}>
          Enregistrer
        </button>
      </div>
      {hasDemo && <button type="button" className="link left" onClick={() => { onClearDemo(); onClose(); }}>Effacer les données d'exemple</button>}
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
