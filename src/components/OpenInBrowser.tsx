import { useEffect, useState } from 'react';
import type { InstallPlatform } from '../domain/install.ts';
import { escapeUrl } from '../domain/install.ts';

interface Props {
  platform: InstallPlatform;
  /** stay in the app's browser anyway */
  onStay: () => void;
}

/**
 * First screen when the link is opened inside Messenger (or Instagram, Facebook…): how to leave it for the
 * phone's browser, where Slip can be added to the home screen (Ewen, 05/12 22:37: tutorial only, no
 * « Ouvrir dans Safari » button, it didn't work). On Android, Chrome is still tried once, silently.
 */
export function OpenInBrowser({ platform, onStay }: Props) {
  const android = platform === 'android';
  const browser = android ? 'Chrome' : 'Safari';
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const target = android ? escapeUrl(platform, window.location.href) : null;
    if (target) window.location.href = target;
  }, [android, platform]);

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
        <p>Depuis {browser}, tu pourras télécharger l’app Slip sur ton écran d’accueil. Ici, dans Messenger, ce n’est pas possible.</p>
        <ol className="install-steps">
          <li>Touche <strong>{android ? '⋮' : '⋯'}</strong> en haut à droite de l’écran.</li>
          <li>Choisis <strong>{android ? 'Ouvrir dans Chrome' : 'Ouvrir dans le navigateur'}</strong>.</li>
          <li>Dans {browser}, suis le guide pour ajouter Slip à ton écran d’accueil.</li>
        </ol>
        <p className="note">Tu ne trouves pas ? Copie le lien et colle-le dans {browser}.</p>
        <button type="button" className="btn secondary" onClick={copy}>{copied ? 'Lien copié' : 'Copier le lien'}</button>
        <button type="button" className="link left" onClick={onStay}>Continuer ici quand même</button>
      </div>
    </main>
  );
}
