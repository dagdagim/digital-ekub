// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get appTitle => 'Digital Ekub';

  @override
  String get signIn => 'Sign in';

  @override
  String get createAccount => 'Create an account';

  @override
  String get resetPin => 'Reset your PIN';

  @override
  String get forgotPin => 'Forgot your PIN?';

  @override
  String get phoneLabel => 'Phone number';

  @override
  String get phoneHint => '09xx xxx xxx';

  @override
  String get pinLabel => 'PIN';

  @override
  String get newPinLabel => 'Choose a 6-digit PIN';

  @override
  String get confirmPinLabel => 'Repeat the PIN';

  @override
  String get otpLabel => 'SMS code';

  @override
  String get otpSent => 'We sent a 6-digit code by SMS.';

  @override
  String get newDeviceOtp => 'This phone is new to your account. Enter the code we sent by SMS.';

  @override
  String get verify => 'Verify';

  @override
  String get continueLabel => 'Continue';

  @override
  String get savePin => 'Save PIN';

  @override
  String get acceptTerms => 'I accept the terms of service and the privacy notice';

  @override
  String get language => 'Language';

  @override
  String get pinChanged => 'Your PIN was changed. Sign in with the new PIN.';

  @override
  String get sessionEnded => 'You were signed out. Please sign in again.';

  @override
  String get invalidPhone => 'Enter an Ethiopian mobile number, for example 0911 234 567.';

  @override
  String get invalidPin => 'Enter 6 digits.';

  @override
  String get pinsDiffer => 'The two PINs are different.';

  @override
  String get invalidOtp => 'Enter the 6-digit code.';

  @override
  String get mustAcceptTerms => 'Accept the terms to continue.';

  @override
  String get navHome => 'Home';

  @override
  String get navEkubs => 'Ekubs';

  @override
  String get navInbox => 'Inbox';

  @override
  String get navProfile => 'Profile';

  @override
  String get retry => 'Try again';

  @override
  String get cancel => 'Cancel';

  @override
  String get confirm => 'Confirm';

  @override
  String get save => 'Save';

  @override
  String get close => 'Close';

  @override
  String get send => 'Send';

  @override
  String get seeAll => 'See all';

  @override
  String get emptyList => 'Nothing here yet.';

  @override
  String get offlineBanner => 'You\'re offline. Showing saved information.';

  @override
  String get signOut => 'Sign out';

  @override
  String get signOutEverywhere => 'Sign out on all devices';

  @override
  String get noteLabel => 'Note (optional)';

  @override
  String get dateLabel => 'Date';

  @override
  String get statusLabel => 'Status';

  @override
  String homeGreeting(String name) {
    return 'Selam, $name';
  }

  @override
  String get homeGreetingNoName => 'Selam';

  @override
  String get overdue => 'Overdue';

  @override
  String get dueNow => 'Due now';

  @override
  String get toConfirm => 'Payments to confirm';

  @override
  String get toConfirmHint =>
      'A member recorded a payment made outside the app. Confirm it only if you received the money.';

  @override
  String get myEkubs => 'My Ekubs';

  @override
  String get ekubsTitle => 'My Ekubs';

  @override
  String get joinWithCode => 'Join with an invitation';

  @override
  String organizedBy(String name) {
    return 'Organised by $name';
  }

  @override
  String membersCount(num count) {
    String _temp0 = intl.Intl.pluralLogic(count, locale: localeName, other: '$count members', one: '1 member');
    return '$_temp0';
  }

  @override
  String roundNumber(String number) {
    return 'Round $number';
  }

  @override
  String get payNow => 'Pay';

  @override
  String get nothingToPay => 'Nothing to pay right now';

  @override
  String trackNow(String number, String total) {
    return 'Round $number of $total';
  }

  @override
  String trackRounds(String total) {
    return '$total rounds';
  }

  @override
  String trackMine(String number) {
    return 'Your turn is round $number';
  }

  @override
  String get payoutPerRound => 'Payout per round';

  @override
  String get myPosition => 'My turn';

  @override
  String get rounds => 'Rounds';

  @override
  String get members => 'Members';

  @override
  String get payments => 'Payments';

  @override
  String get announcements => 'Announcements';

  @override
  String get rules => 'Rules';

  @override
  String get recipient => 'Recipient';

  @override
  String get collected => 'Collected';

  @override
  String get actionConfirm => 'Confirm membership';

  @override
  String get actionExit => 'Leave this Ekub';

  @override
  String get actionInvite => 'Invite members';

  @override
  String get actionSubmit => 'Submit for review';

  @override
  String get actionActivate => 'Start the Ekub';

  @override
  String get actionPostAnnouncement => 'Post an announcement';

  @override
  String get actionCancel => 'Cancel the Ekub';

  @override
  String get moreOnWeb => 'Rules, positions and other settings are managed in the web app.';

  @override
  String get confirmMembershipHint => 'By confirming you agree to this Ekub\'s rules as shown.';

  @override
  String get exitHint => 'You can leave only while the Ekub has not started.';

  @override
  String invitationCreated(String code) {
    return 'Share this invitation: $code';
  }

  @override
  String get announcementTitle => 'Title';

  @override
  String get announcementBody => 'Message';

  @override
  String contributionTitle(String number) {
    return 'Round $number contribution';
  }

  @override
  String get contributionsTitle => 'Contributions';

  @override
  String get amountDue => 'Amount due';

  @override
  String get lateFee => 'Late fee';

  @override
  String get totalDue => 'Total due';

  @override
  String get dueAt => 'Due';

  @override
  String get graceEndsAt => 'Grace period ends';

  @override
  String payWith(String provider) {
    return 'Pay with $provider';
  }

  @override
  String get payerAccount => 'Paying account (phone number)';

  @override
  String get recordOffPlatform => 'I paid outside the app';

  @override
  String get offPlatformHint =>
      'This Ekub collects money outside the app. Pay the collector as agreed, then record it here; the recipient or organiser confirms it.';

  @override
  String get paidAt => 'Paid on';

  @override
  String get methodLabel => 'How you paid';

  @override
  String get methodCash => 'Cash';

  @override
  String get methodBank => 'Bank transfer';

  @override
  String get methodMobileMoney => 'Mobile money';

  @override
  String get referenceLabel => 'Reference (optional)';

  @override
  String get paymentStarted => 'Payment started. Finish it in the payment app; this page updates when it settles.';

  @override
  String get paymentRecorded => 'Recorded. It counts once it is confirmed.';

  @override
  String get receipt => 'Receipt';

  @override
  String get receiptNumber => 'Receipt number';

  @override
  String get confirmReceived => 'I received it';

  @override
  String get denyReceived => 'I did not receive it';

  @override
  String payoutTitle(String number) {
    return 'Round $number payout';
  }

  @override
  String get confirmPayout => 'I received the payout';

  @override
  String get reportPayoutMissing => 'I did not receive it';

  @override
  String get receivedAmount => 'Amount received';

  @override
  String get inboxTitle => 'Inbox';

  @override
  String get markAllRead => 'Mark all as read';

  @override
  String get joinTitle => 'Join with an invitation';

  @override
  String get invitationCode => 'Invitation code or link';

  @override
  String get preview => 'Preview';

  @override
  String get acceptAndJoin => 'Accept and join';

  @override
  String get agreementTitle => 'The agreement';

  @override
  String get capacityLeft => 'Places left';

  @override
  String get profileTitle => 'Profile';

  @override
  String kycLevel(String level) {
    return 'Verification level $level';
  }

  @override
  String get sessions => 'Signed-in sessions';

  @override
  String get devices => 'Trusted devices';

  @override
  String get thisDevice => 'This device';

  @override
  String get endSession => 'End';

  @override
  String get forgetDevice => 'Forget';

  @override
  String get payoutAccounts => 'Payout accounts';

  @override
  String get organizerDashboard => 'Organiser dashboard';

  @override
  String get outstanding => 'Outstanding payments';

  @override
  String get reportsOnWeb => 'Reports and detailed organiser tools are in the web app.';

  @override
  String get stepUpTitle => 'Confirm it\'s you';

  @override
  String get stepUpHint => 'Enter your PIN to continue.';

  @override
  String get errorOffline =>
      'Couldn\'t reach Digital Ekub. Check your connection. Trying again is safe: nothing is done twice.';

  @override
  String get errorTimeout => 'Digital Ekub took too long to answer. Trying again is safe: nothing is done twice.';

  @override
  String get errorUnknown => 'Something went wrong. Please try again.';

  @override
  String get errorInvalidCredentials => 'Wrong phone number or PIN.';

  @override
  String get errorAccountLocked => 'Too many wrong attempts. Your account is locked for a while.';

  @override
  String get errorAccountSuspended => 'This account is suspended. Contact support.';

  @override
  String get errorOtpInvalid => 'That code is not right.';

  @override
  String get errorOtpExpired => 'That code has expired. Request a new one.';

  @override
  String get errorOtpAttempts => 'Too many wrong codes. Request a new one.';

  @override
  String get errorOtpResend => 'Wait a moment before asking for another code.';

  @override
  String get errorPhoneRegistered => 'This phone number already has an account. Sign in instead.';

  @override
  String get errorWeakPin => 'That PIN is too easy to guess. Avoid repeated or sequential digits.';

  @override
  String get errorInvalidPhone => 'That phone number is not valid.';

  @override
  String get errorRateLimited => 'Too many attempts. Wait a few minutes and try again.';

  @override
  String get errorStepExpired => 'This step expired. Please start again.';

  @override
  String get errorSessionRevoked => 'You were signed out. Please sign in again.';

  @override
  String get errorKycLevel => 'Verify your identity to a higher level first.';

  @override
  String get errorGroupFull => 'This Ekub is full.';

  @override
  String get errorAlreadyMember => 'You are already a member of this Ekub.';

  @override
  String get errorInvitationNotFound => 'That invitation was not found.';

  @override
  String get errorInvitationExpired => 'That invitation has expired. Ask the organiser for a new one.';

  @override
  String get errorAgreementChanged => 'The rules changed since you opened them. Review them again.';

  @override
  String get errorAlreadySettled => 'This contribution is already paid.';

  @override
  String get errorPaymentInProgress => 'A payment for this is already in progress.';

  @override
  String get errorProviderUnavailable => 'That payment service is not available right now. Try again later.';

  @override
  String get errorExitNotAllowed => 'This Ekub\'s rules do not allow leaving now.';

  @override
  String get errorUnavailable => 'Digital Ekub is busy. Try again in a moment.';

  @override
  String get errorValidation => 'Check the highlighted fields.';

  @override
  String get errorNotFound => 'This was not found. It may have been removed.';

  @override
  String get errorForbidden => 'You can\'t do this.';

  @override
  String get errorInProgress => 'This is already being processed. Check again in a moment.';

  @override
  String get errorPayoutsPaused => 'Payouts are paused for now. Your money is safe.';

  @override
  String get errorAttestationClosed => 'This payment can no longer be confirmed here.';

  @override
  String get ruleFrequency => 'How often';

  @override
  String get ruleMaxMembers => 'Members';

  @override
  String get ruleStart => 'Starts';

  @override
  String get ruleGrace => 'Grace period';

  @override
  String ruleGraceHours(String hours) {
    return '$hours hours';
  }

  @override
  String get rulePayoutOrder => 'Payout order';

  @override
  String get ruleCollector => 'Collected by';

  @override
  String get ruleShortfall => 'If a round is short';

  @override
  String get ruleMinKyc => 'Minimum verification';

  @override
  String get onboardSkip => 'Skip';

  @override
  String get onboardNext => 'Next';

  @override
  String get onboardHaveAccount => 'I already have an account';

  @override
  String onboardStep(String number, String total) {
    return 'Page $number of $total';
  }

  @override
  String get onboardCircleTitle => 'Save together, with people you trust';

  @override
  String get onboardCircleBody =>
      'An Ekub is a circle of members who each put in the same amount every round. The rules are agreed once, and everyone sees them.';

  @override
  String get onboardRecordTitle => 'Every payment, on the record';

  @override
  String get onboardRecordBody =>
      'Pay, then add your receipt. The collector confirms it, and the group can see who has paid this round.';

  @override
  String get onboardPotTitle => 'Everyone receives the pot once';

  @override
  String get onboardPotBody => 'One member each round, in the order the group agreed. No draws and no surprises.';
}
