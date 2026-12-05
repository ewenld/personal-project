import { useState } from 'react';
import type { InstallPlatform } from '../domain/install.ts';

interface Props {
  platform: InstallPlatform;
  /** opens the add-to-home-screen guide (arrows towards the right button) */
  onInstall: () => void;
  /** go on in the browser: the e-mail comes next */
  onLater: () => void;
}

/**
 * First step on a phone, before the e-mail (Ewen, 05/12 22:29): add Slip to the home screen, then sign in
 * from the icon. Shown every time the page opens in a phone browser without a session, not just once.
 */
export function InstallStep({ platform, onInstall, onLater }: Props) {
  const android = platform === 'android';
  const [copied, setCopied] = useState(false);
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
      <h1>Ajoute Slip à ton écran d’accueil</h1>
      <div className="stack">
        <p>Slip s’utilise comme une app. Ajoute-la d’abord à ton écran d’accueil, puis ouvre-la depuis son icône pour te connecter.</p>
        <button type="button" className="btn primary" onClick={onInstall}>Ajouter à l’écran d’accueil</button>
        <p className="callout">
          Tu as ouvert le lien dans Messenger ? Touche d’abord <strong>{android ? '⋮' : '⋯'}</strong> puis{' '}
          <strong>{android ? 'Ouvrir dans Chrome' : 'Ouvrir dans le navigateur'}</strong>, ou copie le lien dans {android ? 'Chrome' : 'Safari'}.
        </p>
        <button type="button" className="btn secondary" onClick={copy}>{copied ? 'Lien copié' : 'Copier le lien'}</button>
        <button type="button" className="link left" onClick={onLater}>Plus tard, continuer dans le navigateur</button>
      </div>
    </main>
  );
}
