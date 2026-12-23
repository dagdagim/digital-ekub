import type { Guide, GuideStep } from '@digital-ekub/web-kit/guide';
import { SECTIONS, type Section } from './sections';

/** What is worth knowing on one page, beyond what every list and record has in common. */
const LIST_TIP: Record<string, string> = {
  kyc: 'Press a row to open it. Start with the first one: it has waited longest.',
  users: 'Press a person to see their Ekubs, devices and ID check, or to suspend the account.',
  groups: 'Press an Ekub to see its rules and members. You can approve it or stop it there.',
  disputes: 'Press a dispute to read what happened and to answer.',
  transactions: 'Press a payment to see each step of it.',
  payouts: 'Press a payout to check the name and the amount before you approve.',
  refunds: 'Press a refund to approve or reject it.',
  approvals: 'Press a change to read what it does and who asked for it.',
  config: 'Press a setting to change it. A second person must approve the change.',
  alerts: 'Press an alert to say that you are on it, or that it is solved.',
  'manual-payments':
    'Open our account statement beside this list. Approve a transfer only when you find the same ID and amount.',
  deposits:
    'Open our account statement beside this list. Approve a payment only when you find the same ID and amount.',
  'company-applications': 'Look at the ID check and the Ekubs they finished before you let them join.',
  'company-payouts': 'Press “Look first” on a round, then start its payout.',
  swaps: 'Both members already agreed. Approve unless it puts a pot at risk.',
  proxies: 'End a helper at once if the member says they did not agree.',
};

const RECORD_TIP: Record<string, GuideStep[]> = {
  kyc: [
    {
      target: '.id-photos',
      title: 'Look at the photo',
      body: 'Press “Show the photo”. You can turn it, make it larger, or open it in full size.',
    },
    {
      target: '.id-facts',
      title: 'Compare the details',
      body: 'The name and the date of birth must be the same as on the ID.',
    },
    {
      target: '.detail-actions',
      title: 'Decide',
      body: 'Press “Start checking” first. Then approve, ask for a new photo, or reject. The customer gets a message.',
    },
  ],
};

function listGuide(s: Section): Guide {
  return {
    id: s.key,
    path: `/${s.key}`,
    steps: [
      { target: '.page-head', title: s.title, body: s.description },
      {
        target: '.pills',
        title: 'Quick filters',
        body: 'One press shows only the ones you need. “All” brings everything back.',
      },
      { target: '.find', title: 'Search', body: 'Type here and press Enter.' },
      {
        target: '.records tbody tr',
        title: 'Open one',
        body: LIST_TIP[s.key] ?? 'Press a row to see all of it, and what you can do with it.',
      },
      {
        target: '.page-actions',
        title: 'Start something new',
        body: 'These buttons open a short form. Nothing happens until you send it.',
      },
    ],
  };
}

function recordGuide(s: Section): Guide {
  return {
    id: `${s.key}-one`,
    path: `/${s.key}/*`,
    steps: RECORD_TIP[s.key] ?? [
      {
        target: '.record-head',
        title: 'What you are looking at',
        body: 'The name and where it stands now. “Copy ID” copies its ID for a colleague.',
      },
      {
        target: '.detail-main .panel',
        title: 'The facts',
        body: 'What matters comes first. IDs and empty fields are under “Technical details”.',
      },
      {
        target: '.detail-actions',
        title: 'What you can do',
        body: 'Only what works right now is shown. A lock means you confirm with your authenticator code.',
      },
    ],
  };
}

export const GUIDES: Guide[] = [
  {
    id: 'home',
    path: '/',
    steps: [
      {
        title: 'Welcome to the staff portal',
        body: 'A quick look around. Press Next to go on, or Skip to start working.',
      },
      {
        target: '.todo, .all-done',
        title: 'What needs you',
        body: 'Everything that waits, the most important first. Red ones are about money or safety.',
      },
      {
        target: '.home .find',
        title: 'Find anyone',
        body: 'Type a phone number to find a person, or a name to find an Ekub.',
      },
      {
        target: '.rail-nav',
        title: 'The menu',
        body: 'Your daily work is here, with a number where something waits. “More tools” holds the rest.',
      },
      {
        target: '.rail-extra .guide-button, .topbar .guide-button',
        title: 'Help on every page',
        body: 'Press this at any time to see the guide of the page you are on.',
      },
    ],
  },
  {
    id: 'login',
    path: '/login',
    steps: [
      {
        target: '.staff-login',
        title: 'Staff sign-in',
        body: 'Use your work email, your password, and the 6 digits from your authenticator app. The digits change every 30 seconds.',
      },
    ],
  },
  ...SECTIONS.map(listGuide),
  ...SECTIONS.filter((s) => s.detail).map(recordGuide),
];
