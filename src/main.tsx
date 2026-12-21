import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Root } from './Root.tsx';
import { takeInviteFromUrl } from './data/social.ts';
import { detectPlatform } from './hooks/useInstallPrompt.ts';
import { inAppBrowser, inviteTravelsInUrl } from './domain/install.ts';
import { registerSW } from 'virtual:pwa-register';
import { IS_TEST } from './config.ts';
import './styles.css';

// Mise à jour forcée (Ewen, 20/12 : « peut on forcer la maj de notre côté ») : on cherche une nouvelle version
// à chaque retour dans l'app et toutes les 30 min ; dès qu'elle est là, la page se recharge d'elle-même (autoUpdate),
// sans attendre une deuxième ouverture.
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const check = () => { if (navigator.onLine) reg.update().catch(() => {}); };
    setInterval(check, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  },
});

// iPhone, or any phone inside Messenger: the invite must stay in the address (see takeInviteFromUrl),
// because the home-screen app or the real browser won't see this browser's storage.
takeInviteFromUrl(inviteTravelsInUrl(detectPlatform()) || inAppBrowser(navigator.userAgent));

// Version de test : petite étiquette « TEST » en haut de l'écran, pour ne jamais la confondre avec la vraie app.
if (IS_TEST) {
  const tag = document.createElement('div');
  tag.className = 'test-tag';
  tag.textContent = 'TEST';
  document.body.appendChild(tag);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
