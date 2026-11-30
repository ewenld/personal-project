// Add-to-home-screen prompt: platform detection, Android's native prompt, "already asked" flag.
import { useCallback, useEffect, useState } from 'react';
import { installPlatform, shouldAskInstall } from '../domain/install.ts';

const SEEN_KEY = 'sommeil-9h/install-asked';

/** Chrome/Edge on Android: the event that lets us open the native "Install app" dialog. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function readSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function detect() {
  const nav = navigator as Navigator & { standalone?: boolean };
  return installPlatform({
    userAgent: nav.userAgent,
    standalone: window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true,
    maxTouchPoints: nav.maxTouchPoints,
  });
}

export function useInstallPrompt() {
  const [platform] = useState(detect);
  const [seen, setSeen] = useState(readSeen);
  const [nativePrompt, setNativePrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault(); // keep it for our own button
      setNativePrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  const markSeen = useCallback(() => {
    try {
      localStorage.setItem(SEEN_KEY, '1');
    } catch {
      /* private mode: we'll just ask again next time */
    }
    setSeen(true);
  }, []);

  /** Android: opens the browser's install dialog. Resolves true if the person accepted. */
  const install = useCallback(async () => {
    if (!nativePrompt) return false;
    await nativePrompt.prompt();
    const { outcome } = await nativePrompt.userChoice;
    setNativePrompt(null);
    return outcome === 'accepted';
  }, [nativePrompt]);

  return {
    platform,
    /** show the install step now */
    ask: shouldAskInstall(platform, seen),
    canInstallNatively: nativePrompt !== null,
    install,
    markSeen,
  };
}

export type InstallPrompt = ReturnType<typeof useInstallPrompt>;
