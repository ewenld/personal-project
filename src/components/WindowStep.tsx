import type { Bounds } from '../domain/types.ts';
import { BoundsFields, useBoundsDraft } from './BoundsFields.tsx';

interface Props {
  bounds: Bounds;
  onSave: (b: Bounds) => string | null;
  onDone: () => void;
}

/** First sign-in, right after the name: the sleep window to keep all week. */
export function WindowStep({ bounds, onSave, onDone }: Props) {
  const d = useBoundsDraft(bounds);
  return (
    <main className="app auth">
      <div className="stack">
        <h1>Ta fenêtre de sommeil</h1>
        <p>À quelle heure veux-tu te coucher et te lever, tous les soirs de la semaine ? C’est la fenêtre que Slip t’aidera à tenir.</p>
        <BoundsFields d={d} labels={['Je me couche à', 'Je me lève à']} list24 showSummary={false} />
        <button className="btn primary" disabled={!!d.error}
          onClick={() => { if (d.draft && !onSave(d.draft)) onDone(); }}>
          Valider ma fenêtre de sommeil
        </button>
        <p className="note">Tu pourras la changer dans les réglages.</p>
      </div>
    </main>
  );
}
