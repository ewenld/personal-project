import type { Bounds, Night } from '../domain/types.ts';
import { fmtHM } from '../domain/time.ts';
import { TimeSheet } from './TimeSheet.tsx';

interface Props {
  bounds: Bounds;
  /** yesterday's night, to prefill the times */
  yesterday: Night | null;
  /** the night of the day, already saved, to correct it */
  saved?: Night | null;
  onSave: (bed: string, wake: string) => string | null;
  onClose: () => void;
}

/** « Ajouter mon temps de sommeil »: always the night that ends today. */
export function NightSheet({ bounds, yesterday, saved, onSave, onClose }: Props) {
  const from = saved ?? yesterday;
  return (
    <TimeSheet
      title={saved ? 'Modifier ma nuit' : 'Ajouter mon temps de sommeil'}
      rows={[
        { id: 'eBed', label: 'Couché à', initial: from ? fmtHM(from.bed) : fmtHM(bounds.start + 60), step: 600 },
        { id: 'eWake', label: 'Levé à', initial: from ? fmtHM(from.wake) : fmtHM(bounds.end), step: 600, now: true },
      ]}
      onSave={onSave}
      onClose={onClose}
    />
  );
}

export function NapSheet({ onSave, onClose }: Pick<Props, 'onSave' | 'onClose'>) {
  return (
    <TimeSheet
      title="Ajouter une sieste"
      rows={[
        { id: 'nStart', label: 'Endormi à', initial: '14:00' },
        { id: 'nEnd', label: 'Réveillé à', initial: '14:30' },
      ]}
      onSave={onSave}
      onClose={onClose}
    />
  );
}
