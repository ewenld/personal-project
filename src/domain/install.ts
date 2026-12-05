// Adding Slip to the home screen: which help to show, and when. Pure, no browser access.

/**
 * - installed: already opened from the home screen icon
 * - ios-safari: iPhone/iPad in Safari (Share > Sur l'écran d'accueil)
 * - ios-chrome: iPhone/iPad in Chrome (Partager in the address bar › Ajouter à l'écran d'accueil)
 * - ios-other: iPhone/iPad in another browser or inside an app (Instagram…): open the page in Safari or Chrome
 * - android: Android browser (native prompt if the browser gave one, else the menu)
 * - desktop: computer, we don't ask
 */
export type InstallPlatform = 'installed' | 'ios-safari' | 'ios-chrome' | 'ios-other' | 'android' | 'desktop';

export interface InstallEnv {
  userAgent: string;
  /** display-mode: standalone, or navigator.standalone on iOS */
  standalone: boolean;
  /** navigator.maxTouchPoints: iPadOS Safari says "Macintosh" but has a touch screen */
  maxTouchPoints?: number;
}

export function installPlatform({ userAgent: ua, standalone, maxTouchPoints = 0 }: InstallEnv): InstallPlatform {
  if (standalone) return 'installed';
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && maxTouchPoints > 1);
  if (ios) {
    // Chrome, Firefox, Edge, Opera, Google app… on iOS add their own token to the Safari UA.
    if (/CriOS/i.test(ua)) return 'ios-chrome';
    const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|FBAN|FBAV|Instagram|Line\//i.test(ua);
    return otherBrowser ? 'ios-other' : 'ios-safari';
  }
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

/**
 * Ask once, on a phone, when not installed yet. `seen` = the person already answered
 * (installed or chose to stay in the browser) on this browser.
 */
export function shouldAskInstall(platform: InstallPlatform, seen: boolean): boolean {
  if (seen) return false;
  return platform === 'ios-safari' || platform === 'ios-chrome' || platform === 'ios-other' || platform === 'android';
}

/**
 * iPhone/iPad, still in a browser (Safari, Chrome, or an app like Messenger): the home-screen app will
 * not share this browser's storage, so an invite must travel in the address that is added to the home
 * screen. Elsewhere (Android, computer, already installed) the invite stays in storage only.
 */
export function inviteTravelsInUrl(platform: InstallPlatform): boolean {
  return platform === 'ios-safari' || platform === 'ios-chrome' || platform === 'ios-other';
}

/**
 * The page is open inside an app (Messenger, Facebook, Instagram…), where Slip cannot be added to the
 * home screen and the session would stay in that app. Messenger: FBAN/MessengerForiOS on iPhone,
 * FB_IAB / Orca on Android.
 */
export function inAppBrowser(ua: string): boolean {
  return /FBAN|FBAV|FB_IAB|FBIOS|Messenger|Orca-Android|Instagram|Line\/|Snapchat|TikTok|musical_ly|BytedanceWebview/i.test(ua);
}

/**
 * Address that leaves the in-app browser for the phone's real browser (Ewen, 05/12: « rediriger direct
 * hors de messenger »). Android: an intent that opens Chrome, falling back to the same page. iPhone:
 * x-safari-https://, which recent iOS versions open in Safari (some apps block it: the screen then
 * explains how to do it by hand).
 */
export function escapeUrl(platform: InstallPlatform, href: string): string | null {
  const url = new URL(href);
  if (platform === 'android') {
    return `intent://${url.host}${url.pathname}${url.search}${url.hash}#Intent;scheme=${url.protocol.replace(':', '')};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(href)};end`;
  }
  if (platform === 'ios-other' || platform === 'ios-safari' || platform === 'ios-chrome') return `x-safari-${href}`;
  return null;
}
