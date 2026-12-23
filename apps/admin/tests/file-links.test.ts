import { describe, expect, it } from 'vitest';
import { fileHref } from '../src/lib/file-links';

describe('fileHref', () => {
  it('sends encrypted-file paths through the portal proxy and leaves storage links alone', () => {
    expect(fileHref('/api/v1/admin/kyc-files/abc.def')).toBe('/bff/api/v1/admin/kyc-files/abc.def');
    const storage = 'https://files.example.com/ekub-private/x?X-Amz-Signature=1';
    expect(fileHref(storage)).toBe(storage);
  });
});
