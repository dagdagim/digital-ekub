import { sha256Hex } from '../../../common/security/crypto';

export interface DrawEntry {
  membershipId: string;
  displayName: string;
}

export interface DrawnPosition extends DrawEntry {
  position: number;
  /** SHA-256("<seed>:<membershipId>"): the lowest ticket takes the earliest free position. */
  ticket: string;
}

/**
 * The transparent draw: every member gets a ticket, SHA-256 of the published seed and their
 * membership id; tickets in ascending order take the free positions in ascending order. Nobody
 * chooses the seed after seeing the members (it is drawn when the organizer holds the draw), and
 * anyone holding the seed and the list can recompute the result.
 */
export function drawPositions(seed: string, entries: DrawEntry[], positions: number[]): DrawnPosition[] {
  if (entries.length !== positions.length) throw new Error('one free position per member');
  const free = [...positions].sort((a, b) => a - b);
  return entries
    .map((e) => ({ ...e, ticket: sha256Hex(`${seed}:${e.membershipId}`) }))
    .sort((a, b) => (a.ticket < b.ticket ? -1 : a.ticket > b.ticket ? 1 : 0))
    .map((e, i) => ({ ...e, position: free[i]! }));
}
