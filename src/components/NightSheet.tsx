import type { Bounds, Night } from '../domain/types.ts';
import { fmtHM } from '../domain/time.ts';
import { TimeSheet } from './TimeSheet.tsx';

interface Props {
  bounds: Bounds;
  /** yesterday's night, to prefill the times */
  yesterday: Night | null;
  onSave: (bed: string, wake: string) => string | null;
  onClose: () => void;
}

/** « Ajouter mon temps de sommeil »: always the night that ends today. */
export function NightSheet({ bounds, yesterday, onSave, onClose }: Props) {
  return (
    <TimeSheet
      title="Ajouter mon temps de sommeil"
      rows={[
        { id: 'eBed', label: 'Couché à', initial: yesterday ? fmtHM(yesterday.bed) : fmtHM(bounds.start + 60), step: 600 },
        { id: 'eWake', label: 'Levé à', initial: yesterday ? fmtHM(yesterday.wake) : fmtHM(bounds.end), step: 600, now: true },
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
