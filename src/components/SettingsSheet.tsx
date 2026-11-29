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
  onWipe: () => void;
  onClose: () => void;
}

export function SettingsSheet({ bounds, hasDemo, onSaveBounds, onClearDemo, onWipe, onClose }: Props) {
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
      <button type="button" className="link left" onClick={() => { onWipe(); onClose(); }}>Tout effacer et repartir de zéro</button>
    </Sheet>
  );
}
