import type { Guide } from '@digital-ekub/web-kit/guide';

/**
 * The guide to every customer screen. A step whose target is not on the screen (no payment due,
 * not an organizer) is left out, so each person sees only what they have.
 */
export const GUIDES: Guide[] = [
  {
    id: 'home',
    path: '/',
    steps: [
      {
        title: 'Welcome to Digital Ekub',
        body: 'A quick look around. Press Next to go on, or Skip to start right away.',
      },
      {
        target: '.now-panel, .welcome',
        title: 'What to do now',
        body: 'This box answers one question: do you have something to pay? If you do, the amount, the date and the pay button are here.',
      },
      {
        target: '.bar-nav, .tabbar',
        title: 'Getting around',
        body: 'Home, your Ekubs and your payments are always one tap away.',
      },
      {
        target: '.home-ekubs',
        title: 'Your Ekubs',
        body: 'Each card shows the pot, the round you are in and when it is your turn.',
      },
      {
        target: '.setup',
        title: 'Finish setting up',
        body: 'Verify your ID and add the account your pot should go to. Both are needed before you receive money.',
      },
      {
        target: '.bar-bell',
        title: 'Messages',
        body: 'Reminders, payouts and news from your organizers arrive here.',
      },
      {
        target: '.account-button',
        title: 'Your account',
        body: 'Your profile, ID, payout accounts, devices and sign out are in this menu.',
      },
    ],
  },
  {
    id: 'ekubs',
    path: '/ekubs',
    steps: [
      {
        target: '.page-head',
        title: 'All your Ekubs',
        body: 'Every Ekub you belong to. Join another with an invitation code, or create your own once your ID is verified.',
      },
      {
        target: '.toolbar',
        title: 'Show fewer',
        body: 'See all of them, only those you belong to, or only those you organise.',
      },
      {
        target: '.ekub-cards',
        title: 'Open one',
        body: 'Press a card to see its rounds, members, payments and rules.',
      },
    ],
  },
  {
    id: 'ekub-new',
    path: '/ekubs/new',
    steps: [
      {
        target: '.ekub-form > section',
        title: 'Set up your Ekub',
        body: 'Give it a name, choose how much each person pays, how often, and how many people join.',
      },
      {
        target: '.pick-collector',
        title: 'Who collects the money',
        body: 'Members can pay you or each winner directly: that needs a subscription. Or they pay Digital Ekub’s account: then you accept its terms and commission instead.',
      },
      {
        target: '.outlook',
        title: 'See the result',
        body: 'The size of the pot and the last round are worked out here while you type.',
      },
      {
        target: '.ekub-form details.more',
        title: 'More choices',
        body: 'Deadlines, late fees and who can join. The usual choices are already filled in.',
      },
      {
        target: '.ekub-form-end',
        title: 'Nothing is final yet',
        body: 'Saving makes a draft only you can see. You can still change it before you invite people.',
      },
    ],
  },
  {
    id: 'ekub-sheet',
    path: '/ekubs/*/sheet',
    steps: [
      {
        target: '.sheet-now',
        title: 'This round',
        body: 'Who has paid, who is being checked and who has not paid yet, and the money confirmed so far.',
      },
      {
        target: '.sheet-scroll',
        title: 'Every member, every round',
        body: 'A box turns green with a tick once you answer Yes to "Did this money reach you?". Tap a box to see the details.',
      },
      {
        target: '.sheet-tools',
        title: 'Filter and download',
        body: 'Show one round, one member or one status, and download the table for Excel.',
      },
    ],
  },
  {
    id: 'ekub-edit',
    path: '/ekubs/*/edit',
    steps: [
      {
        target: '.ekub-form > section',
        title: 'Change the details',
        body: 'You can change these until members confirm. Once the Ekub runs, you propose a change and the members agree to it.',
      },
      {
        target: '.ekub-form-end',
        title: 'Save',
        body: 'Your changes are kept only after you press save.',
      },
    ],
  },
  {
    id: 'ekub',
    path: '/ekubs/*',
    steps: [
      {
        target: '.pot',
        title: 'The pot and the turn',
        body: 'How much one person takes each round, what you pay, and which round is yours.',
      },
      {
        target: '.ekub-actions',
        title: 'What you can do',
        body: 'Only the actions open to you right now are shown here. The first one is usually the next step.',
      },
      {
        target: '.ekub-main [role="tablist"]',
        title: 'The whole book',
        body: 'Rounds, members, payments, payouts, announcements and the rules everyone agreed to.',
      },
    ],
  },
  {
    id: 'payments',
    path: '/contributions',
    steps: [
      {
        target: '.toolbar',
        title: 'Your payments',
        body: 'What you owe now, what is coming up, and what you have already paid.',
      },
      {
        target: 'main .panel',
        title: 'Pay or see the receipt',
        body: 'Open a payment to pay it. Paid rounds keep their receipt here.',
      },
    ],
  },
  {
    id: 'payment',
    path: '/contributions/*',
    steps: [
      {
        target: '.sun.now, .panel.paid',
        title: 'One payment',
        body: 'The amount and the last day to pay. Pay with mobile money, or record cash or a transfer you already made.',
      },
      {
        target: '.slip',
        title: 'Your receipt',
        body: 'Proof of what you paid. Its number helps us if you ever have a question.',
      },
    ],
  },
  {
    id: 'payout',
    path: '/payouts/*',
    steps: [
      {
        target: '.now-panel',
        title: 'The pot on its way',
        body: 'Who receives it, how much, and what is happening with it now.',
      },
      {
        target: '.happened',
        title: 'Step by step',
        body: 'Every step of this payout, with the time it happened.',
      },
    ],
  },
  {
    id: 'phone-camera',
    path: '/k/*',
    steps: [
      {
        title: 'Photos for your ID check',
        body: 'This page was opened from the code on your computer. The photos you take here go straight to your ID check there.',
      },
      {
        target: '.photo-steps',
        title: 'One photo at a time',
        body: 'Take each photo in good light. When all of them have a tick, press the button at the bottom and go back to the computer.',
      },
    ],
  },
  {
    id: 'certificate-check',
    path: '/verify/*',
    steps: [
      {
        target: '.cert-verdict',
        title: 'Is it genuine?',
        body: 'Green means Digital Ekub issued this certificate and its holder has not withdrawn it. Anything else: do not rely on the paper.',
      },
      {
        target: '.cert-fingerprint',
        title: 'Compare with the paper',
        body: 'The fingerprint printed on a genuine certificate is the same as the one here.',
      },
    ],
  },
  {
    id: 'helping',
    path: '/helping',
    steps: [
      {
        title: 'Help a relative',
        body: 'Pay and follow Ekubs for a parent or relative who has their own account. They agree with a code we send to their phone.',
      },
      {
        target: '.helping-list',
        title: 'Act for them',
        body: 'Press “Act for” to see their Ekubs and pay for them. A bar at the top shows whose account you are in, with the way back.',
      },
    ],
  },
  {
    id: 'referrals',
    path: '/referrals',
    steps: [
      {
        target: '.share-box',
        title: 'Your link',
        body: 'Send it on Telegram, copy it, or let people scan the code. Public Ekubs you share from their page carry it too.',
      },
      {
        target: '.stats',
        title: 'What it earned',
        body: 'People count once their Ekub starts. The credit is taken off your next organizer plan.',
      },
    ],
  },
  {
    id: 'discover',
    path: '/discover',
    steps: [
      {
        target: '.page-head',
        title: 'Find an Ekub',
        body: 'Public Ekubs with open places. You can ask to join, and the organizer decides.',
      },
      {
        target: '.video-strip',
        title: 'Watch how it works',
        body: 'Short videos for each step. Open one when you are not sure what to do next.',
      },
      {
        target: '.ekub-cards',
        title: 'Compare before you ask',
        body: 'Look at what you pay, how often and how many rounds there are. Join only what you can pay every round.',
      },
    ],
  },
  {
    id: 'discover-one',
    path: '/discover/*',
    steps: [
      {
        target: '.pot',
        title: 'What it gives and costs',
        body: 'The pot each round, and what you would pay for every round until the end.',
      },
      {
        target: '#agreement',
        title: 'Read the agreement',
        body: 'Joining means keeping these rules, including paying after you have had your turn.',
      },
      {
        target: '#can-join',
        title: 'Ask to join',
        body: 'We tell you if something is missing, such as your ID. The organizer answers your request.',
      },
    ],
  },
  {
    id: 'videos',
    path: '/videos',
    steps: [
      {
        target: '.video-grid',
        title: 'Every video',
        body: 'What Digital Ekub is, then each step from your account to your payout. Open one to watch it.',
      },
    ],
  },
  {
    id: 'video-one',
    path: '/videos/*',
    steps: [
      {
        target: '.watch-player',
        title: 'Watch it here',
        body: 'Play, pause and turn the sound up or down. It shows the same steps as on your phone.',
      },
      {
        target: '.watch-more',
        title: 'The other videos',
        body: 'Go on to the next step, or pick any other video.',
      },
    ],
  },
  {
    id: 'invitations',
    path: '/invitations',
    steps: [
      {
        target: 'main .panel',
        title: 'Join with a code',
        body: 'Type or paste the code or link the organizer sent you. You see the whole agreement before you say yes.',
      },
    ],
  },
  {
    id: 'notifications',
    path: '/notifications',
    steps: [
      {
        target: '.toolbar',
        title: 'Your messages',
        body: 'Payment reminders, payouts and announcements. Show only the unread ones, or mark them all as read.',
      },
    ],
  },
  {
    id: 'profile',
    path: '/profile',
    steps: [
      {
        target: '#about',
        title: 'About you',
        body: 'Members see your name, never your full phone number.',
      },
      {
        target: '#your-id',
        title: 'Your ID',
        body: 'Send a clear photo of your Fayda national ID. Our staff check it, and you get a message with the answer.',
      },
      {
        target: '#messages',
        title: 'Choose your messages',
        body: 'Decide which reminders you get, and how. Messages that protect your account and money always arrive.',
      },
    ],
  },
  {
    id: 'payout-accounts',
    path: '/payout-accounts',
    steps: [
      {
        target: '[data-guide="accounts"]',
        title: 'Where your pot goes',
        body: 'The accounts you can receive money in. One of them is the main one.',
      },
      {
        target: '[data-guide="add-account"]',
        title: 'Add an account',
        body: 'Pick telebirr, CBE Birr, M-Pesa or your bank by its logo.',
      },
      {
        target: '[data-guide="wallets"]',
        title: 'Mobile money',
        body: 'For telebirr, CBE Birr or M-Pesa, give the phone number of the wallet.',
      },
      {
        target: '[data-guide="banks"]',
        title: 'Bank account',
        body: 'For a bank, give your account number. A CBE account has 13 digits and starts with 1000.',
      },
    ],
  },
  {
    id: 'security',
    path: '/security',
    steps: [
      {
        target: '#sessions',
        title: 'Where you are signed in',
        body: 'If you see a phone or computer you do not know, sign it out here.',
      },
      {
        target: '#devices',
        title: 'Devices you trust',
        body: 'A trusted device signs in with your PIN only. Forget a device you no longer use.',
      },
    ],
  },
  {
    id: 'disputes',
    path: '/disputes',
    steps: [
      {
        target: '.page-head',
        title: 'When something is wrong',
        body: 'A payment that does not show, or money that did not arrive: tell us and our staff look into it.',
      },
      {
        target: 'main .panel',
        title: 'Follow it here',
        body: 'Each dispute shows where it stands. Open it to read answers and add proof.',
      },
    ],
  },
  {
    id: 'dispute',
    path: '/disputes/*',
    steps: [
      {
        target: '.page-head',
        title: 'Your dispute',
        body: 'What it is about and where it stands now.',
      },
      {
        target: '.talk',
        title: 'The conversation',
        body: 'What you told us and what we answered, in order.',
      },
      {
        target: '.page-actions',
        title: 'Answer or add proof',
        body: 'Write a message, or add a photo of a receipt or a screenshot of the transfer. It helps us decide faster.',
      },
    ],
  },
  {
    id: 'organizer',
    path: '/organizer',
    steps: [
      {
        target: '.page-head',
        title: 'The Ekubs you run',
        body: 'Every Ekub you organise, on one page.',
      },
      {
        target: '.panel.run',
        title: 'How each one is doing',
        body: 'Who has paid this round and how much is still missing. Open it for names and reports.',
      },
    ],
  },
  {
    id: 'organizer-one',
    path: '/organizer/*',
    steps: [
      {
        target: '#owes',
        title: 'Who still owes',
        body: 'The members who have not paid yet, with the amount and how late they are.',
      },
      {
        target: '#activity',
        title: 'What happened',
        body: 'A record of payments, payouts and changes in this Ekub.',
      },
      {
        target: '#reports',
        title: 'Reports',
        body: 'Make a file of the payments or members to keep or print.',
      },
    ],
  },
  {
    id: 'subscription',
    path: '/subscription',
    steps: [
      {
        target: '.panel.plan',
        title: 'Your plan',
        body: 'How many Ekubs you can run at a time, and how many members each can have.',
      },
      {
        target: 'h2.part',
        title: 'Other plans',
        body: 'For people who organise more or larger Ekubs.',
      },
    ],
  },
  {
    id: 'login',
    path: '/login',
    steps: [
      {
        target: '.auth-card',
        title: 'Sign in',
        body: 'Use your Ethiopian phone number and your PIN. On a new device we also send a code by SMS.',
      },
      {
        target: '.auth-links',
        title: 'New here, or forgot your PIN?',
        body: 'Create an account or set a new PIN from here. Never tell anyone your PIN or a code, not even us.',
      },
    ],
  },
  {
    id: 'register',
    path: '/register',
    steps: [
      {
        target: '.auth-card',
        title: 'Create your account',
        body: 'It takes about two minutes: your phone number, the code we send by SMS, then your name and a PIN.',
      },
    ],
  },
  {
    id: 'reset-pin',
    path: '/reset-pin',
    steps: [
      {
        target: '.auth-card',
        title: 'Set a new PIN',
        body: 'We send a code to your phone. After you choose a new PIN, every other device is signed out.',
      },
    ],
  },
];
