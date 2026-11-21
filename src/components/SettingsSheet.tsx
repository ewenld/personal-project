import { useState } from 'react';
import type { Bounds } from '../domain/types.ts';
import { winHours } from '../domain/nights.ts';
import { fmtTime, fmtTotal, parseHM } from '../domain/time.ts';
import { Sheet } from './Sheet.tsx';

interface Props {
  bounds: Bounds;
  onSaveBounds: (b: Bounds) => void;
  onAddNight: () => void;
  onWipe: () => void;
  onClose: () => void;
}

export function SettingsSheet({ bounds, onSaveBounds, onAddNight, onWipe, onClose }: Props) {
  const [start, setStart] = useState(fmtTime(bounds.start));
  const [end, setEnd] = useState(fmtTime(bounds.end));
  const valid = !!start && !!end;
  const draft = valid ? { start: parseHM(start), end: parseHM(end) } : bounds;

  return (
    <Sheet title="Paramètres" onClose={onClose}>
      <p className="label-strong">Mes bornes</p>
      <div className="field">
        <label htmlFor="sStart">Borne du soir (coucher)</label>
        <input type="time" id="sStart" value={start} onChange={(e) => setStart(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="sEnd">Borne du matin (lever)</label>
        <input type="time" id="sEnd" value={end} onChange={(e) => setEnd(e.target.value)} />
      </div>
      <p className="hint">Fenêtre de {fmtTotal(winHours(draft))}</p>
      <button type="button" className="btn" disabled={!valid} onClick={() => onSaveBounds(draft)}>
        Enregistrer mes bornes
      </button>
      <button type="button" className="link left" onClick={onAddNight}>Ajouter ou modifier une nuit</button>
      <button type="button" className="link left" onClick={onWipe}>Tout effacer et repartir de zéro</button>
      <div className="row">
        <button type="button" className="btn" onClick={onClose}>Fermer</button>
      </div>
    </Sheet>
  );
}
