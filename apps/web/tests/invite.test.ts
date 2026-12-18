import { describe, expect, it } from 'vitest';
import { invitationSecret } from '@/lib/invite';

describe('invitationSecret', () => {
  it('reads short codes, with or without the dash, in any case', () => {
    expect(invitationSecret('K7Q2-M9XB')).toEqual({ code: 'K7Q2-M9XB' });
    expect(invitationSecret(' k7q2m9xb ')).toEqual({ code: 'K7Q2M9XB' });
  });

  it('reads link tokens and whole links (base64url tokens may contain - and _)', () => {
    const token = 'Ab-_cdEFghIJklMNop0123';
    expect(invitationSecret(token)).toEqual({ token });
    expect(invitationSecret(`https://app.digitalekub.et/i/${token}`)).toEqual({ token });
    expect(invitationSecret(`https://app.digitalekub.et/i/${token}/?utm=x`)).toEqual({ token });
  });

  it('refuses anything else', () => {
    for (const s of ['', '   ', 'K7Q2', 'K7Q2-M9XB-1', 'hello world', '<script>']) {
      expect(invitationSecret(s), s).toBeNull();
    }
  });
});
