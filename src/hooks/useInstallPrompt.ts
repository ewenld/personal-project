// Add-to-home-screen prompt, shown by the open-source library add-to-homescreen (philfung, MIT):
// it knows the iOS versions (Safari 26/27, iPad), Chrome on iPhone, in-app browsers (Instagram,
// Facebook…) and Android, with arrows pointing at the right button. We decide when; it decides how.
import { useCallback, useState } from 'react';
import { inAppBrowser, installPlatform, shouldAskInstall } from '../domain/install.ts';
import { STORAGE_PREFIX } from '../config';

// v2: everyone sees the new prompt once, even after the first screen (PR 7).
const SEEN_KEY = `${STORAGE_PREFIX}/install-asked-v2`;

interface AddToHomeScreenInstance {
  show: (locale?: string) => unknown;
  closeModal: () => void;
}
declare global {
  interface Window {
    AddToHomeScreen?: (options: {
      appName: string;
      appIconUrl: string;
      assetUrl: string;
      maxModalDisplayCount?: number;
      displayOptions?: { showMobile: boolean; showDesktop: boolean };
      allowClose?: boolean;
      showArrow?: boolean;
    }) => AddToHomeScreenInstance;
  }
}

let instance: Promise<AddToHomeScreenInstance> | null = null;

/** Loads the library (French build, ~17 kB) only when needed, once. */
function loadLibrary(): Promise<AddToHomeScreenInstance> {
  instance ??= Promise.all([
    import('pwa-add-to-homescreen/dist/add-to-homescreen_fr.min.js'),
    import('pwa-add-to-homescreen/dist/add-to-homescreen.min.css'),
  ]).then(() => {
    const base = import.meta.env.BASE_URL;
    return window.AddToHomeScreen!({
      appName: 'Slip',
      appIconUrl: `${base}apple-touch-icon.png`,
      assetUrl: `${base}add-to-homescreen/img/`,
      maxModalDisplayCount: -1, // we count ourselves (SEEN_KEY)
      displayOptions: { showMobile: true, showDesktop: false },
      allowClose: true,
      showArrow: true,
    });
  });
  return instance;
}

function readSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function detectPlatform() {
  const nav = navigator as Navigator & { standalone?: boolean };
  return installPlatform({
    userAgent: nav.userAgent,
    standalone: window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true,
    maxTouchPoints: nav.maxTouchPoints,
  });
}

export function useInstallPrompt() {
  const [platform] = useState(detectPlatform);
  const [seen, setSeen] = useState(readSeen);

  /** Shows the guide (arrow towards Partager, etc.) and remembers it was shown. */
  const open = useCallback(() => {
    try {
      localStorage.setItem(SEEN_KEY, '1');
    } catch {
      /* private mode: we'll just ask again next time */
    }
    setSeen(true);
    loadLibrary().then((a2hs) => a2hs.show('fr'), () => {});
  }, []);

  return {
    platform,
    /** inside Messenger, Instagram… : leave for the real browser first */
    inApp: platform !== 'installed' && inAppBrowser(navigator.userAgent),
    /** on a phone, in the browser, not shown yet */
    ask: shouldAskInstall(platform, seen),
    /** on a phone, in the browser (not opened from the home-screen icon) */
    inBrowserOnPhone: platform !== 'installed' && platform !== 'desktop',
    open,
  };
}

export type InstallPrompt = ReturnType<typeof useInstallPrompt>;
