import { useEffect, type ReactNode } from 'react';

interface Props {
  /** accessible name of the dialog */
  label: string;
  onClose: () => void;
  /** extra classes: "confirm", "time-sheet", "gold-sheet"… */
  className?: string;
  /** over a full-screen page (profile, group) */
  above?: boolean;
  children: ReactNode;
}

/** Bottom sheet with a dimmed backdrop; the cross at the top right, Escape or a tap outside closes it (Ewen, 13/12: a cross instead of big Fermer / Annuler buttons). */
export function Sheet({ label, onClose, className = '', above = false, children }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <>
      <div className={`overlay${above ? ' above' : ''}`} onClick={onClose} />
      <div className={`sheet ${className}${above ? ' above' : ''}`} role="dialog" aria-modal="true" aria-label={label}>
        <button type="button" className="sheet-x" onClick={onClose} aria-label="Fermer">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        {children}
      </div>
    </>
  );
}
