import { useState, type CSSProperties } from 'react';
import { hueOf, initialOf } from '../domain/avatar.ts';

interface Props {
  name: string;
  photo?: string | null;
  /** pastille : true = nuit du jour saisie (verte), false = pas encore (grise), undefined = pas de pastille */
  dot?: boolean;
  className?: string;
}

/** Round avatar: the photo, or the first letter on a colour drawn from the name. Decorative: the name is said next to it. */
export function Avatar({ name, photo, dot, className = '' }: Props) {
  // A photo that doesn't load (deleted, offline) falls back to the letter.
  const [broken, setBroken] = useState<string | null>(null);
  const showPhoto = !!photo && broken !== photo;
  return (
    <span className={`av${showPhoto ? ' has-photo' : ''} ${className}`} style={{ '--h': hueOf(name) } as CSSProperties} aria-hidden="true">
      {showPhoto ? <img src={photo} alt="" onError={() => setBroken(photo)} /> : initialOf(name) || <PersonIcon />}
      {dot !== undefined && (
        <i className={`dot${dot ? '' : ' off'}`} title={dot ? 'Nuit du jour saisie' : 'Pas encore de nuit saisie'} />
      )}
    </span>
  );
}

function PersonIcon() {
  return (
    <svg viewBox="0 0 24 24" className="av-person"><circle cx="12" cy="9" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
  );
}

export function CameraIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>;
}
