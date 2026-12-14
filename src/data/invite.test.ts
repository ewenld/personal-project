import { describe, expect, it } from 'vitest';
import { accountInvite, inviteRedirect } from './social.ts';

describe('invite carried by the sign-in e-mail', () => {
  it('adds the invite to the magic link', () => {
    expect(inviteRedirect('https://x.io/slip/', 'AB 12')).toBe('https://x.io/slip/?invite=AB%2012');
    expect(inviteRedirect('https://x.io/slip/', null)).toBe('https://x.io/slip/');
  });
  it('reads the invite kept on the account', () => {
    expect(accountInvite({ user: { user_metadata: { invite: ' abc ' } } })).toBe('abc');
    expect(accountInvite({ user: { user_metadata: { invite: null } } })).toBeNull();
    expect(accountInvite({ user: {} })).toBeNull();
    expect(accountInvite(null)).toBeNull();
  });
});
