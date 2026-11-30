import { useState } from 'react';
import type { InstallPrompt } from '../hooks/useInstallPrompt.ts';

interface Props {
  prompt: InstallPrompt;
  /** already signed in here (Safari): on iPhone, they'll sign in again in the app */
  signedIn?: boolean;
  /** "Continuer dans le navigateur" (or after installing on Android) */
  onDone: () => void;
}

const ShareIcon = () => (
  <svg className="inline-icon" viewBox="0 0 24 24" width="18" height="18" aria-label="Partager" role="img">
    <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M8 10H6v10h12V10h-2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** First visit on a phone: ask to add Slip to the home screen, before (or right after) signing in. */
export function InstallStep({ prompt, signedIn = false, onDone }: Props) {
  const [added, setAdded] = useState(false);
  const [copied, setCopied] = useState(false);
  const { platform } = prompt;

  const stay = () => {
    prompt.markSeen();
    onDone();
  };

  const finishIos = () => {
    prompt.markSeen();
    setAdded(true);
  };

  if (added) {
    return (
      <main className="app auth">
        <div className="stack">
        <h1>C’est prêt</h1>
        <p>Ferme cette page et ouvre <strong>Slip</strong> depuis ton écran d’accueil.</p>
        <p className="callout">
          Dans l’app, {signedIn ? 'reconnecte-toi' : 'connecte-toi'} avec ton e-mail et le <strong>code à 6 chiffres</strong> reçu.
          Sur iPhone, le lien de l’e-mail s’ouvre dans Safari, pas dans l’app : utilise le code.
        </p>
        <button className="link left" onClick={onDone}>Continuer quand même dans le navigateur</button>
        </div>
      </main>
    );
  }

  const installAndroid = async () => {
    const ok = await prompt.install();
    if (ok) {
      prompt.markSeen();
      onDone();
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      /* clipboard refused: the person can copy from the address bar */
    }
  };

  return (
    <main className="app auth">
      <div className="stack">
      <h1>Ajoute Slip à ton écran d’accueil</h1>
      <p>Slip s’ouvre alors comme une vraie app, en plein écran, en un geste avant de dormir et au réveil.</p>

      {platform === 'ios-safari' && (
        <>
          <ol className="install-steps">
            <li>Touche <ShareIcon /> <strong>Partager</strong> (en bas de Safari, ou dans le menu ···).</li>
            <li>Fais défiler et choisis <strong>Sur l’écran d’accueil</strong>.</li>
            <li>Touche <strong>Ajouter</strong>.</li>
          </ol>
          <button className="btn primary" onClick={finishIos}>C’est fait</button>
        </>
      )}

      {platform === 'ios-chrome' && (
        <>
          <ol className="install-steps">
            <li>Touche <ShareIcon /> <strong>Partager</strong>, à droite de la barre d’adresse.</li>
            <li>Choisis <strong>Ajouter à l’écran d’accueil</strong> (fais défiler si besoin).</li>
            <li>Touche <strong>Ajouter</strong>.</li>
          </ol>
          <button className="btn primary" onClick={finishIos}>C’est fait</button>
        </>
      )}

      {platform === 'ios-other' && (
        <>
          <p className="callout">Ouvre cette page dans <strong>Safari</strong> ou <strong>Chrome</strong> pour ajouter Slip à ton écran d’accueil.</p>
          <button className="btn primary" onClick={copyLink}>{copied ? 'Lien copié' : 'Copier le lien'}</button>
        </>
      )}

      {platform === 'android' && (prompt.canInstallNatively ? (
        <button className="btn primary" onClick={installAndroid}>Installer Slip</button>
      ) : (
        <>
          <ol className="install-steps">
            <li>Ouvre le menu <strong>⋮</strong> du navigateur.</li>
            <li>Choisis <strong>Ajouter à l’écran d’accueil</strong> (ou <strong>Installer l’application</strong>).</li>
          </ol>
          <button className="btn primary" onClick={stay}>C’est fait</button>
        </>
      ))}

      <button className="link left" onClick={stay}>Plus tard, continuer dans le navigateur</button>
      </div>
    </main>
  );
}
