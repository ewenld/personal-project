import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Root } from './Root.tsx';
import { takeInviteFromUrl } from './data/social.ts';
import { detectPlatform } from './hooks/useInstallPrompt.ts';
import { inAppBrowser, inviteTravelsInUrl } from './domain/install.ts';
import './styles.css';

// iPhone, or any phone inside Messenger: the invite must stay in the address (see takeInviteFromUrl),
// because the home-screen app or the real browser won't see this browser's storage.
takeInviteFromUrl(inviteTravelsInUrl(detectPlatform()) || inAppBrowser(navigator.userAgent));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
