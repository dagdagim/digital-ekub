import '../l10n/app_localizations.dart';
import 'format.dart';

/// API codes in the customer's words. A code the app does not know reads as itself, tidied.

String levelName(AppLocalizations l, String code) => switch (code) {
  'L0_PHONE' => l.levelPhone,
  'L1_BASIC' => l.levelBasic,
  'L2_VERIFIED' => l.levelFull,
  _ => humanize(code),
};

String docTypeName(AppLocalizations l, String code) => switch (code) {
  'FAYDA_NATIONAL_ID' => l.docFayda,
  'KEBELE_ID' => l.docKebele,
  'PASSPORT' => l.docPassport,
  'DRIVING_LICENSE' => l.docDriving,
  'SELFIE' => l.docSelfie,
  _ => humanize(code),
};

String frequencyName(AppLocalizations l, String code) => switch (code) {
  'DAILY' => l.freqDaily,
  'WEEKLY' => l.freqWeekly,
  'BIWEEKLY' => l.freqBiweekly,
  'MONTHLY' => l.freqMonthly,
  _ => humanize(code),
};

String roleName(AppLocalizations l, String code) => switch (code) {
  'ORGANIZER' => l.roleOrganizer,
  'GROUP_ADMIN' => l.roleAdmin,
  'MEMBER' => l.roleMember,
  _ => humanize(code),
};

const disputeTopics = [
  'PAYMENT_NOT_RECORDED',
  'INCORRECT_AMOUNT',
  'PAYOUT_NOT_RECEIVED',
  'UNAUTHORISED_TRANSACTION',
  'ORGANIZER_MISCONDUCT',
  'MEMBER_DEFAULT',
  'REFUND_REQUEST',
  'ACCOUNT_ACCESS',
  'OTHER',
];

String disputeTopic(AppLocalizations l, String code) => switch (code) {
  'PAYMENT_NOT_RECORDED' => l.topicNotRecorded,
  'INCORRECT_AMOUNT' => l.topicAmount,
  'PAYOUT_NOT_RECEIVED' => l.topicPayout,
  'UNAUTHORISED_TRANSACTION' => l.topicUnauthorised,
  'ORGANIZER_MISCONDUCT' => l.topicOrganizer,
  'MEMBER_DEFAULT' => l.topicMemberDefault,
  'REFUND_REQUEST' => l.topicRefund,
  'ACCOUNT_ACCESS' => l.topicAccess,
  _ => l.topicOther,
};

/// Off-platform payment and hand-over methods.
String methodName(AppLocalizations l, String code) => switch (code) {
  'CASH' => l.methodCash,
  'BANK_TRANSFER' => l.methodBank,
  'MOBILE_MONEY_P2P' => l.methodMobileMoney,
  _ => l.methodOther,
};
