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

/** Bottom sheet with a dimmed backdrop; Escape or a tap outside closes it. */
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
        {children}
      </div>
    </>
  );
}
