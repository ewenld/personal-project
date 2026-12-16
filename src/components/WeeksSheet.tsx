import type { Day } from '../domain/types.ts';
import { weekRange } from '../domain/time.ts';
import { Sheet } from './Sheet.tsx';

interface Props {
  /** Mondays, current week first */
  weeks: Day[];
  current: Day;
  shown: Day;
  onPick: (monday: Day) => void;
  onClose: () => void;
  title?: string;
  /** over a full-screen page */
  above?: boolean;
  /** text when there is no past week yet */
  empty?: string;
}

/** History: the weeks by dates, without points. */
export function WeeksSheet({ weeks, current, shown, onPick, onClose, title = 'Tes semaines', above,
  empty = 'Pas encore de semaine passée. Ta première apparaîtra ici lundi prochain.' }: Props) {
  return (
    <Sheet label={title} onClose={onClose} above={above}>
      <h2>{title}</h2>
      {weeks.length === 1 && <p className="note">{empty}</p>}
      <ul className="weeks">
        {weeks.map((w) => (
          <li key={w}>
            <button type="button" aria-current={w === shown} onClick={() => onPick(w)}>
              <span>{weekRange(w)}{w === current && <span className="note">semaine en cours</span>}</span>
              <span aria-hidden="true">›</span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
