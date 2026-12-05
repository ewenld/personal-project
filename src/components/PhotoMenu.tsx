import { useState } from 'react';
import { Sheet } from './Sheet.tsx';

interface Props {
  hasPhoto: boolean;
  onPick: (file: File) => Promise<string | null>;
  onRemove: () => Promise<string | null>;
  onClose: () => void;
}

/** Touching your photo (Ewen, 05/12 21:20): « Ajouter une photo » or « Changer la photo », « Supprimer la photo », Annuler. */
export function PhotoMenu({ hasPhoto, onPick, onRemove, onClose }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (task: () => Promise<string | null>) => {
    setBusy(true);
    setError(null);
    const err = await task();
    setBusy(false);
    if (err) setError(err);
    else onClose();
  };
  return (
    <Sheet label="Photo de profil" onClose={onClose} className="photo-sheet" above>
      <h2>Photo de profil</h2>
      <label className={`btn primary photo-opt${busy ? ' busy' : ''}`}>
        <input type="file" accept="image/*" className="sr-only" disabled={busy}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void run(() => onPick(f)); }} />
        {busy ? 'Envoi…' : hasPhoto ? 'Changer la photo' : 'Ajouter une photo'}
      </label>
      {hasPhoto && <button type="button" className="btn danger" disabled={busy} onClick={() => run(onRemove)}>Supprimer la photo</button>}
      <button type="button" className="btn secondary" onClick={onClose}>Annuler</button>
      {error && <p className="err" role="alert">{error}</p>}
    </Sheet>
  );
}
