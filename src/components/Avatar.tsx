import { useState, type CSSProperties } from 'react';
import { hueOf, initialOf } from '../domain/avatar.ts';
import type { Badge } from '../domain/badge.ts';

interface Props {
  name: string;
  photo?: string | null;
  /** pastille : true = nuit du jour saisie (verte), false = pas encore (grise), undefined = pas de pastille */
  dot?: boolean;
  className?: string;
  /** ornament: gold ring after a perfect night, ring + dots + star after a perfect week (Ewen, 17/12) */
  badge?: Badge | null;
}

/** Round avatar: the photo, or the first letter on a colour drawn from the name. Decorative: the name is said next to it. */
export function Avatar({ name, photo, dot, className = '', badge }: Props) {
  // A photo that doesn't load (deleted, offline) falls back to the letter.
  const [broken, setBroken] = useState<string | null>(null);
  const showPhoto = !!photo && broken !== photo;
  return (
    <span className={`av${showPhoto ? ' has-photo' : ''} ${className}`} style={{ '--h': hueOf(name) } as CSSProperties} aria-hidden="true">
      {showPhoto ? <img src={photo} alt="" onError={() => setBroken(photo)} /> : initialOf(name) || <PersonIcon />}
      {badge && <Ornament badge={badge} />}
      {dot !== undefined && (
        <i className={`dot${dot ? '' : ' off'}`} title={dot ? 'Nuit du jour saisie' : 'Pas encore de nuit saisie'} />
      )}
    </span>
  );
}

/** Drawn over the avatar, larger than it (the avatar is the circle of radius 34 in a 120 box). */
function Ornament({ badge }: { badge: Badge }) {
  return (
    <svg className="orn" viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="38" fill="none" stroke="#f3be4f" strokeWidth={badge === 'week' ? 3.5 : 2.5} />
      {badge === 'week' && (
        <>
          <g fill="#f3be4f" fillOpacity={0.7}>
            {WEEK_DOTS.map(([x, y]) => <circle key={x} cx={x} cy={y} r="2" />)}
          </g>
          <path d="M60 10 L61.8 13.7 L65.5 15.5 L61.8 17.3 L60 21 L58.2 17.3 L54.5 15.5 L58.2 13.7 Z" fill="#f3be4f" fillOpacity={0.85} />
        </>
      )}
    </svg>
  );
}
/** Six dots and the star on top: seven marks around the avatar, one per night of the week. */
const WEEK_DOTS: [number, number][] = [[94, 32.8], [102.4, 69.7], [78.9, 99.2], [41.1, 99.2], [17.6, 69.7], [26, 32.8]];

function PersonIcon() {
  return (
    <svg viewBox="0 0 24 24" className="av-person"><circle cx="12" cy="9" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
  );
}

export function CameraIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>;
}
