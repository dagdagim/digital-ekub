import { randomInt } from 'node:crypto';
import {
  documentNumberProblem,
  faceMovementProblem,
  LIVENESS_MOVE_COUNT,
  LIVENESS_MOVES,
  missingRequirements,
  pickLivenessMoves,
  normaliseDocumentNumber,
  requiredDocumentsFor,
} from './requirements';

describe('KYC requirements', () => {
  it('full verification with a Fayda card needs its FAN, the back and a face photo', () => {
    expect(missingRequirements('L2_VERIFIED', [{ type: 'FAYDA_NATIONAL_ID' }])).toEqual([
      'DOCUMENT_NUMBER',
      'ID_BACK',
      'SELFIE',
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
    expect(requiredDocumentsFor('L2_VERIFIED')).toEqual(expect.arrayContaining(['SELFIE', 'FACE_MOVEMENT']));
    expect(requiredDocumentsFor('L1_BASIC')).not.toContain('FACE_MOVEMENT');
  });

  describe('face movement', () => {
    const moves = ['BLINK', 'TURN_LEFT', 'OPEN_MOUTH', 'LOOK_UP'];
    const frames = (ms: string[]) => ms.map((m) => ({ type: 'LIVENESS_FRAME' as const, livenessMove: m }));

    it('the live check needs one frame per move, in its order', () => {
      expect(faceMovementProblem([{ type: 'SELFIE' }, ...frames(moves)], moves, true)).toBeNull();
      expect(faceMovementProblem(frames(moves.slice(0, 3)), moves, false)).toBe('LIVENESS_FRAMES_MISMATCH');
      expect(faceMovementProblem(frames([...moves].reverse()), moves, false)).toBe(
        'LIVENESS_FRAMES_MISMATCH',
      );
      expect(faceMovementProblem([...frames(moves), { type: 'LIVENESS_FRAME' }], moves, false)).toBe(
        'LIVENESS_FRAMES_MISMATCH',
      );
    });

    it('frames without a check, or a move on another document, are refused', () => {
      expect(faceMovementProblem(frames(moves), null, false)).toBe('LIVENESS_CHECK_MISSING');
      expect(
        faceMovementProblem([{ type: 'SELFIE', livenessMove: 'BLINK' }, ...frames(moves)], moves, false),
      ).toBe('MOVE_ON_OTHER_DOCUMENT');
    });

    it('turned photos still count unless the live check is required', () => {
      const turned = [
        { type: 'SELFIE' as const },
        { type: 'SELFIE_LEFT' as const },
        { type: 'SELFIE_RIGHT' as const },
      ];
      expect(faceMovementProblem(turned, null, false)).toBeNull();
      expect(faceMovementProblem(turned, null, true)).toBe('LIVENESS_REQUIRED');
      expect(faceMovementProblem([{ type: 'SELFIE' }, { type: 'SELFIE_LEFT' }], null, false)).toBe(
        'FACE_MOVEMENT',
      );
    });

    it('a check has one head turn and distinct moves, in an order that varies', () => {
      const rand = (n: number) => randomInt(0, n);
      const seen = new Set<string>();
      for (let i = 0; i < 200; i++) {
        const picked = pickLivenessMoves(rand);
        expect(picked).toHaveLength(LIVENESS_MOVE_COUNT);
        expect(new Set(picked).size).toBe(LIVENESS_MOVE_COUNT);
        expect(picked.every((m) => (LIVENESS_MOVES as readonly string[]).includes(m))).toBe(true);
        expect(picked.filter((m) => m === 'TURN_LEFT' || m === 'TURN_RIGHT')).toHaveLength(1);
        seen.add(picked.join());
      }
      expect(seen.size).toBeGreaterThan(50);
    });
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
