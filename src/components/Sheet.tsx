import { useEffect, type ReactNode } from 'react';

interface Props {
  /** accessible name of the dialog */
  label: string;
  onClose: () => void;
  /** extra classes: "confirm", "time-sheet", "gold-sheet"… */
  className?: string;
  children: ReactNode;
}

/** Bottom sheet with a dimmed backdrop; Escape or a tap outside closes it. */
export function Sheet({ label, onClose, className = '', children }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className={`sheet ${className}`} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </>
  );
}
