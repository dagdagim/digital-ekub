/** Plain words for draws, turn swaps, trust and round states, shared by the Ekub page. */
import { msg, translate } from '@/i18n/translate';

/** A translator; English (the sentence itself, placeholders filled) when none is given. */
type Tr = (text: string, vars?: Record<string, string | number>) => string;
const english: Tr = (text, vars) => translate('en', text, vars);

export interface StateCounts {
  paid: number;
  checking: number;
  late: number;
  due: number;
}

/** "3 paid · 1 being checked · 1 late · 2 to pay"; empty parts are left out. */
export function stateLine(s: StateCounts, t: Tr = english): string {
  const parts: string[] = [];
  if (s.paid) parts.push(t('{n} paid', { n: s.paid }));
  if (s.checking) parts.push(t('{n} being checked', { n: s.checking }));
  if (s.late) parts.push(t('{n} late', { n: s.late }));
  if (s.due) parts.push(t('{n} to pay', { n: s.due }));
  return parts.join(' · ');
}

export const TRUST_LEVEL: Record<string, string> = {
  NEW: msg('New'),
  EXCELLENT: msg('Pays on time'),
  GOOD: msg('Mostly on time'),
  FAIR: msg('Sometimes late'),
  LOW: msg('Often late'),
};

export function trustRecord(r: { onTime: number; late: number; missed: number }, t: Tr = english): string {
  return t('{onTime} on time, {late} late, {missed} missed', r);
}

/** Why the draw cannot be held yet, as one sentence. */
export function drawWaitingText(waitingFor: string[], t: Tr = english): string {
  const full = waitingFor.includes('NOT_FULL');
  const confirmed = waitingFor.includes('NOT_ALL_CONFIRMED');
  if (full && confirmed)
    return t(
      'The organizer holds the draw once every place is taken and every member has confirmed their place.',
    );
  if (full) return t('The organizer holds the draw once every place is taken.');
  if (confirmed) return t('The organizer holds the draw once every member has confirmed their place.');
  return t('The organizer holds the draw when the Ekub is ready.');
}

export const SWAP_REASON: Record<string, string> = {
  GROUP_STATE: msg('Turns can be traded only before or while the Ekub runs.'),
  NO_TURN_YET: msg('Both of you need a turn first.'),
  ASK_FOR_AN_EARLIER_TURN: msg('You can only ask for a turn earlier than yours.'),
  SAME_MEMBER: msg('Choose another member.'),
  TURNS_CHANGED: msg('The turns changed since this was asked. Ask again.'),
  PAYOUT_STARTED: msg('One of these pots is already being paid out.'),
};
