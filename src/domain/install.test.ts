import { describe, expect, it } from 'vitest';
import { installPlatform, shouldAskInstall } from './install.ts';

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
