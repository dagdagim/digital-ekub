import type { DocumentType, KycLevel } from '@prisma/client';

/**
 * Documents required per verification level. Placeholder pending the AML/CFT decision on KYC
 * thresholds (docs/17 D-05); changing it is a compliance decision, not an engineering one.
 */
export interface LevelRequirement {
  /** At least one of these identity documents. */
  identityDocuments: DocumentType[];
  /** The identity document must carry its number (encrypted, duplicate-checked). */
  documentNumberRequired: boolean;
  /** Every one of these in addition. */
  additional: DocumentType[];
  /** A card (Fayda, kebele ID, licence) must also show its back. */
  cardBackRequired: boolean;
}

/** Identity documents that are cards: front and back are both photographed. */
export const CARD_DOCUMENTS: DocumentType[] = ['FAYDA_NATIONAL_ID', 'KEBELE_ID', 'DRIVING_LICENSE'];

/**
 * The face photos of older apps and the web handoff: straight, then turned left and right. The
 * full check still accepts them unless KYC_LIVENESS_REQUIRED is on; the live check replaces them.
 */
export const FACE_PHOTOS: DocumentType[] = ['SELFIE', 'SELFIE_LEFT', 'SELFIE_RIGHT'];

/** Moves of the live face check. The phone follows the face live and keeps a frame of each. */
export const LIVENESS_MOVES = [
  'TURN_LEFT',
  'TURN_RIGHT',
  'LOOK_UP',
  'LOOK_DOWN',
  'OPEN_MOUTH',
  'BLINK',
  'SMILE',
] as const;
export type LivenessMove = (typeof LIVENESS_MOVES)[number];

/** Moves asked in one check. Enough that a recording cannot guess them, short enough to finish. */
export const LIVENESS_MOVE_COUNT = 4;

/**
 * Picks the moves of one check: always one head turn (it shows the face in profile to the
 * reviewer), the rest at random, in random order. [rand] returns an integer in [0, n).
 */
export function pickLivenessMoves(rand: (n: number) => number): LivenessMove[] {
  const turn: LivenessMove = rand(2) === 0 ? 'TURN_LEFT' : 'TURN_RIGHT';
  const rest = LIVENESS_MOVES.filter((m) => m !== 'TURN_LEFT' && m !== 'TURN_RIGHT');
  const picked: LivenessMove[] = [turn];
  while (picked.length < LIVENESS_MOVE_COUNT) {
    const [m] = rest.splice(rand(rest.length), 1);
    picked.push(m!);
  }
  for (let i = picked.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [picked[i], picked[j]] = [picked[j]!, picked[i]!];
  }
  return picked;
}

/** The Fayda FAN (the number printed on the card) is 16 digits. */
export const FAN_PATTERN = /^\d{16}$/;

export const LEVEL_REQUIREMENTS: Record<Exclude<KycLevel, 'L0_PHONE'>, LevelRequirement> = {
  L1_BASIC: {
    identityDocuments: ['FAYDA_NATIONAL_ID', 'KEBELE_ID', 'PASSPORT', 'DRIVING_LICENSE'],
    documentNumberRequired: false,
    additional: [],
    cardBackRequired: false,
  },
  L2_VERIFIED: {
    identityDocuments: ['FAYDA_NATIONAL_ID', 'PASSPORT'],
    documentNumberRequired: true,
    additional: ['SELFIE'],
    cardBackRequired: true,
  },
};

export const OPEN_VERIFICATION_STATUSES = ['DRAFT', 'SUBMITTED', 'IN_REVIEW', 'INFO_REQUESTED'] as const;

/** Reviewer reason codes; clients localise by code. */
export const KYC_REASON_CODES = {
  DOCUMENT_UNREADABLE: 'The document image is unclear or incomplete.',
  DOCUMENT_EXPIRED: 'The document has expired.',
  DOCUMENT_INVALID: 'The document could not be accepted.',
  NAME_MISMATCH: 'The name on the document does not match your profile.',
  DOB_MISMATCH: 'The date of birth does not match your profile.',
  SELFIE_MISMATCH: 'The photo does not match the document.',
  UNDERAGE: 'You do not meet the minimum age requirement.',
  ADDITIONAL_DOCUMENT_NEEDED: 'Please provide an additional document.',
  OTHER: 'Please contact support for details.',
} as const;
export type KycReasonCode = keyof typeof KYC_REASON_CODES;

export function requiredDocumentsFor(level: Exclude<KycLevel, 'L0_PHONE'>): string[] {
  const r = LEVEL_REQUIREMENTS[level];
  return [
    `ONE_OF:${r.identityDocuments.join('|')}`,
    ...(r.cardBackRequired ? [`ID_BACK_IF:${CARD_DOCUMENTS.join('|')}`] : []),
    ...r.additional,
    ...(level === 'L2_VERIFIED' ? ['FACE_MOVEMENT'] : []),
  ];
}

export interface SubmittedDocument {
  type: DocumentType;
  documentNumber?: string;
  livenessMove?: string;
}

/**
 * Proof that the face moved: the live check's frames (one per move, in the check's order) or,
 * from older apps and the web, a photo turned left and one turned right. Returns the problem
 * code, or null. [moves] are the moves of the cited live check, null when none is cited.
 */
export function faceMovementProblem(
  docs: SubmittedDocument[],
  moves: readonly string[] | null,
  liveRequired: boolean,
): string | null {
  const frames = docs.filter((d) => d.type === 'LIVENESS_FRAME');
  if (docs.some((d) => d.type !== 'LIVENESS_FRAME' && d.livenessMove)) return 'MOVE_ON_OTHER_DOCUMENT';
  if (moves) {
    if (frames.length !== moves.length || frames.some((f, i) => f.livenessMove !== moves[i]))
      return 'LIVENESS_FRAMES_MISMATCH';
    return null;
  }
  if (frames.length) return 'LIVENESS_CHECK_MISSING';
  if (liveRequired) return 'LIVENESS_REQUIRED';
  return docs.some((d) => d.type === 'SELFIE_LEFT') && docs.some((d) => d.type === 'SELFIE_RIGHT')
    ? null
    : 'FACE_MOVEMENT';
}

/** Returns the unmet requirement codes, empty when satisfied. */
export function missingRequirements(
  level: Exclude<KycLevel, 'L0_PHONE'>,
  docs: SubmittedDocument[],
): string[] {
  const r = LEVEL_REQUIREMENTS[level];
  const missing: string[] = [];
  const identity = docs.filter((d) => r.identityDocuments.includes(d.type));
  if (identity.length === 0) missing.push('IDENTITY_DOCUMENT');
  else if (r.documentNumberRequired && !identity.some((d) => d.documentNumber))
    missing.push('DOCUMENT_NUMBER');
  if (
    r.cardBackRequired &&
    identity.some((d) => CARD_DOCUMENTS.includes(d.type)) &&
    !docs.some((d) => d.type === 'ID_BACK')
  )
    missing.push('ID_BACK');
  for (const t of r.additional) if (!docs.some((d) => d.type === t)) missing.push(t);
  return missing;
}

/** Why a document number is not acceptable for its type, or null. */
export function documentNumberProblem(type: DocumentType, normalised: string): string | null {
  if (type === 'FAYDA_NATIONAL_ID' && !FAN_PATTERN.test(normalised)) return 'FAN_FORMAT';
  return null;
}

export function normaliseDocumentNumber(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase();
}
