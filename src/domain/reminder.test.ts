import { nextPrefs, reminderMinute, reminderStatus, reminderText } from './reminder.ts';

describe('bedtime reminder', () => {
  it('turns the comments on with the first notification, unless they were turned off', () => {
    const all = { evening: true, morning: true, comments: true };
    expect(nextPrefs(false, all, 'evening', true)).toEqual({ evening: true, morning: false, comments: true });
    expect(nextPrefs(false, { ...all, comments: false }, 'morning', true)).toEqual({ evening: false, morning: true, comments: false });
    expect(nextPrefs(false, all, 'comments', true)).toEqual({ evening: false, morning: false, comments: true });
    expect(nextPrefs(true, all, 'comments', false)).toEqual({ evening: true, morning: true, comments: false });
  });

  it('is 20 min before bedtime, across midnight too', () => {
    expect(reminderMinute({ start: 1320, end: 480 })).toBe(1300);
    expect(reminderText({ start: 1320, end: 480 })).toBe('21h40');
    expect(reminderText({ start: 10, end: 550 })).toBe('23h50');
    expect(reminderText({ start: 20, end: 560 })).toBe('0h');
  });

  it('needs the home-screen app on iPhone', () => {
    const env = { pushSupported: true, permission: 'default' as const, subscribed: false };
    expect(reminderStatus({ ...env, platform: 'ios-safari' })).toBe('install-first');
    expect(reminderStatus({ ...env, platform: 'ios-chrome' })).toBe('install-first');
    expect(reminderStatus({ ...env, platform: 'installed' })).toBe('off');
    expect(reminderStatus({ ...env, platform: 'android' })).toBe('off');
  });

  it('is on only with a subscription and the permission', () => {
    const base = { platform: 'installed' as const, pushSupported: true };
    expect(reminderStatus({ ...base, permission: 'granted', subscribed: true })).toBe('on');
    expect(reminderStatus({ ...base, permission: 'granted', subscribed: false })).toBe('off');
    expect(reminderStatus({ ...base, permission: 'denied', subscribed: true })).toBe('denied');
    expect(reminderStatus({ ...base, pushSupported: false, permission: null, subscribed: false })).toBe('unsupported');
  });
});

describe('morning reminder', () => {
  it('is at the end of the window', async () => {
    const { morningText } = await import('./reminder.ts');
    expect(morningText({ start: 1320, end: 480 })).toBe('8h');
    expect(morningText({ start: 1380, end: 570 })).toBe('9h30');
  });
});
