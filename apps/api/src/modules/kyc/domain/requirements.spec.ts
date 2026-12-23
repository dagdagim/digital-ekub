import {
  documentNumberProblem,
  missingRequirements,
  normaliseDocumentNumber,
  requiredDocumentsFor,
} from './requirements';

describe('KYC requirements', () => {
  it('full verification with a Fayda card needs its FAN, the back and three face photos', () => {
    expect(missingRequirements('L2_VERIFIED', [{ type: 'FAYDA_NATIONAL_ID' }])).toEqual([
      'DOCUMENT_NUMBER',
      'ID_BACK',
      'SELFIE',
      'SELFIE_LEFT',
      'SELFIE_RIGHT',
    ]);
    expect(
      missingRequirements('L2_VERIFIED', [
        { type: 'FAYDA_NATIONAL_ID', documentNumber: '1234567890123456' },
        { type: 'ID_BACK' },
        { type: 'SELFIE' },
        { type: 'SELFIE_LEFT' },
        { type: 'SELFIE_RIGHT' },
      ]),
    ).toEqual([]);
  });

  it('a passport has no back; basic verification needs no back or face photos', () => {
    expect(
      missingRequirements('L2_VERIFIED', [
        { type: 'PASSPORT', documentNumber: 'EP1234567' },
        { type: 'SELFIE' },
        { type: 'SELFIE_LEFT' },
        { type: 'SELFIE_RIGHT' },
      ]),
    ).toEqual([]);
    expect(missingRequirements('L1_BASIC', [{ type: 'KEBELE_ID' }])).toEqual([]);
    expect(requiredDocumentsFor('L2_VERIFIED')).toContain('SELFIE_LEFT');
  });

  it('the FAN is exactly 16 digits (spaces and dashes ignored)', () => {
    expect(
      documentNumberProblem('FAYDA_NATIONAL_ID', normaliseDocumentNumber('1234 5678 9012 3456')),
    ).toBeNull();
    expect(documentNumberProblem('FAYDA_NATIONAL_ID', normaliseDocumentNumber('1234-5678'))).toBe(
      'FAN_FORMAT',
    );
    expect(documentNumberProblem('FAYDA_NATIONAL_ID', 'ABCD567890123456')).toBe('FAN_FORMAT');
    expect(documentNumberProblem('PASSPORT', 'EP1234567')).toBeNull();
  });
});
