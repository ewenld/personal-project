import { describe, expect, it } from 'vitest';
import { escapeUrl, inAppBrowser, installPlatform, inviteTravelsInUrl, shouldAskInstall } from './install.ts';

const UA = {
  iphoneSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  iphoneInstagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101',
  ipadOs: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

describe('installPlatform', () => {
  it('iPhone dans Safari', () => {
    expect(installPlatform({ userAgent: UA.iphoneSafari, standalone: false })).toBe('ios-safari');
  });
  it('iPhone dans Chrome', () => {
    expect(installPlatform({ userAgent: UA.iphoneChrome, standalone: false })).toBe('ios-chrome');
  });
  it('iPhone dans un autre navigateur ou une app', () => {
    expect(installPlatform({ userAgent: UA.iphoneInstagram, standalone: false })).toBe('ios-other');
  });
  it('iPad qui se présente comme un Mac', () => {
    expect(installPlatform({ userAgent: UA.ipadOs, standalone: false, maxTouchPoints: 5 })).toBe('ios-safari');
    expect(installPlatform({ userAgent: UA.ipadOs, standalone: false, maxTouchPoints: 0 })).toBe('desktop');
  });
  it('Android', () => {
    expect(installPlatform({ userAgent: UA.android, standalone: false })).toBe('android');
  });
  it('ordinateur', () => {
    expect(installPlatform({ userAgent: UA.mac, standalone: false })).toBe('desktop');
  });
  it('déjà ouverte depuis l’icône', () => {
    expect(installPlatform({ userAgent: UA.iphoneSafari, standalone: true })).toBe('installed');
    expect(installPlatform({ userAgent: UA.android, standalone: true })).toBe('installed');
  });
});

describe('shouldAskInstall', () => {
  it('demande sur téléphone, une seule fois', () => {
    expect(shouldAskInstall('ios-safari', false)).toBe(true);
    expect(shouldAskInstall('ios-chrome', false)).toBe(true);
    expect(shouldAskInstall('ios-other', false)).toBe(true);
    expect(shouldAskInstall('android', false)).toBe(true);
    expect(shouldAskInstall('ios-safari', true)).toBe(false);
  });
  it('ne demande pas si déjà installée ou sur ordinateur', () => {
    expect(shouldAskInstall('installed', false)).toBe(false);
    expect(shouldAskInstall('desktop', false)).toBe(false);
  });
});

describe('inviteTravelsInUrl', () => {
  it('garde l’invitation dans l’adresse sur iPhone, dans un navigateur ou une app', () => {
    expect(inviteTravelsInUrl('ios-safari')).toBe(true);
    expect(inviteTravelsInUrl('ios-chrome')).toBe(true);
    expect(inviteTravelsInUrl('ios-other')).toBe(true);
  });
  it('pas ailleurs : Android et l’app installée partagent le stockage', () => {
    expect(inviteTravelsInUrl('android')).toBe(false);
    expect(inviteTravelsInUrl('installed')).toBe(false);
    expect(inviteTravelsInUrl('desktop')).toBe(false);
  });
});

describe('sortir de Messenger', () => {
  const messengerIos = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/480.0.0.40.108;FBBV/123;FBDV/iPhone15,2;FBMD/iPhone;FBSN/iOS;FBSV/18.1;FBSS/3;FBCR/;FBID/phone;FBLC/fr_FR;FBOP/5]';
  const messengerAndroid = 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.81 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/480.0.0.40.108;]';
  it('reconnaît Messenger sur iPhone et Android, pas Safari ni Chrome', () => {
    expect(inAppBrowser(messengerIos)).toBe(true);
    expect(inAppBrowser(messengerAndroid)).toBe(true);
    expect(inAppBrowser(UA.iphoneInstagram)).toBe(true);
    expect(inAppBrowser(UA.iphoneSafari)).toBe(false);
    expect(inAppBrowser(UA.android)).toBe(false);
  });
  it('ouvre Chrome sur Android et Safari sur iPhone, en gardant l’invitation', () => {
    const href = 'https://ewenld.github.io/personal-project/?invite=ABC123';
    expect(escapeUrl('android', href)).toBe(
      'intent://ewenld.github.io/personal-project/?invite=ABC123#Intent;scheme=https;package=com.android.chrome;'
      + 'S.browser_fallback_url=https%3A%2F%2Fewenld.github.io%2Fpersonal-project%2F%3Finvite%3DABC123;end');
    expect(escapeUrl('ios-other', href)).toBe('x-safari-https://ewenld.github.io/personal-project/?invite=ABC123');
    expect(escapeUrl('desktop', href)).toBeNull();
  });
});
