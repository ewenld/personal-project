import { useState, type FormEvent } from 'react';
import type { Bounds, Night } from '../domain/types.ts';
import { buildNight, overlap } from '../domain/nights.ts';
import { fmtH, fmtTime, fmtTotal, hm } from '../domain/time.ts';
import { Sheet } from './Sheet.tsx';

interface Props {
  bounds: Bounds;
  existing: Night | null;
  onSave: (bed: string, wake: string) => void;
  onClose: () => void;
}

/** "Ajouter mon temps de sommeil": always for today's wake-up. */
export function NightSheet({ bounds, existing, onSave, onClose }: Props) {
  const [bed, setBed] = useState(existing ? hm(new Date(existing.bed)) : fmtTime(bounds.start));
  const [wake, setWake] = useState(existing ? hm(new Date(existing.wake)) : fmtTime(bounds.end));

  let preview = '';
  if (bed && wake) {
    const n = buildNight(bed, wake, new Date());
    preview = `${fmtTotal((n.wake - n.bed) / 3600000)} de sommeil, dont ${fmtTotal(overlap(n, bounds))} entre ${fmtH(bounds.start)} et ${fmtH(bounds.end)}`;
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (bed && wake) onSave(bed, wake);
  };

  return (
    <Sheet title="Ajouter mon temps de sommeil" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="field">
          <label htmlFor="nBed">Couché à</label>
          <span className="field-end">
            <button type="button" className="link" onClick={() => setBed(hm(new Date()))}>Maintenant</button>
            <input type="time" id="nBed" value={bed} onChange={(e) => setBed(e.target.value)} required autoFocus />
          </span>
        </div>
        <div className="field">
          <label htmlFor="nWake">Levé à</label>
          <span className="field-end">
            <button type="button" className="link" onClick={() => setWake(hm(new Date()))}>Maintenant</button>
            <input type="time" id="nWake" value={wake} onChange={(e) => setWake(e.target.value)} required />
          </span>
        </div>
        <p className="hint">{preview}</p>
        <div className="row">
          <button type="submit" className="btn">Enregistrer</button>
          <button type="button" className="btn ghost" onClick={onClose}>Annuler</button>
        </div>
      </form>
    </Sheet>
  );
}
