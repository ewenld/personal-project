import { useState, type FormEvent } from 'react';
import { fmtHM, round10 } from '../domain/time.ts';
import { Sheet } from './Sheet.tsx';

export interface TimeRow {
  id: string;
  label: string;
  initial: string;
  /** shows a « Maintenant » link that fills the current time, rounded to 10 min */
  now?: boolean;
  /** seconds between values (600 = 10 min) */
  step?: number;
}

interface Props {
  title: string;
  rows: [TimeRow, TimeRow];
  /** returns an error message, or null when saved */
  onSave: (a: string, b: string) => string | null;
  onClose: () => void;
}

/** Time entry sheet shared by the night and the nap: one line per time, boxed field on the right. */
export function TimeSheet({ title, rows, onSave, onClose }: Props) {
  const [values, setValues] = useState<[string, string]>([rows[0].initial, rows[1].initial]);
  const [error, setError] = useState<string | null>(null);

  const set = (i: 0 | 1, v: string) => setValues((old) => (i === 0 ? [v, old[1]] : [old[0], v]));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!values[0] || !values[1]) return setError('Indique les deux heures.');
    setError(onSave(values[0], values[1]));
  };

  return (
    <Sheet label={title} onClose={onClose} className="time-sheet">
      <form className="stack" onSubmit={submit} noValidate>
        <h2>{title}</h2>
        <div className="time-rows">
          {rows.map((r, i) => (
            <div key={r.id} className={`time-row${error ? ' error' : ''}`}>
              <label htmlFor={r.id}>{r.label}</label>
              <span className="tr-end">
                {r.now && (
                  <button type="button" className="link now" onClick={() => {
                    const d = new Date();
                    set(i as 0 | 1, fmtHM(round10(d.getHours() * 60 + d.getMinutes())));
                  }}>
                    Maintenant
                  </button>
                )}
                <input type="time" id={r.id} step={r.step} value={values[i]} autoFocus={i === 0}
                  onChange={(e) => set(i as 0 | 1, e.target.value)} />
              </span>
            </div>
          ))}
        </div>
        {error && <p className="err">{error}</p>}
        <div className="btns">
          <button type="submit" className="btn primary">Enregistrer</button>
          <button type="button" className="btn secondary" onClick={onClose}>Annuler</button>
        </div>
      </form>
    </Sheet>
  );
}
