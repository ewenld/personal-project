import { useEffect, useState } from 'react';
import type { InstallPlatform } from '../domain/install.ts';
import { escapeUrl } from '../domain/install.ts';

interface Props {
  platform: InstallPlatform;
  /** stay in the app's browser anyway */
  onStay: () => void;
}

/**
 * Opened from Messenger (or Instagram, Facebook…): Slip can't be added to the home screen there.
 * We jump to the real browser straight away (Ewen, 05/12); this screen is what's left if the app blocks it.
 */
export function OpenInBrowser({ platform, onStay }: Props) {
  const android = platform === 'android';
  const browser = android ? 'Chrome' : 'Safari';
  const target = escapeUrl(platform, window.location.href);
  const [copied, setCopied] = useState(false);

  const jump = () => {
    if (target) window.location.href = target;
  };
  useEffect(jump, []); // eslint-disable-line react-hooks/exhaustive-deps

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <main className="app auth">
      <h1>Ouvre Slip dans {browser}</h1>
      <div className="stack">
      <p>Pour installer Slip sur ton écran d’accueil, il faut l’ouvrir dans {browser}, pas dans l’app où tu as touché le lien (Messenger, Instagram…).</p>
      {target && <button type="button" className="btn primary" onClick={jump}>Ouvrir dans {browser}</button>}
      <ol className="install-steps">
        <li>Touche <strong>{android ? "⋮" : "⋯"}</strong> en haut à droite de l’écran.</li>
        <li>Choisis <strong>{android ? 'Ouvrir dans Chrome' : 'Ouvrir dans le navigateur'}</strong>.</li>
      </ol>
      <p className="note">Sinon, copie le lien et colle-le dans {browser}.</p>
      <button type="button" className="btn secondary" onClick={copy}>{copied ? 'Lien copié' : 'Copier le lien'}</button>
      <button type="button" className="link left" onClick={onStay}>Continuer ici quand même</button>
      </div>
    </main>
  );
}
