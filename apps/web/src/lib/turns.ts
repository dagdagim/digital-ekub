/** Plain words for draws, turn swaps, trust and round states, shared by the Ekub page. */

export interface StateCounts {
  paid: number;
  checking: number;
  late: number;
  due: number;
}

/** "3 paid · 1 being checked · 1 late · 2 to pay"; empty parts are left out. */
export function stateLine(s: StateCounts): string {
  const parts: string[] = [];
  if (s.paid) parts.push(`${s.paid} paid`);
  if (s.checking) parts.push(`${s.checking} being checked`);
  if (s.late) parts.push(`${s.late} late`);
  if (s.due) parts.push(`${s.due} to pay`);
  return parts.join(' · ');
}

export const TRUST_LEVEL: Record<string, string> = {
  NEW: 'New',
  EXCELLENT: 'Pays on time',
  GOOD: 'Mostly on time',
  FAIR: 'Sometimes late',
  LOW: 'Often late',
};

export function trustRecord(t: { onTime: number; late: number; missed: number }): string {
  return `${t.onTime} on time, ${t.late} late, ${t.missed} missed`;
}

const WAITING: Record<string, string> = {
  NOT_FULL: 'every place is taken',
  NOT_ALL_CONFIRMED: 'every member has confirmed their place',
};

/** Why the draw cannot be held yet, as one sentence. */
export function drawWaitingText(waitingFor: string[]): string {
  const parts = waitingFor.map((w) => WAITING[w]).filter(Boolean);
  return parts.length
    ? `The organizer holds the draw once ${parts.join(' and ')}.`
    : 'The organizer holds the draw when the Ekub is ready.';
}

export const SWAP_REASON: Record<string, string> = {
  GROUP_STATE: 'Turns can be traded only before or while the Ekub runs.',
  NO_TURN_YET: 'Both of you need a turn first.',
  ASK_FOR_AN_EARLIER_TURN: 'You can only ask for a turn earlier than yours.',
  SAME_MEMBER: 'Choose another member.',
  TURNS_CHANGED: 'The turns changed since this was asked. Ask again.',
  PAYOUT_STARTED: 'One of these pots is already being paid out.',
};
