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
  String get confirmMembershipHint => 'By confirming you agree to this Ekub\'s rules as shown.';

  @override
  String get exitHint => 'You can leave only while the Ekub has not started.';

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
  String get onboardPotBody =>
      'One member each round, in the order the group agreed or by an open draw that anyone can check.';

  @override
  String get guideLoginTitle => 'Sign in with your phone';

  @override
  String get guideLoginBody => 'Enter the phone number you registered with and your 6-digit PIN.';

  @override
  String get guideLoginNewPhoneTitle => 'A new phone gets a code';

  @override
  String get guideLoginNewPhoneBody =>
      'The first time you sign in on a phone, we send a code by SMS to make sure it is you.';

  @override
  String get guideLoginForgotTitle => 'Forgot your PIN?';

  @override
  String get guideLoginForgotBody => 'Use the link below the button. We send a code by SMS and you choose a new PIN.';

  @override
  String get guideRegisterTitle => 'Start with your phone number';

  @override
  String get guideRegisterBody => 'We send a code by SMS to check the number is yours. It takes three short steps.';

  @override
  String get guideRegisterPinTitle => 'Then choose a PIN';

  @override
  String get guideRegisterPinBody => 'Six digits that only you know. You use it to sign in and to confirm payments.';

  @override
  String get guideResetTitle => 'Choose a new PIN';

  @override
  String get guideResetBody =>
      'Enter your phone number. After the SMS code you choose a new PIN; your Ekubs and money stay as they are.';

  @override
  String get guidePayTitle => 'What you owe';

  @override
  String get guidePayBody =>
      'The amount for this round and when it is due. A late fee is added only after the extra time ends.';

  @override
  String get guidePayHowTitle => 'Pay your way';

  @override
  String get guidePayHowBody =>
      'Choose your wallet by its logo and enter its phone number. Then approve the payment in that wallet\'s app.';

  @override
  String get guidePayReceiptTitle => 'Your receipt';

  @override
  String get guidePayReceiptBody =>
      'Once the payment is confirmed, a receipt appears here. Trying again is safe: nothing is paid twice.';

  @override
  String get reportProblem => 'Report a problem';

  @override
  String get payWithWhich => 'Pay with';

  @override
  String feeNote(String fee) {
    return 'A service fee of $fee is added.';
  }

  @override
  String get openPaymentPage => 'Open the payment page';

  @override
  String get guidePaymentsTitle => 'All your payments';

  @override
  String get guidePaymentsBody => 'Choose what to see: due now, late, being processed or already paid.';

  @override
  String get guidePaymentsRowTitle => 'Open one to pay';

  @override
  String get guidePaymentsRowBody => 'Each row is one round of one Ekub. Tap it to pay or to see the receipt.';

  @override
  String get processing => 'Processing';

  @override
  String get paidWord => 'Paid';

  @override
  String get all => 'All';

  @override
  String get paymentsNone => 'Nothing here.';

  @override
  String get guideDiscoverTitle => 'Find an Ekub';

  @override
  String get guideDiscoverBody =>
      'Search by name, or choose how often you want to pay. Verified organisers have a blue tick.';

  @override
  String get guideDiscoverCardTitle => 'Compare at a glance';

  @override
  String get guideDiscoverCardBody =>
      'What you pay, the pot in yellow, places left and the start date. Tap one for the full rules.';

  @override
  String get discoverTitle => 'Find an Ekub';

  @override
  String get discoverSearch => 'Search by name';

  @override
  String get discoverVerified => 'Verified organiser';

  @override
  String get myRequests => 'Your requests';

  @override
  String get requestWaiting => 'Waiting for the organiser';

  @override
  String requestWaitlist(String number) {
    return 'On the waiting list, number $number';
  }

  @override
  String get requestWithdrawn => 'Request withdrawn.';

  @override
  String get requestWithdraw => 'Withdraw';

  @override
  String get discoverOpen => 'Open to join';

  @override
  String get discoverNone => 'No Ekub matches';

  @override
  String get discoverNoneBody => 'Try another name or remove a filter.';

  @override
  String get youPay => 'You pay';

  @override
  String get potLabel => 'The pot';

  @override
  String placesLeft(String left, String total) {
    return '$left of $total places left';
  }

  @override
  String startsOn(String date) {
    return 'Starts $date';
  }

  @override
  String get guideJoinPotTitle => 'What you get';

  @override
  String get guideJoinPotBody => 'The pot you receive on your turn, and what you pay each round.';

  @override
  String get guideJoinRulesTitle => 'The rules';

  @override
  String get guideJoinRulesBody => 'Read them, and the agreement. Asking to join means you accept them.';

  @override
  String get guideJoinCheckTitle => 'Can you join?';

  @override
  String get guideJoinCheckBody =>
      'We check each requirement for you. If all are ticked, you can ask to join; the organiser answers.';

  @override
  String get canIJoin => 'Can you join?';

  @override
  String get askToJoin => 'Ask to join';

  @override
  String get verifyId => 'Check my ID';

  @override
  String get applyHint => 'The organiser sees your name, your ID level and how many Ekubs you have finished.';

  @override
  String get applyMessage => 'A note to the organiser';

  @override
  String get optional => 'optional';

  @override
  String get applySent => 'Request sent. The organiser will answer.';

  @override
  String get orderJoin => 'In the order members joined';

  @override
  String get orderMine => 'The organiser sets the order';

  @override
  String get orderAgreed => 'Agreed by the members';

  @override
  String get collectTurn => 'Paid straight to whoever\'s turn it is';

  @override
  String get collectOrganizer => 'Collected by the organiser';

  @override
  String get shortWait => 'The pot waits until everyone has paid';

  @override
  String get shortPart => 'What came in is paid, if members agree';

  @override
  String get shortCover => 'The organiser covers the gap';

  @override
  String get guideDisputesTitle => 'Problems, handled fairly';

  @override
  String get guideDisputesBody =>
      'If a payment, a pot or an Ekub went wrong, report it here. Our team looks into every case.';

  @override
  String get guideDisputesNewTitle => 'Report a problem';

  @override
  String get guideDisputesNewBody => 'Say what happened and add a photo, like an SMS or a receipt. We reply here.';

  @override
  String get disputesTitle => 'Problems';

  @override
  String get disputeNew => 'Report a problem';

  @override
  String get disputesIntro => 'Something wrong with a payment, a pot or an Ekub? Tell us and we will look into it.';

  @override
  String get disputesNone => 'No problems reported';

  @override
  String get disputesNoneBody => 'If something goes wrong, report it here.';

  @override
  String get disputeByYou => 'Reported by you';

  @override
  String get disputeAboutYou => 'About you';

  @override
  String atLeastChars(int count) {
    return 'Write at least $count characters.';
  }

  @override
  String get disputeSent => 'Sent. We will reply here.';

  @override
  String get disputeWhat => 'What is it about?';

  @override
  String get disputeWhichEkub => 'Which Ekub?';

  @override
  String get disputeNoEkub => 'Not about one Ekub';

  @override
  String get disputeTell => 'What happened?';

  @override
  String get disputeTellHint => 'Dates, amounts and names help us most.';

  @override
  String get disputePhoto => 'A photo';

  @override
  String get disputePhotoHint => 'Like a payment SMS or a receipt.';

  @override
  String get saving => 'Saving…';

  @override
  String get guideDisputeTalkTitle => 'The conversation';

  @override
  String get guideDisputeTalkBody =>
      'Your messages are on the right, ours on the left. Our decision shows at the top in green.';

  @override
  String get guideDisputeActTitle => 'Add to it';

  @override
  String get guideDisputeActBody => 'Write a message or add a file at any time until the case is closed.';

  @override
  String disputeAnswerBy(String date) {
    return 'We aim to answer by $date';
  }

  @override
  String get disputeDecision => 'Our decision';

  @override
  String get you => 'You';

  @override
  String get otherSide => 'Digital Ekub';

  @override
  String get disputeFiles => 'Files';

  @override
  String get fileYours => 'Added by you';

  @override
  String get fileTheirs => 'Added by others';

  @override
  String get disputeWrite => 'Write';

  @override
  String get disputeAddFile => 'Add a file';

  @override
  String get disputeWithdraw => 'Withdraw';

  @override
  String get message => 'Message';

  @override
  String get sent => 'Sent.';

  @override
  String get disputeWithdrawHint => 'We close the case and stop looking into it. You can report it again later.';

  @override
  String get fileWhat => 'What is this file?';

  @override
  String get disputeAddToCase => 'Add to the case';

  @override
  String get confirmedPlace => 'Your place is confirmed.';

  @override
  String get activateHint =>
      'The first round starts and members can pay. The rules can no longer be changed without a vote.';

  @override
  String get activated => 'The Ekub has started.';

  @override
  String get actionOpen => 'Open for joining';

  @override
  String get openHint => 'Members you invite can then join. You can still change the rules until it starts.';

  @override
  String get submitHint => 'It is listed for others to find and ask to join.';

  @override
  String get submitted => 'Done. Members can now join.';

  @override
  String get left => 'You left the Ekub.';

  @override
  String get cancelHint => 'The Ekub ends for everyone. Members are told why.';

  @override
  String get reason => 'Reason';

  @override
  String get cancelled => 'The Ekub was cancelled.';

  @override
  String get announceHint => 'Every member gets it in their messages.';

  @override
  String get invitationReady => 'Invitation ready';

  @override
  String get invitationShare => 'Send this code or link to the people you invite.';

  @override
  String get copied => 'Copied.';

  @override
  String get copy => 'Copy';

  @override
  String get inviteCode => 'A code to share';

  @override
  String get inviteCodeBody => 'Anyone with the code can join, up to the number you choose.';

  @override
  String get invitePhone => 'One person by phone';

  @override
  String get invitePhoneBody => 'Only the person with this number can use it. They get an SMS.';

  @override
  String get inviteCreate => 'Create invitation';

  @override
  String get actionPositions => 'Set the payout order';

  @override
  String get positionsJoinHint => 'Members are given turns in the order they joined.';

  @override
  String get positionsJoin => 'Use the join order';

  @override
  String get positionsSet => 'Payout order saved.';

  @override
  String get choose => 'Choose';

  @override
  String get positionsTwice => 'Each turn can go to only one member.';

  @override
  String get positionsSave => 'Save order';

  @override
  String get proposeNothing => 'Change at least one value.';

  @override
  String get proposeSent => 'Proposal sent. Members can now vote.';

  @override
  String get actionProposeRule => 'Propose a rule change';

  @override
  String get proposeHint => 'The change applies only if enough members accept it.';

  @override
  String get eachPays => 'Each member pays';

  @override
  String get birr => 'birr';

  @override
  String get extraTime => 'Extra time';

  @override
  String get hoursUnit => 'hours';

  @override
  String get potAfter => 'Pot paid after';

  @override
  String get daysUnit => 'days';

  @override
  String get whoMustAgree => 'Who must agree';

  @override
  String get consentAll => 'Every member';

  @override
  String get consentMost => 'Two thirds of members';

  @override
  String get proposeSend => 'Send for a vote';

  @override
  String roleChanged(String name, String role) {
    return '$name is now $role.';
  }

  @override
  String removeMemberTitle(String name) {
    return 'Remove $name?';
  }

  @override
  String get removeMemberHint => 'They leave the Ekub and are told by message.';

  @override
  String get removeMember => 'Remove';

  @override
  String get memberRemoved => 'Member removed.';

  @override
  String requestAccepted(String name) {
    return '$name can now join.';
  }

  @override
  String get declineRequest => 'Decline this request?';

  @override
  String get decline => 'Decline';

  @override
  String get requestDeclined => 'Request declined.';

  @override
  String get guideFormPotTitle => 'See it add up';

  @override
  String get guideFormPotBody => 'As you answer, this shows the pot each round and when the first and last rounds are.';

  @override
  String get guideFormBasicsTitle => 'The main questions';

  @override
  String get guideFormBasicsBody =>
      'A name, how much each member pays, how many members, and how often. That is most of it.';

  @override
  String get guideFormMoreTitle => 'More settings';

  @override
  String get guideFormMoreBody =>
      'Deadlines, late fees and the payout order already have answers that suit most Ekubs. Open this to change them.';

  @override
  String get guideFormAgreementTitle => 'The agreement';

  @override
  String get guideFormAgreementBody =>
      'Written for you from your answers. Every member reads and accepts exactly this text. You can change it.';

  @override
  String get ekubEditTitle => 'Edit Ekub';

  @override
  String get ekubNewTitle => 'New Ekub';

  @override
  String get errName => 'Give it a name of at least 3 letters.';

  @override
  String get errAmount => 'Enter an amount in birr, like 500.';

  @override
  String get errMembers => 'Enter a number from 2 to 500.';

  @override
  String get errStartDate => 'Choose a date from tomorrow on.';

  @override
  String get errTime => 'Choose a time.';

  @override
  String get errDailySameDay => 'For a daily Ekub, payment is due the same day.';

  @override
  String errDaysRange(String max) {
    return 'Between 0 and $max days.';
  }

  @override
  String errRange(String min, String max) {
    return 'Between $min and $max.';
  }

  @override
  String get errPercent => 'A percentage between 0 and 100.';

  @override
  String get errMinAge => 'An age between 18 and 100.';

  @override
  String get errAgreement => 'Write at least 50 characters, so everyone agrees to the same thing.';

  @override
  String get errCheckFields => 'Please check the fields marked in red.';

  @override
  String get saved => 'Saved.';

  @override
  String get ekubCreated => 'Your Ekub is ready. Now invite members.';

  @override
  String get errPlanLimit => 'Your plan does not allow this. Choose a bigger plan in your profile.';

  @override
  String get errOutOfRange => 'This value is outside what is allowed.';

  @override
  String get errCheckThis => 'Please check this.';

  @override
  String get firstPaymentDue => 'First payment due';

  @override
  String get lastRoundStarts => 'Last round starts';

  @override
  String get formBasics => 'The basics';

  @override
  String get ekubName => 'Name';

  @override
  String get ekubNameHint => 'Like \"Merkato traders\" or \"Family Ekub\"';

  @override
  String get ekubPurpose => 'What it is for';

  @override
  String get whoCanFind => 'Who can join';

  @override
  String get visPrivate => 'Only people I invite';

  @override
  String get visPrivateBody => 'Members join with your invitation code.';

  @override
  String get visPublic => 'Anyone can ask';

  @override
  String get visPublicBody => 'Listed in Find an Ekub. You accept each request. Needs a full ID check.';

  @override
  String get formMoney => 'Money and time';

  @override
  String get memberCount => 'Members';

  @override
  String get memberCountHint => 'Also the number of rounds';

  @override
  String get firstRoundStarts => 'First round starts';

  @override
  String get payBefore => 'Pay before';

  @override
  String get whoCollects => 'Where the money goes';

  @override
  String get collectTurnBody => 'Members pay the person whose turn it is. Nobody holds the money.';

  @override
  String get collectOrganizerBody => 'Members pay you, and you hand over the pot.';

  @override
  String get formMore => 'More settings';

  @override
  String get formMoreHint => 'Deadlines, late fees, payout order';

  @override
  String get daysToPay => 'Days to pay';

  @override
  String get unpaidAfter => 'Counted as unpaid after';

  @override
  String get orderJoinBody => 'First to join, first to receive.';

  @override
  String get orderMineBody => 'You choose who receives in which round.';

  @override
  String get orderAgreedBody => 'Members agree the order together.';

  @override
  String get ifUnpaid => 'If someone has not paid';

  @override
  String get shortWaitBody => 'The pot is paid only when everyone has paid. Safest.';

  @override
  String get shortPartBody => 'The receiver gets what came in, if members agree.';

  @override
  String get shortCoverBody => 'You pay the missing part and collect it later.';

  @override
  String get feeNone => 'None';

  @override
  String get feeFixed => 'Fixed';

  @override
  String get feePercent => 'Percent';

  @override
  String get feeAmount => 'Late fee';

  @override
  String get levelBasic => 'Basic ID check';

  @override
  String get levelFull => 'Full ID check';

  @override
  String get minAge => 'Minimum age';

  @override
  String get yearsUnit => 'years';

  @override
  String get approveEach => 'I approve each member before they join';

  @override
  String get whatAppDoes => 'What the app does';

  @override
  String get modeTracking => 'Keeps the record';

  @override
  String get modeTrackingBody => 'Money moves between you as usual. The app records who paid and who received.';

  @override
  String get modeCollect => 'Collects and pays out';

  @override
  String get modeCollectBody => 'Members pay through the app and the pot is sent to the receiver\'s account.';

  @override
  String get agreementEmpty => 'Fill in the amount and members, and the agreement is written for you.';

  @override
  String get agreementOwn => 'You wrote this yourself.';

  @override
  String get agreementAuto => 'Written from your answers. It updates as you change them.';

  @override
  String get agreementRewrite => 'Write it again from my answers';

  @override
  String get rulesLocked => 'The Ekub has started, so these rules change only by a members\' vote.';

  @override
  String get couldNotSave => 'Could not save';

  @override
  String get ekubCreateHint => 'You can change everything until the Ekub starts.';

  @override
  String get guideEkubPotTitle => 'The pot';

  @override
  String get guideEkubPotBody =>
      'What one member receives each round. The boxes are the rounds: ticked ones are paid out, the white one is now, the ringed one is your turn.';

  @override
  String get guideEkubActionsTitle => 'Your next step';

  @override
  String get guideEkubActionsBody =>
      'When something is waiting for you, like confirming your place or inviting members, its button shows here.';

  @override
  String get guideEkubTabsTitle => 'Everything about this Ekub';

  @override
  String get guideEkubTabsBody =>
      'Swipe between rounds, your payments, members, announcements and the rules everyone agreed to.';

  @override
  String get guideEkubMoreTitle => 'More';

  @override
  String get guideEkubMoreBody =>
      'Editing, the payout order, announcements, leaving and reporting a problem are in this menu.';

  @override
  String get actionEdit => 'Edit details';

  @override
  String get organizerTools => 'Reports and who owes';

  @override
  String get more => 'More';

  @override
  String get confirmNeeded => 'Read the agreement and confirm your place.';

  @override
  String get roundsNone => 'No rounds yet';

  @override
  String get roundsNoneBody => 'Rounds appear when the Ekub starts.';

  @override
  String get myPayments => 'My payments';

  @override
  String get payoutsTitle => 'Pots paid out';

  @override
  String get memberNotConfirmed => 'Not confirmed yet';

  @override
  String get makeMember => 'Make member';

  @override
  String get makeAdmin => 'Make helper';

  @override
  String get joinRequests => 'Join requests';

  @override
  String get joinRequestsNone => 'No requests waiting.';

  @override
  String ekubsFinished(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count Ekubs finished',
      one: '1 Ekub finished',
      zero: 'No Ekubs finished',
    );
    return '$_temp0';
  }

  @override
  String get accept => 'Accept';

  @override
  String get invitationsOpen => 'Open invitations';

  @override
  String get invitationCodeLabel => 'Code';

  @override
  String invitationUses(String used, String max) {
    return 'Used $used of $max';
  }

  @override
  String expiresOn(String date) {
    return 'ends $date';
  }

  @override
  String get invitationRevoked => 'Invitation withdrawn.';

  @override
  String get withdraw => 'Withdraw';

  @override
  String get announcementsNone => 'No announcements yet.';

  @override
  String get ruleChanges => 'Proposed changes';

  @override
  String get ruleChanged => 'Change';

  @override
  String get votes => 'Votes';

  @override
  String votesTally(String accepted, String rejected, String eligible) {
    return '$accepted yes · $rejected no · of $eligible';
  }

  @override
  String get expiresAt => 'Vote ends';

  @override
  String get yourVote => 'Your vote';

  @override
  String get voteSaved => 'Your vote is saved.';

  @override
  String get guideEkubsStartTitle => 'Three ways to start';

  @override
  String get guideEkubsStartBody =>
      'Create your own Ekub, join one with an invitation code, or find a public Ekub to ask to join.';

  @override
  String get guideEkubsListTitle => 'Your Ekubs';

  @override
  String get guideEkubsListBody => 'Each one shows its state, its members and how much each member pays.';

  @override
  String get ekubCreate => 'Create';

  @override
  String get joinShort => 'Join';

  @override
  String get organizeLockedBody => 'To create an Ekub, first check your ID. It takes a few minutes.';

  @override
  String get ekubsNone => 'No Ekubs yet';

  @override
  String get ekubsNoneBody => 'Create one, join with a code or find one to ask to join.';

  @override
  String get guideRoundTitle => 'This round';

  @override
  String get guideRoundBody => 'Who receives the pot, how much has come in, and the deadline.';

  @override
  String get guideRoundPaidTitle => 'Who has paid';

  @override
  String get guideRoundPaidBody => 'A tick means paid; red means late.';

  @override
  String potGoesTo(String name) {
    return 'The pot goes to $name';
  }

  @override
  String collectedOf(String amount) {
    return 'collected of $amount';
  }

  @override
  String paidCount(String paid, String total) {
    return '$paid of $total paid';
  }

  @override
  String get payoutRequest => 'Pay out the pot';

  @override
  String get whoPaid => 'Who has paid';

  @override
  String paidOn(String date) {
    return 'Paid $date';
  }

  @override
  String get lateWord => 'Late';

  @override
  String get notYet => 'Not yet';

  @override
  String get handedOverHow => 'How was it handed over?';

  @override
  String get handedOverHint => 'The receiver is asked to confirm they got it.';

  @override
  String get payoutRequestSend => 'Record the payout';

  @override
  String get guideHomeWelcomeTitle => 'Welcome to Digital Ekub';

  @override
  String get guideHomeWelcomeBody =>
      'This short tour shows you around. You can skip it, and open it again any time with the ? button.';

  @override
  String get guideHomePayTitle => 'What to pay now';

  @override
  String get guideHomePayBody =>
      'Your next payment shows here in yellow, with its amount and due date. Tap Pay to pay it.';

  @override
  String get guideHomeEkubsTitle => 'Your Ekubs';

  @override
  String get guideHomeEkubsBody => 'Every Ekub you belong to. Tap one to see its rounds, members and whose turn it is.';

  @override
  String get guideHomeNavTitle => 'Move around';

  @override
  String get guideHomeNavBody => 'Use the bar at the bottom: Home, your Ekubs, your messages and your profile.';

  @override
  String get guideInboxTitle => 'Your messages';

  @override
  String get guideInboxBody => 'Reminders, receipts and news from your Ekubs arrive here.';

  @override
  String get guideInboxReadTitle => 'Clear the list';

  @override
  String get guideInboxReadBody => 'Mark everything as read when you have seen it.';

  @override
  String get guideJoinCodeTitle => 'Your invitation';

  @override
  String get guideJoinCodeBody => 'Type the code the organiser sent you, or paste the link. Then tap Preview.';

  @override
  String get guideJoinReadTitle => 'Read before you join';

  @override
  String get guideJoinReadBody =>
      'You see the amount, the pot and the agreement. Joining means you accept them as shown.';

  @override
  String get joinAgreeHint => 'By joining you accept the rules and the agreement above.';

  @override
  String get guideOrgTitle => 'Each Ekub you run';

  @override
  String get guideOrgBody =>
      'How much has come in this round, and what needs you: late payments, join requests, payouts.';

  @override
  String get guideOrgNewTitle => 'Start another';

  @override
  String get guideOrgNewBody => 'Create a new Ekub here. Your plan decides how many you can run at once.';

  @override
  String get orgNone => 'You run no Ekubs yet';

  @override
  String get orgNoneBody => 'Create one and invite the people you save with.';

  @override
  String needsLate(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count late payments',
      one: '1 late payment',
    );
    return '$_temp0';
  }

  @override
  String needsRequests(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count join requests',
      one: '1 join request',
    );
    return '$_temp0';
  }

  @override
  String needsPayouts(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count payouts to approve',
      one: '1 payout to approve',
    );
    return '$_temp0';
  }

  @override
  String needsDisputes(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count open problems',
      one: '1 open problem',
    );
    return '$_temp0';
  }

  @override
  String get noRoundRunning => 'No round running';

  @override
  String get nothingNeedsYou => 'Nothing needs you';

  @override
  String get guideOwesTitle => 'Who still owes';

  @override
  String get guideOwesBody => 'Members with money still due, the late ones first.';

  @override
  String get guideReportsTitle => 'Reports';

  @override
  String get guideReportsBody => 'A spreadsheet of payments, rounds or members, ready in a few seconds.';

  @override
  String get whoOwes => 'Who still owes';

  @override
  String get nobodyOwes => 'Everyone has paid.';

  @override
  String daysLate(int count) {
    String _temp0 = intl.Intl.pluralLogic(count, locale: localeName, other: '$count days late', one: '1 day late');
    return '$_temp0';
  }

  @override
  String get saysPaid => 'Says they paid';

  @override
  String get reportsTitle => 'Reports';

  @override
  String get whatHappened => 'What happened';

  @override
  String get evApplicationApproved => 'Join request accepted';

  @override
  String get evApplicationRejected => 'Join request declined';

  @override
  String get evApplicationSubmitted => 'New join request';

  @override
  String get evContributionConfirmed => 'Payment confirmed';

  @override
  String get evPaymentStarted => 'Payment started';

  @override
  String get evRecordedOffPlatform => 'Payment recorded by hand';

  @override
  String get evActivated => 'Ekub started';

  @override
  String get evAnnouncement => 'Announcement posted';

  @override
  String get evCreated => 'Ekub created';

  @override
  String get evPositions => 'Payout order set';

  @override
  String get evRuleApplied => 'Rule change applied';

  @override
  String get evRuleProposed => 'Rule change proposed';

  @override
  String get evSubmitted => 'Opened for joining';

  @override
  String get evUpdated => 'Details changed';

  @override
  String get evInvitationAccepted => 'Invitation used';

  @override
  String get evInvitationCreated => 'Invitation created';

  @override
  String get evInvitationRevoked => 'Invitation withdrawn';

  @override
  String get evMemberConfirmed => 'Member confirmed';

  @override
  String get evMemberLeft => 'Member left';

  @override
  String get evMemberRemoved => 'Member removed';

  @override
  String get evRoleChanged => 'Role changed';

  @override
  String get evDefaulted => 'Member defaulted';

  @override
  String get reportsHint => 'A spreadsheet file you can open in Excel or Google Sheets.';

  @override
  String get reportPayments => 'Payments';

  @override
  String get reportRounds => 'Rounds';

  @override
  String get reportMembers => 'Members';

  @override
  String get reportCreate => 'Make report';

  @override
  String get reportReady => 'Report ready';

  @override
  String get reportReadyHint => 'The download link works for a short time.';

  @override
  String get reportFailed => 'The report could not be made. Try again.';

  @override
  String get reportMaking => 'Making the report…';

  @override
  String get reportDownload => 'Download';

  @override
  String get guidePayoutTitle => 'The pot for this round';

  @override
  String get guidePayoutBody => 'How much is paid out, and to whom.';

  @override
  String get guidePayoutConfirmTitle => 'Did it arrive?';

  @override
  String get guidePayoutConfirmBody =>
      'If the pot is yours, tell us when it reaches you, or that it did not. Either answer protects you.';

  @override
  String get approvals => 'Approvals';

  @override
  String payoutAttemptFailed(String number) {
    return 'Sending attempt $number did not go through.';
  }

  @override
  String get payoutCancel => 'Cancel this payout';

  @override
  String get payoutCancelHint => 'The request is withdrawn. You can make it again later.';

  @override
  String get guideDetailsNameTitle => 'Your name as on your ID';

  @override
  String get guideDetailsNameBody => 'The ID check compares these details with your document, so write them exactly.';

  @override
  String get guideDetailsPhoneTitle => 'Your phone number';

  @override
  String get guideDetailsPhoneBody => 'Change it here. The new number gets a code by SMS first.';

  @override
  String get guideDetailsCloseTitle => 'Closing your account';

  @override
  String get guideDetailsCloseBody => 'Your account is deleted after a waiting period. Until then you can keep it.';

  @override
  String get detailsTitle => 'Your details';

  @override
  String get detailsNameTitle => 'Your name';

  @override
  String get detailsNameHint => 'Write it as it is on your ID.';

  @override
  String get givenName => 'First name';

  @override
  String get nameNeeded => 'Please enter this.';

  @override
  String get fatherName => 'Father\'s name';

  @override
  String get grandfatherName => 'Grandfather\'s name';

  @override
  String get displayName => 'Name others see';

  @override
  String get displayNameHint => 'Like \"Abebe K.\" Leave empty to use your first name.';

  @override
  String get birthDate => 'Date of birth';

  @override
  String get notSet => 'Not set';

  @override
  String get addressTitle => 'Address';

  @override
  String get addrRegion => 'Region';

  @override
  String get addrCity => 'City';

  @override
  String get addrSubCity => 'Sub-city';

  @override
  String get addrWoreda => 'Woreda';

  @override
  String get addrKebele => 'Kebele';

  @override
  String get change => 'Change';

  @override
  String get phoneChanged => 'Your phone number is changed.';

  @override
  String get phoneChangeTitle => 'Change phone number';

  @override
  String get phoneChangeHint => 'We send a code to the new number. You sign in with it from then on.';

  @override
  String get newPhone => 'New phone number';

  @override
  String closeScheduled(String date) {
    return 'Your account will be closed on $date.';
  }

  @override
  String get closeKeepHint => 'Changed your mind? Keep your account and nothing is lost.';

  @override
  String get closeKept => 'Your account stays open.';

  @override
  String get closeKeep => 'Keep my account';

  @override
  String get closeAccount => 'Close my account';

  @override
  String get closeAccountHint => 'You need to have left all your Ekubs first.';

  @override
  String get closeAccountConfirm => 'Your account will be closed after a waiting period. Until then you can keep it.';

  @override
  String get guidePrefsTitle => 'Choose how we reach you';

  @override
  String get guidePrefsBody => 'For each kind of message, turn app alerts and SMS on or off.';

  @override
  String get guidePrefsLockedTitle => 'Some always arrive';

  @override
  String get guidePrefsLockedBody =>
      'Messages with a lock protect your account and money, so they cannot be turned off.';

  @override
  String get prefsTitle => 'Notifications';

  @override
  String get prefsLockedNote => 'Messages with a lock always arrive, because they protect your account and money.';

  @override
  String get channelPush => 'App';

  @override
  String get channelSms => 'SMS';

  @override
  String get channelInbox => 'Messages';

  @override
  String get catSecurity => 'Security';

  @override
  String get catSecurityBody => 'Sign-ins, PIN and phone changes';

  @override
  String get catPayment => 'Payments';

  @override
  String get catPaymentBody => 'Receipts and pots paid to you';

  @override
  String get catRound => 'Reminders';

  @override
  String get catRoundBody => 'When a payment is due or late';

  @override
  String get catGroup => 'Your Ekubs';

  @override
  String get catGroupBody => 'Announcements, members and votes';

  @override
  String get catNews => 'News and offers';

  @override
  String get catNewsBody => 'Now and then, from Digital Ekub';

  @override
  String get guideAccountsListTitle => 'Where your pots go';

  @override
  String get guideAccountsListBody =>
      'Your wallets and bank accounts, each with its logo. The one with a star receives your pots.';

  @override
  String get guideAccountsAddTitle => 'Add one';

  @override
  String get guideAccountsAddBody => 'Pick telebirr, CBE Birr, M-Pesa or your bank by its logo, then enter the number.';

  @override
  String get guideAccountsNameTitle => 'The name must match';

  @override
  String get guideAccountsNameBody =>
      'We check that the name on the account matches your ID, so money only reaches you.';

  @override
  String get accountAdd => 'Add an account';

  @override
  String get accountsIntro => 'Where we send your pot when it is your turn.';

  @override
  String get accountsEmpty => 'No accounts yet';

  @override
  String get accountsEmptyBody => 'Add telebirr, CBE Birr, M-Pesa or a bank account to receive your pot.';

  @override
  String get accountDefault => 'Receives your pots';

  @override
  String get accountCooling => 'Usable soon';

  @override
  String get accountRemove => 'Remove account';

  @override
  String get accountNameMatched => 'Name checked';

  @override
  String get accountNameMismatch => 'Name does not match your ID';

  @override
  String get accountNameChecking => 'Checking the name';

  @override
  String get accountRemoveHint => 'Pots will no longer be sent here.';

  @override
  String get accountRemoved => 'Account removed.';

  @override
  String get accountPickProvider => 'Choose where the money goes.';

  @override
  String get accountCbeForWallet =>
      'This looks like a CBE bank account number. CBE Birr uses your phone number; for a bank account choose Commercial Bank of Ethiopia.';

  @override
  String get accountPhoneForBank =>
      'This looks like a phone number. Enter the bank account number, or choose a wallet.';

  @override
  String get accountBankNumber => 'Enter the account number, 8 to 20 digits.';

  @override
  String get accountWalletPhone => 'Enter the wallet\'s phone number, like 0911 234 567.';

  @override
  String get accountHolderInvalid => 'Enter the name on the account.';

  @override
  String get accountDuplicate => 'You have already added this account.';

  @override
  String get accountWallets => 'Mobile wallets';

  @override
  String get accountBanks => 'Banks';

  @override
  String get accountNumberLabel => 'Account number';

  @override
  String get accountWalletLabel => 'Wallet phone number';

  @override
  String get accountHolderLabel => 'Name on the account';

  @override
  String get accountHolderHint => 'As the wallet or bank shows it';

  @override
  String get accountMakeDefault => 'Send my pots here';

  @override
  String get accountSave => 'Add account';

  @override
  String get guideProfileIdTitle => 'You and your ID check';

  @override
  String get guideProfileIdBody => 'The label under your name shows your ID check. Tap it to send your ID.';

  @override
  String get guideProfileMoneyTitle => 'Your account';

  @override
  String get guideProfileMoneyBody => 'Your details, where your pots are sent, your payments, messages and security.';

  @override
  String get guideProfileHelpTitle => 'Help and tips';

  @override
  String get guideProfileHelpBody => 'Report a problem, turn these tips on or off, and change the language.';

  @override
  String get addYourName => 'Add your name';

  @override
  String get verifyFullCta => 'Get the full ID check to join any Ekub';

  @override
  String get verifyCta => 'Check your ID to join and create Ekubs';

  @override
  String get groupAccount => 'Account';

  @override
  String get kycTitle => 'ID check';

  @override
  String get groupOrganise => 'Organise';

  @override
  String get planTitle => 'Your plan';

  @override
  String get organizeLocked => 'Check your ID to organise Ekubs';

  @override
  String get groupHelp => 'Help';

  @override
  String get tipsOn => 'Show tips';

  @override
  String get tipsOnBody => 'A short tour the first time you open each screen';

  @override
  String get liteMode => 'Lite mode';

  @override
  String get liteModeBody => 'Uses less data: smaller lists, lighter photos, no animations or logos';

  @override
  String get tipsReset => 'Show all tips again';

  @override
  String get tipsResetDone => 'Tips will show again on each screen.';

  @override
  String get signOutEverywhereHint => 'You will be signed out on every phone and browser, including this one.';

  @override
  String get guideSecurityTitle => 'Where you are signed in';

  @override
  String get guideSecurityBody => 'Every phone or browser signed in to your account. End any you do not recognise.';

  @override
  String get guideSecurityDevicesTitle => 'Trusted devices';

  @override
  String get guideSecurityDevicesBody =>
      'Phones that do not need an SMS code to sign in. Forget one you no longer use.';

  @override
  String get guidePlanTitle => 'Your plan';

  @override
  String get guidePlanBody => 'How many Ekubs you can run at once, and how many members each can have.';

  @override
  String get guidePlansTitle => 'Need more?';

  @override
  String get guidePlansBody => 'Choose a bigger plan and pay with your wallet.';

  @override
  String get planYours => 'Your plan';

  @override
  String planAllows(String groups, String members) {
    return 'Up to $groups Ekubs at once, $members members each';
  }

  @override
  String planEnds(String date) {
    return 'Ends $date';
  }

  @override
  String planRenews(String date) {
    return 'Renews $date';
  }

  @override
  String get planCancel => 'Cancel plan';

  @override
  String get plansTitle => 'Plans';

  @override
  String get plansNone => 'No plans available right now.';

  @override
  String get invoicesTitle => 'Bills';

  @override
  String invoicePaid(String date) {
    return 'Paid $date';
  }

  @override
  String invoiceDue(String date) {
    return 'Due $date';
  }

  @override
  String get planCancelHint => 'Your plan stays until the end of the period you paid for.';

  @override
  String get perMonth => 'a month';

  @override
  String get perQuarter => 'every 3 months';

  @override
  String get perYear => 'a year';

  @override
  String get planCurrent => 'Current plan';

  @override
  String planChoose(String name) {
    return 'Choose $name';
  }

  @override
  String get paymentStartedTitle => 'Payment started';

  @override
  String get guideKycLevelTitle => 'Your level';

  @override
  String get guideKycLevelBody =>
      'The basic check lets you join and run private Ekubs; the full check opens every kind of Ekub.';

  @override
  String get guideKycPhotoTitle => 'Send a photo of your ID';

  @override
  String get guideKycPhotoBody =>
      'Take it in good light, flat, with all four corners showing. For the full check, add a photo of your face.';

  @override
  String get guideKycWaitTitle => 'Then we check';

  @override
  String get guideKycWaitBody => 'Usually within a day. We send you a message when it is done.';

  @override
  String get kycYourLevel => 'Your level';

  @override
  String get kycFullAllows => 'You can join and run every kind of Ekub.';

  @override
  String get kycBasicAllows => 'You can join and run private Ekubs. The full check also opens public ones.';

  @override
  String get kycPhoneAllows => 'Only your phone is checked. Send your ID to join an Ekub.';

  @override
  String get kycWaitingTitle => 'We are checking your ID';

  @override
  String get kycWaitingBody => 'Usually within a day. We send you a message when it is done.';

  @override
  String get kycRejectedTitle => 'We could not accept your ID';

  @override
  String get kycInfoTitle => 'We need a little more';

  @override
  String get kycRejectedBody => 'Read the note below and send it again.';

  @override
  String get kycHistory => 'Earlier checks';

  @override
  String get kycSent => 'Sent. We will let you know.';

  @override
  String get kycSendTitle => 'Send your ID';

  @override
  String get kycWhichDoc => 'Which document?';

  @override
  String get kycDocNumber => 'Document number';

  @override
  String get kycIdPhoto => 'Photo of your ID';

  @override
  String get kycIdPhotoHint => 'Flat, in good light, all four corners showing.';

  @override
  String get kycSelfie => 'Photo of your face';

  @override
  String get kycSelfieHint => 'Look at the camera, no hat or sunglasses.';

  @override
  String get kycSubmit => 'Send for checking';

  @override
  String get kycMissingBoth => 'Add a photo of your ID and of your face.';

  @override
  String get kycMissing => 'Add a photo of your ID.';

  @override
  String get photoUnavailable => 'The camera or photos could not be opened. Check the app\'s permissions.';

  @override
  String get uploadPreparing => 'Preparing…';

  @override
  String get uploadSending => 'Sending…';

  @override
  String get uploadChecking => 'Checking the file…';

  @override
  String get uploadReady => 'Ready';

  @override
  String get photoTake => 'Take photo';

  @override
  String get photoRetake => 'Take again';

  @override
  String get photoChoose => 'From gallery';

  @override
  String guideStep(String number, String total) {
    return '$number of $total';
  }

  @override
  String get guideClose => 'Close';

  @override
  String get guideSkip => 'Skip';

  @override
  String get guideBack => 'Back';

  @override
  String get guideDone => 'Got it';

  @override
  String get guideNext => 'Next';

  @override
  String get guideTurnOff => 'Don\'t show tips again';

  @override
  String get guideHelp => 'How this screen works';

  @override
  String get linkFailed => 'The link could not be opened.';

  @override
  String get uploadType => 'Use a photo (JPG or PNG) or a PDF.';

  @override
  String get uploadSize => 'The file is too big. The limit is 10 MB.';

  @override
  String get uploadTransfer => 'Sending failed. Check your connection and try again.';

  @override
  String get uploadSlow => 'The check is taking long. Try again in a minute.';

  @override
  String get uploadRejected => 'This file could not be accepted. Try another one.';

  @override
  String get levelPhone => 'Phone checked';

  @override
  String get docFayda => 'Fayda national ID';

  @override
  String get docKebele => 'Kebele ID';

  @override
  String get docPassport => 'Passport';

  @override
  String get docDriving => 'Driving licence';

  @override
  String get docSelfie => 'Face photo';

  @override
  String get freqDaily => 'Daily';

  @override
  String get freqWeekly => 'Weekly';

  @override
  String get freqBiweekly => 'Every 2 weeks';

  @override
  String get freqMonthly => 'Monthly';

  @override
  String get roleOrganizer => 'Organiser';

  @override
  String get roleAdmin => 'Helper';

  @override
  String get roleMember => 'Member';

  @override
  String get topicNotRecorded => 'My payment is not showing';

  @override
  String get topicAmount => 'Wrong amount';

  @override
  String get topicPayout => 'I did not get my pot';

  @override
  String get topicUnauthorised => 'A payment I did not make';

  @override
  String get topicOrganizer => 'A problem with the organiser';

  @override
  String get topicMemberDefault => 'A member is not paying';

  @override
  String get topicRefund => 'I want money back';

  @override
  String get topicAccess => 'I cannot get into my account';

  @override
  String get topicOther => 'Something else';

  @override
  String get methodOther => 'Another way';

  @override
  String deckPosition(String n, String total) {
    return '$n of $total';
  }

  @override
  String get deckPrevious => 'Previous Ekub';

  @override
  String get deckNext => 'Next Ekub';

  @override
  String get deckMore => 'Tap to see more';

  @override
  String get deckLess => 'Show less';

  @override
  String get deckSwipe => 'Swipe to see other Ekubs';

  @override
  String get deckFeatured => 'Featured';

  @override
  String get deckOpen => 'See details';

  @override
  String deckOrganizerDone(String count) {
    return 'Finished Ekubs: $count';
  }

  @override
  String deckGoal(String name) {
    return 'Saving for: $name';
  }

  @override
  String get deckMembers => 'Members so far';

  @override
  String get denyWhyTitle => 'Why did it not reach you?';

  @override
  String get denyWhyHint => 'The payer sees this, so they can check their transfer or open a dispute.';

  @override
  String get payToTitle => 'Where members pay you';

  @override
  String get payToHint => 'Members see this account when they pay. Pick one of your receiving accounts.';

  @override
  String get payToNone =>
      'You have no receiving account ready. Add one first: it can be used after its short waiting time.';

  @override
  String get payToAdd => 'Add a receiving account';

  @override
  String payToNow(String account) {
    return 'Now: $account. Pick another to change it.';
  }

  @override
  String get errPayTo => 'Choose the account members pay into.';

  @override
  String get kycIdFront => 'Front of the ID';

  @override
  String get kycIdBack => 'Back of the ID';

  @override
  String get kycIdBackHint => 'Turn the card over. All of it in the photo, nothing covered.';

  @override
  String get kycFaceStraight => 'Your face, looking straight';

  @override
  String get kycFaceLeft => 'Your face, turned to the left';

  @override
  String get kycFaceRight => 'Your face, turned to the right';

  @override
  String get kycFaceTurnHint => 'Three photos show it is really you, now. Good light, no hat or dark glasses.';

  @override
  String get kycFanLabel => 'Fayda number (FAN)';

  @override
  String get kycFanHint => 'The 16 digits printed on your Fayda card.';

  @override
  String get errFan => 'The FAN has 16 digits.';

  @override
  String get kycMissingFull => 'Add every photo and the number to send it.';

  @override
  String get signTitle => 'Sign the agreement';

  @override
  String get signHint =>
      'Sign with your finger, the way you sign on paper. Then we send a code to your phone to make sure it is you.';

  @override
  String get signCodeHint => 'Type the 6-digit code we sent to your phone. Signing confirms your place in this Ekub.';

  @override
  String get signPadEmpty => 'Empty signature box';

  @override
  String get signPadDone => 'Your signature';

  @override
  String get signLine => 'Sign inside the box';

  @override
  String get clear => 'Clear';

  @override
  String get signSendCode => 'Send me the code';

  @override
  String get signCodeLabel => 'Code from the SMS';

  @override
  String get signSubmit => 'Sign and confirm my place';

  @override
  String get signResend => 'Send the code again';

  @override
  String signResendIn(String seconds) {
    return 'Send again in $seconds s';
  }

  @override
  String get signDone => 'Signed. Your place is confirmed.';

  @override
  String get signRequired => 'This Ekub asks for your signature to confirm your place.';

  @override
  String get signInstead => 'Sign the agreement instead';

  @override
  String get signedCopies => 'Signed agreements';

  @override
  String signedOn(String date) {
    return 'Signed on $date · tap for the PDF';
  }

  @override
  String get signedCopyPending => 'The signed copy is being made';

  @override
  String get certTitle => 'Savings certificate';

  @override
  String get certIntro =>
      'A PDF of your Ekub record, with a QR code anyone can scan to check it is genuine. Banks and microfinance offices can use it.';

  @override
  String get certNone => 'No certificate yet';

  @override
  String get certMake => 'Make my certificate';

  @override
  String get certMakeNew => 'Make a new one with today\'s record';

  @override
  String get certMade => 'Your certificate is ready.';

  @override
  String certTotals(String ekubs, String paid, String received) {
    return '$ekubs Ekubs · paid in $paid · received $received';
  }

  @override
  String certWithdrawnOn(String date) {
    return 'Withdrawn $date';
  }

  @override
  String get certPdf => 'PDF';

  @override
  String get certCopyLink => 'Copy the check link';

  @override
  String get certLinkCopied => 'Link copied';

  @override
  String get certWithdraw => 'Withdraw';

  @override
  String get certWithdrawTitle => 'Withdraw this certificate?';

  @override
  String get certWithdrawBody => 'Whoever scans it will see it was withdrawn. You can make a new one at any time.';

  @override
  String get certWithdrawn => 'Certificate withdrawn.';

  @override
  String get helpTitle => 'Help a relative';

  @override
  String get helpIntro =>
      'Pay and follow Ekubs for a parent or relative who has their own account. They agree with a code we send to their phone.';

  @override
  String get helpBackFirst => 'Go back to your own account to change who you help.';

  @override
  String get helpPeopleIHelp => 'People I help';

  @override
  String get helpNobody => 'Nobody yet';

  @override
  String get helpAdd => 'Help someone new';

  @override
  String get helpHelpedBy => 'People who help me';

  @override
  String get helpWaiting => 'Waiting for their code';

  @override
  String get helpStop => 'Stop helping';

  @override
  String helpStopBody(String name) {
    return 'You will no longer see or pay for $name\'s Ekubs.';
  }

  @override
  String helpActFor(String name) {
    return 'Act for $name';
  }

  @override
  String get helpRemove => 'Remove';

  @override
  String get helpTheirCode => 'Their code';

  @override
  String get helpPhone => 'Their phone number';

  @override
  String get helpPhoneHint => 'They must already have a Digital Ekub account.';

  @override
  String get helpTheyAre => 'They are';

  @override
  String get helpSendCode => 'Send them a code';

  @override
  String get helpCodeHint =>
      'We sent a 6-digit code to their phone. Ask them for it, and only if they agree that you help them.';

  @override
  String get helpConfirmed => 'Done. You can now act for them.';

  @override
  String helpActing(String name) {
    return 'You are helping $name';
  }

  @override
  String get helpBack => 'My account';

  @override
  String get relParent => 'My mother or father';

  @override
  String get relChild => 'My son or daughter';

  @override
  String get relSpouse => 'My husband or wife';

  @override
  String get relSibling => 'My brother or sister';

  @override
  String get relRelative => 'Another relative';

  @override
  String get relOther => 'Someone else I help';

  @override
  String get shareTelegram => 'Telegram';

  @override
  String get shareEkub => 'Share this Ekub';

  @override
  String shareEkubText(String name) {
    return 'Join the Ekub \"$name\" on Digital Ekub';
  }

  @override
  String get shareEkubHint => 'When their Ekub starts, it counts for your referral rewards.';

  @override
  String get qrLabel => 'The link as a QR code';

  @override
  String get inviteLink => 'A link';

  @override
  String get inviteLinkBody => 'Send it on Telegram or show the QR code. Anyone with it can ask to join.';

  @override
  String get refTitle => 'Invite friends';

  @override
  String get refIntro =>
      'Share Digital Ekub or a public Ekub. When people you brought start saving, you earn credit for your organizer plan.';

  @override
  String get refShareText => 'Save together with an Ekub on Digital Ekub';

  @override
  String get refQrLabel => 'Your invitation link as a QR code';

  @override
  String refCode(String code) {
    return 'Your code: $code';
  }

  @override
  String get refJoined => 'Joined through you';

  @override
  String get refStarted => 'Their Ekub started';

  @override
  String get refCredit => 'Credit to use';

  @override
  String get refPaused => 'Rewards are paused at the moment. People you bring are still counted.';

  @override
  String refRule(String count, String amount) {
    return 'For every $count people whose Ekub starts, you get $amount off your organizer plan.';
  }

  @override
  String refToNext(String count) {
    return '$count more until the next one.';
  }

  @override
  String get refCredits => 'Credit earned';

  @override
  String refLeft(String amount) {
    return '$amount left';
  }

  @override
  String get goalAsk => 'Saving for something?';

  @override
  String get goalAskHint => 'Add a goal: members see how much they have saved towards it and how much is left.';

  @override
  String get goalWhat => 'What for';

  @override
  String get goalWhatHint => 'School fees for September';

  @override
  String get goalTarget => 'Target';

  @override
  String get errGoalName => 'Say what it is for, in at least 3 letters';

  @override
  String goalSavingFor(String name) {
    return 'Saving for: $name';
  }

  @override
  String goalPercent(String percent) {
    return '$percent% of the goal saved';
  }

  @override
  String get goalSaved => 'Saved';

  @override
  String get goalLeft => 'Left';

  @override
  String get goalReached => 'Reached';

  @override
  String get goalMine => 'Your own goal.';

  @override
  String get goalGroup => 'The goal the organizer set for everyone.';

  @override
  String get goalPotShort => 'One pot is less than the target: it takes more than this Ekub to reach it.';

  @override
  String get goalSetMine => 'Set my own goal';

  @override
  String get goalChange => 'Change my goal';

  @override
  String get goalSave => 'Save my goal';

  @override
  String get goalRemove => 'Remove my goal';

  @override
  String stateLinePaid(String n) {
    return '$n paid';
  }

  @override
  String stateLineChecking(String n) {
    return '$n being checked';
  }

  @override
  String stateLineLate(String n) {
    return '$n late';
  }

  @override
  String stateLineDue(String n) {
    return '$n to pay';
  }

  @override
  String get stateChecking => 'Being checked';

  @override
  String get stateExcused => 'Excused';

  @override
  String get trustedPayer => 'Trusted payer';

  @override
  String get trustNew => 'New';

  @override
  String get trustExcellent => 'Pays on time';

  @override
  String get trustGood => 'Mostly on time';

  @override
  String get trustFair => 'Sometimes late';

  @override
  String get trustLow => 'Often late';

  @override
  String trustRecord(String onTime, String late, String missed) {
    return '$onTime on time, $late late, $missed missed';
  }

  @override
  String get payingRecord => 'Paying record';

  @override
  String get drawTitle => 'The draw';

  @override
  String get drawIntro => 'Who takes the pot in which round is drawn at random, in the open.';

  @override
  String drawHeld(String date) {
    return 'Drawn $date.';
  }

  @override
  String get drawCheck => 'Check it yourself';

  @override
  String get drawSeed => 'Seed';

  @override
  String get drawReady => 'Everyone is in and confirmed. Hold the draw now: the order is final once drawn.';

  @override
  String get drawHold => 'Hold the draw';

  @override
  String get drawHoldConfirm => 'Hold the draw now? The order cannot be changed afterwards.';

  @override
  String get drawWaiting => 'The organizer holds the draw once every place is taken and every member has confirmed.';

  @override
  String get swapsTitle => 'Trade turns';

  @override
  String get swapsIntro =>
      'Need the pot sooner? Ask a member with an earlier turn. If they agree, the organizer approves.';

  @override
  String get swapAsk => 'Ask for an earlier turn';

  @override
  String swapAsks(String requester, String rPos, String counterpart, String cPos) {
    return '$requester (turn $rPos) asks $counterpart (turn $cPos)';
  }

  @override
  String get swapAwaitingMember => 'Waiting for an answer';

  @override
  String get swapAwaitingApproval => 'Waiting for approval';

  @override
  String get swapApproved => 'Turns traded';

  @override
  String get swapDeclined => 'Declined';

  @override
  String get swapRejected => 'Not approved';

  @override
  String get swapCancelled => 'Withdrawn';

  @override
  String get swapExpired => 'Expired';

  @override
  String swapUntil(String date) {
    return 'until $date';
  }

  @override
  String get swapAgree => 'Agree to trade';

  @override
  String get swapKeep => 'No, keep my turn';

  @override
  String get swapWithdraw => 'Withdraw my request';

  @override
  String get swapApprove => 'Approve';

  @override
  String get swapReject => 'Don\'t approve';

  @override
  String get swapRejectWhy => 'Why not? Both members see this.';

  @override
  String get swapWho => 'Whose turn you would like';

  @override
  String swapTurnOf(String n, String name) {
    return 'Turn $n: $name';
  }

  @override
  String get swapNote => 'A word to them (optional)';

  @override
  String get swapSend => 'Ask them';

  @override
  String get swapEarlier => 'Earlier requests';

  @override
  String get swapFirst => 'You have the first turn.';

  @override
  String get swapNoGroupState => 'Turns can be traded only before or while the Ekub runs.';

  @override
  String get swapNoTurnYet => 'Both of you need a turn first.';

  @override
  String get swapOnlyEarlier => 'You can only ask for a turn earlier than yours.';

  @override
  String get swapTurnsChanged => 'The turns changed since this was asked. Ask again.';

  @override
  String get swapPayoutStarted => 'One of these pots is already being paid out.';

  @override
  String get swapSameMember => 'Choose another member.';

  @override
  String transferSendExactly(String amount) {
    return 'Send exactly $amount to one of these accounts:';
  }

  @override
  String get transferWhen => 'When you sent it';

  @override
  String get transferReference => 'Transaction ID';

  @override
  String get transferReferenceHint => 'From the SMS or the receipt';

  @override
  String get transferScreenshot => 'Or add a screenshot of the transfer';

  @override
  String get transferScreenshotAdded => 'Screenshot added';

  @override
  String get transferOneIsEnough => 'The transaction ID or a screenshot: one of the two is enough.';

  @override
  String get transferSentIt => 'I sent it';

  @override
  String get transferThanks =>
      'Thank you. We check transfers against our statement, usually within one working day, and send you a message when it is confirmed.';

  @override
  String get transferNotOpen => 'Paying by transfer is not open yet. Try again later.';

  @override
  String get transferTitle => 'Pay by bank transfer';

  @override
  String get transferInstead => 'Pay by bank transfer instead';

  @override
  String get transferPaidBy => 'I paid by transfer';

  @override
  String get transferMine => 'Your transfers';

  @override
  String get transferChecking => 'Being checked';

  @override
  String get transferReceived => 'Received';

  @override
  String get transferNotAccepted => 'Not accepted';

  @override
  String transferSentOn(String date) {
    return 'Sent $date';
  }

  @override
  String get transferForPlan => 'Plan';

  @override
  String get transferForFeatured => 'Featured listing';

  @override
  String get transferProofRequired =>
      'Add the transaction ID from the SMS or receipt, or a screenshot of the transfer.';

  @override
  String get transferAmountMismatch => 'The amount must be exactly what is due.';

  @override
  String get transferIdUsed => 'This transaction ID was already used for another payment.';

  @override
  String get transferShotUsed => 'This screenshot was already used for another payment.';

  @override
  String get transferAlreadyChecking => 'We are already checking a transfer for this. Wait for our answer.';

  @override
  String get transferChooseAccount => 'Which account you sent it to';

  @override
  String get featuredTitle => 'Show it first in Find an Ekub';

  @override
  String featuredIntro(String perDay) {
    return 'More people see it first. $perDay a day, paid by bank or wallet transfer.';
  }

  @override
  String get featuredDays => 'For how many days';

  @override
  String featuredTotal(String amount) {
    return 'Total: $amount';
  }

  @override
  String get featuredContinue => 'Continue to payment';

  @override
  String featuredActive(String date) {
    return 'Shown first in Find an Ekub until $date.';
  }

  @override
  String featuredWaiting(String days, String amount) {
    return '$days days for $amount, waiting for your transfer.';
  }

  @override
  String featuredChecking(String days, String amount) {
    return 'We are checking your transfer of $amount for $days days. It starts once it is confirmed.';
  }

  @override
  String featuredRefused(String reason) {
    return 'Your last transfer was not accepted: $reason';
  }

  @override
  String get featuredMenu => 'Show it first';

  @override
  String get orderDraw => 'Drawn at random, in the open';

  @override
  String get collectCompany => 'Run by Digital Ekub: members pay Digital Ekub, which pays out each round';

  @override
  String get feesTitle => 'What Digital Ekub charges';

  @override
  String get feeService => 'Service fee, from each payout';

  @override
  String get feeGuarantee => 'Guarantee fund, covers members who stop paying';

  @override
  String get feeLateShare => 'Share of late fees';

  @override
  String feeOnRound(String amount) {
    return '$amount on one full round';
  }

  @override
  String feeExample(String pot, String receive) {
    return 'One full round: a pot of $pot; the member whose turn it is receives $receive.';
  }

  @override
  String get orderDrawBody => 'An open draw once everyone has confirmed. Anyone can check it.';

  @override
  String get permAskTitle => 'Set up your phone';

  @override
  String get permAskBody =>
      'Digital Ekub works best with these. You can change any of them later in Profile, This phone.';

  @override
  String get permNotifications => 'Notifications';

  @override
  String get permNotificationsWhy => 'Reminders before each payment day, on the day, and when an Ekub is about to end.';

  @override
  String get permCamera => 'Camera';

  @override
  String get permCameraWhy => 'To photograph your ID card and your face for the ID check.';

  @override
  String get permPhotos => 'Photos and files';

  @override
  String get permPhotosWhy => 'To choose a photo of your ID or a payment receipt from your phone.';

  @override
  String get permAllow => 'Allow';

  @override
  String get permLater => 'Not now';

  @override
  String get permPanelTitle => 'This phone';

  @override
  String get permOn => 'On';

  @override
  String get permOff => 'Off';

  @override
  String get permTurnOn => 'Turn on';

  @override
  String permBlockedTitle(String what) {
    return '$what is off for Digital Ekub';
  }

  @override
  String get permBlockedBody =>
      'Turn it on in your phone\'s settings, then come back. Everything else in the app still works.';

  @override
  String get permOpenSettings => 'Open settings';

  @override
  String get onboardCircleTag => 'The circle';

  @override
  String get onboardRecordTag => 'The record';

  @override
  String get onboardPotTag => 'The pot';

  @override
  String get splashTagline => 'Save together. Receive in turn.';

  @override
  String get homeEachRound => 'Each round';

  @override
  String get homeDueToday => 'Due today';

  @override
  String get homeDueTomorrow => 'Due tomorrow';

  @override
  String homeDueInDays(String days) {
    return 'Due in $days days';
  }

  @override
  String homeMembersOf(String count, String max) {
    return '$count of $max members';
  }

  @override
  String get homeAllClear => 'All paid up';

  @override
  String get photoCheckingSharp => 'Checking the photo is clear…';

  @override
  String get photoBlurry => 'This photo is blurry. Hold the phone still, in good light, and take it again.';

  @override
  String get photoBlurryAccepted => 'Still a little blurry, but we will use this one. Our team will look at it.';

  @override
  String get kycLiveTitle => 'Live face check';

  @override
  String get kycLiveBody =>
      'Your camera follows your face while you do a few simple moves. It shows us it is really you, not a photo or a video.';

  @override
  String get kycLiveStart => 'Start the face check';

  @override
  String get kycLiveDone => 'Face check done';

  @override
  String get kycLiveAgain => 'Do it again';

  @override
  String get kycLiveExpired => 'The face check is too old now. Please do it again.';

  @override
  String get liveTitle => 'Live face check';

  @override
  String liveStep(String step, String total) {
    return '$step of $total';
  }

  @override
  String get liveStarting => 'Starting the camera…';

  @override
  String get liveSending => 'Sending your face check securely…';

  @override
  String get liveStartFailed => 'The face check could not start. Check your internet and try again.';

  @override
  String get liveCameraFailed => 'The camera could not start. Close other apps that use it and try again.';

  @override
  String get liveSendFailed => 'Your face check could not be sent. Try again.';

  @override
  String get livePrivate => 'Only you see the camera here. The photos go encrypted to our ID team.';

  @override
  String get liveStraight => 'Look straight at the camera';

  @override
  String get liveTurnLeft => 'Turn your head to the left';

  @override
  String get liveTurnRight => 'Turn your head to the right';

  @override
  String get liveLookUp => 'Look up';

  @override
  String get liveLookDown => 'Look down';

  @override
  String get liveOpenMouth => 'Open your mouth';

  @override
  String get liveBlink => 'Blink your eyes';

  @override
  String get liveSmile => 'Smile';

  @override
  String get liveHintFindFace => 'Put your face inside the oval';

  @override
  String get liveHintOneFace => 'Only your face, please';

  @override
  String get liveHintCloser => 'Come a little closer';

  @override
  String get liveHintCenter => 'Move your face to the middle';

  @override
  String get liveHintHoldStill => 'Hold still for a moment';

  @override
  String get liveHintStraightFirst => 'Face the camera first';

  @override
  String get liveHintHold => 'Good, hold it…';

  @override
  String get liveStruggle => 'Take your time. Good light on your face helps.';

  @override
  String get today => 'Today';

  @override
  String get yesterday => 'Yesterday';

  @override
  String starsOf(String stars) {
    return '$stars out of 5 stars';
  }

  @override
  String get organizerRecord => 'Organizer\'s payment record';

  @override
  String get goalReachedLine => 'Goal reached. Well done!';

  @override
  String goalLeftLine(String amount) {
    return '$amount left to go';
  }

  @override
  String get chatTitle => 'Group chat';

  @override
  String chatMembers(String count) {
    return '$count members';
  }

  @override
  String get chatWrite => 'Write a message';

  @override
  String get chatSafety =>
      'Pay only to the account shown in the app. Nobody from Digital Ekub will ask for your PIN or a code here.';

  @override
  String get chatReadOnly => 'This chat is read-only now.';

  @override
  String get chatNotSent => 'Not sent. Tap to try again.';

  @override
  String get chatRemoved => 'Message removed';

  @override
  String get chatRemove => 'Remove message';

  @override
  String get chatRemoveConfirm => 'Remove this message for everyone in the group?';

  @override
  String get chatOrganizer => 'Organizer';

  @override
  String chatPaid(String name, String round) {
    return '$name paid for round $round';
  }

  @override
  String chatPaidLate(String name, String round) {
    return '$name paid for round $round (late)';
  }

  @override
  String chatJoined(String name) {
    return '$name joined the Ekub';
  }

  @override
  String chatRoundOpened(String round) {
    return 'Round $round is open';
  }

  @override
  String chatDueBy(String time) {
    return 'Pay by $time';
  }

  @override
  String chatRoundDone(String round) {
    return 'Round $round is complete';
  }

  @override
  String chatPotTo(String name, String round) {
    return '$name receives the pot of round $round';
  }

  @override
  String get chatEkubDone => 'The Ekub is complete. Thank you, everyone!';

  @override
  String get chatAnnouncement => 'Announcement from the organizer';

  @override
  String get chatDrawn => 'The turn order was drawn';

  @override
  String get liveDrawTitle => 'Live draw';

  @override
  String get liveDrawNone => 'No live draw is planned.';

  @override
  String get liveDrawCancel => 'Cancel the live draw';

  @override
  String get liveDrawCancelConfirm => 'Members are told it was cancelled. You can plan a new one after.';

  @override
  String get liveDrawCancelled => 'The live draw was cancelled';

  @override
  String liveDrawFailed(String reason) {
    return 'The draw could not be held: $reason';
  }

  @override
  String get liveDrawFailedShort => 'The live draw could not be held';

  @override
  String get liveDrawWhyNotFull => 'not every place was taken';

  @override
  String get liveDrawWhyNotConfirmed => 'not every member had confirmed';

  @override
  String get liveDrawWhyMembersChanged => 'the members changed after it was announced';

  @override
  String get liveDrawWhyAlreadyDrawn => 'the order was already drawn';

  @override
  String get liveDrawWhyOther => 'something went wrong';

  @override
  String get liveDrawStarting => 'Starting…';

  @override
  String liveDrawAt(String time) {
    return 'Live draw at $time';
  }

  @override
  String get liveDrawTogether => 'Everyone watches the order appear at the same moment.';

  @override
  String liveDrawInIt(String count) {
    return '$count members in the draw';
  }

  @override
  String get liveDrawFingerprint => 'Sealed fingerprint';

  @override
  String liveDrawFingerprintWhy(String time) {
    return 'Published $time, before anyone could know the order. After the draw, your phone checks that the seed matches it.';
  }

  @override
  String liveDrawTurn(String n) {
    return 'Turn $n';
  }

  @override
  String get liveDrawAllDrawn => 'Every turn is drawn';

  @override
  String get liveDrawChecked => 'Checked on this phone';

  @override
  String get liveDrawSeedMatches => 'The seed matches the sealed fingerprint';

  @override
  String get liveDrawOrderMatches => 'The order follows from the seed';

  @override
  String get liveDrawReplay => 'Watch again';

  @override
  String liveDrawYou(String name) {
    return '$name (you)';
  }

  @override
  String get liveDrawYourTurn => 'Your turn';

  @override
  String get liveDrawWatch => 'Watch live';

  @override
  String get liveDrawHold => 'Hold a live draw';

  @override
  String get liveDrawHoldHint => 'Pick a time: every member gets a notice and watches the order appear together.';

  @override
  String get liveDrawWhen => 'When should the draw start?';

  @override
  String get liveDrawWhenHint => 'Give members time to open the app.';

  @override
  String get liveDrawIn5 => 'In 5 minutes';

  @override
  String get liveDrawIn15 => 'In 15 minutes';

  @override
  String get liveDrawIn60 => 'In 1 hour';

  @override
  String get liveDrawPick => 'Pick a date and time';

  @override
  String get myGoalsTitle => 'My goals';

  @override
  String get myGoalsIntro =>
      'Set a goal in any of your Ekubs, such as a car or school fees, and watch how much is left.';

  @override
  String get myGoalsNoEkubs => 'No Ekubs yet';

  @override
  String get myGoalsNoEkubsHint => 'Join or start an Ekub, then set what you are saving for.';

  @override
  String myGoalsSummary(String goals, String reached) {
    return '$goals goals · $reached reached';
  }

  @override
  String myGoalsOf(String target) {
    return 'saved of $target';
  }

  @override
  String myGoalsSavedOf(String saved, String target) {
    return '$saved of $target';
  }

  @override
  String myGoalsOnTrack(String count) {
    return 'On track: $count more payments in this Ekub';
  }

  @override
  String myGoalsBeyond(String count, String left) {
    return 'Needs $count payments; this Ekub has $left left';
  }

  @override
  String get myGoalsAddTitle => 'Add a goal';

  @override
  String get myGoalsAddHint => 'What are you saving for here?';

  @override
  String get myGoalsNoAutoPay => 'You pay each contribution yourself, as usual. Goals only show your progress.';

  @override
  String get tgTitle => 'Telegram bot';

  @override
  String get tgIntro => 'Reminders and draw results in Telegram';

  @override
  String get tgLinked => 'Telegram is linked';

  @override
  String get tgNotLinked => 'Telegram is not linked';

  @override
  String get tgDoesRemind => 'Payment reminders the day before and on the due day';

  @override
  String get tgDoesDraw => 'Draw results and live draw notices';

  @override
  String get tgDoesProof =>
      'Send your payment screenshot in the chat; it goes to the same review as an upload in the app';

  @override
  String get tgConnect => 'Connect Telegram';

  @override
  String get tgOpenAgain => 'Open Telegram again';

  @override
  String tgPending(String time) {
    return 'In Telegram, tap Start. The link works once, until $time.';
  }

  @override
  String get tgCheck => 'I tapped Start: check';

  @override
  String get tgSafe => 'The link carries a one-time code made for your account only. Don\'t forward it to anyone.';

  @override
  String get tgNotAvailable => 'The Telegram bot is not switched on yet. Check back soon.';

  @override
  String tgLinkedSince(String date) {
    return 'Linked since $date';
  }

  @override
  String get tgUnlink => 'Unlink Telegram';

  @override
  String get tgUnlinkConfirm => 'The bot stops sending you messages. You can link it again any time.';

  @override
  String get tgUnlinked => 'Telegram unlinked';

  @override
  String get appearance => 'Appearance';

  @override
  String get themeLight => 'Light';

  @override
  String get themeDark => 'Dark';

  @override
  String get howToVideos => 'How-to videos';

  @override
  String get howToSeeAll => 'See all';

  @override
  String get howToIntro => 'Short videos that show each step on a phone. Stuck somewhere? Watch the one for it.';

  @override
  String get howToPlayFailed => 'The video could not load. Check your internet and try again.';

  @override
  String get videoCreateAccount => 'Create an account';

  @override
  String get videoCompleteProfile => 'Complete your profile';

  @override
  String get videoPassKyc => 'Pass the ID check';

  @override
  String get videoFillForm => 'Fill in the join form';

  @override
  String get videoCreateEkub => 'Create an Ekub';

  @override
  String get videoJoinEkub => 'Join someone else\'s Ekub';

  @override
  String get videoMakePayment => 'Make a payment';

  @override
  String get videoLiveDraw => 'How the live draw works';

  @override
  String get videoWithdraw => 'Withdraw your pot';

  @override
  String get videoConnectTelegram => 'Connect Telegram';

  @override
  String get videoPromo => 'What is Digital Ekub?';

  @override
  String get videoHussV2 => 'Before and after Digital Ekub';

  @override
  String get videoHuss => 'Abebe\'s savings story';

  @override
  String videoStep(String n) {
    return 'Step $n';
  }

  @override
  String get collectCompanyShort => 'Digital Ekub’s account';

  @override
  String get collectCompanyNoPlan => 'Members pay Digital Ekub, which pays each pot. No subscription needed.';

  @override
  String get needsPlanTitle => 'This needs a subscription';

  @override
  String get needsPlanBody => 'When members pay you or each winner directly, you need a paid plan.';

  @override
  String get needsPlanOrCompany => 'Or choose Digital Ekub’s account: no plan needed.';

  @override
  String get seePlans => 'See plans';

  @override
  String get errTermsFirst => 'Read and accept the terms for Digital Ekub’s account first.';

  @override
  String termsRate(String rate) {
    return 'Digital Ekub keeps $rate of each pot.';
  }

  @override
  String get termsNoRate => 'Digital Ekub keeps no commission for now.';

  @override
  String termsAcceptedOn(String date) {
    return 'You accepted these terms on $date.';
  }

  @override
  String get termsChanged => 'The terms changed since you last accepted them. Read them again.';

  @override
  String get termsAccept => 'I accept these terms';

  @override
  String get errorSubscriptionRequired =>
      'Members paying you or each winner needs a subscription. Choose a plan, or let members pay Digital Ekub’s account.';

  @override
  String get errorTermsRequired => 'Accept the terms for Digital Ekub’s account before running an Ekub through it.';

  @override
  String get errorTermsChanged => 'The terms changed while you were reading. Read them again.';

  @override
  String get potOverTitle => 'More money than your plan allows';

  @override
  String potOverBody(String pot, String max) {
    return 'Each round’s pot would be $pot. Your plan allows up to $max.';
  }

  @override
  String get potOverFix => 'Lower the amount or the number of members, or choose a bigger plan.';

  @override
  String get seeBiggerPlans => 'See bigger plans';

  @override
  String get errPotOverPlan => 'Each round’s pot is more than your plan allows.';

  @override
  String planPotYours(String pot) {
    return 'Each round’s pot can be up to $pot when members pay you or each winner.';
  }

  @override
  String planUpgrade(String name) {
    return 'Upgrade to $name';
  }

  @override
  String get planUpgradeCredit => 'The unused days of your plan come off the price.';

  @override
  String get planLater => 'You can move to this plan when yours ends.';

  @override
  String planCommissionYours(String rate) {
    return 'Ekubs paid through Digital Ekub’s account: $rate commission on each pot.';
  }

  @override
  String planWaitingChecking(String plan) {
    return 'We are checking your transfer. $plan starts when it is confirmed, and its time counts from that day.';
  }

  @override
  String planWaitingPay(String plan) {
    return '$plan starts when it is paid, and its time counts from that day.';
  }

  @override
  String get planTagWaiting => 'Waiting for payment';

  @override
  String get planTagNext => 'Next step up';

  @override
  String get planRowPublic => 'Public Ekubs on Discover';

  @override
  String get payFromWhich => 'From which number';

  @override
  String get payAnotherNumber => 'Another number';

  @override
  String planGivesGroups(String n) {
    return '$n Ekubs at a time';
  }

  @override
  String planGivesMembers(String n) {
    return 'Up to $n members each';
  }

  @override
  String planGivesCommission(String rate) {
    return '$rate commission on Ekubs paid through Digital Ekub';
  }

  @override
  String get planGivesReports => 'Reports on your Ekubs';

  @override
  String planPotUpTo(String pot) {
    return 'Up to $pot';
  }

  @override
  String get planPotAny => 'Any size';

  @override
  String get planPotEachRound => 'pot each round';

  @override
  String get planNow => 'This is the plan you have now.';

  @override
  String get planStartsWhenPaid => 'It starts when it is paid.';

  @override
  String get uploadUnreadable => 'We could not read this picture. Take a new screenshot and send that.';

  @override
  String get uploadIncomplete => 'The file did not arrive whole. Please try again.';

  @override
  String get uploadUnsafe => 'This file looks unsafe, so it was deleted. Send a screenshot instead.';

  @override
  String signedWithId(String id) {
    return 'ID: $id';
  }

  @override
  String get roundStateSoon => 'Coming up';

  @override
  String get roundStateDue => 'To pay';

  @override
  String get roundStateLate => 'Late';

  @override
  String get roundStatePaying => 'Paying';

  @override
  String get roundStateChecking => 'Being checked';

  @override
  String get roundStateRefused => 'Not accepted';

  @override
  String get roundStatePaid => 'Paid';

  @override
  String get roundPayFrom => 'You can pay from';

  @override
  String get roundPayBy => 'Pay by';

  @override
  String get roundWasDue => 'Was due';

  @override
  String get roundLateAfter => 'Late after';

  @override
  String get roundLateFeeIncluded => 'Late fee, included';

  @override
  String get roundPaidOn => 'Paid on';

  @override
  String roundOpensNote(String number) {
    return 'Paying opens when round $number starts. We remind you before it is due.';
  }

  @override
  String roundWaitingNote(String date, String who) {
    return 'You said you sent it on $date. $who checks it, usually within a day, and we send you a message.';
  }

  @override
  String get roundPayingNote => 'Your payment is on its way. This screen updates by itself.';

  @override
  String get roundRefusedWhy => 'Why it was not accepted:';

  @override
  String get roundStepSend => 'Send the money';

  @override
  String get roundStepTell => 'Tell us you sent it';

  @override
  String roundStepCheck(String who) {
    return '$who checks it';
  }

  @override
  String get checkerRecipient => 'The member who receives this round';

  @override
  String get checkerOrganizer => 'The organizer';

  @override
  String get checkerCompany => 'Digital Ekub staff';

  @override
  String get checkerPlatform => 'Digital Ekub';

  @override
  String get payToRecipient => 'the member who receives this round';

  @override
  String get payToOrganizer => 'the organizer';

  @override
  String get roundSendTo => 'Send it to';

  @override
  String get roundHowToPay => 'How to pay';

  @override
  String roundSendExactly(String amount) {
    return 'Send exactly $amount to one of these accounts. Copy the number into your bank or wallet app.';
  }

  @override
  String roundGiveTo(String who) {
    return 'Give or send the money to $who, as your Ekub agreed. Then tell us here.';
  }

  @override
  String get roundWhereSent => 'Where did you send it?';

  @override
  String get roundCash => 'Cash, by hand';

  @override
  String get roundWhenGave => 'When you gave it';

  @override
  String get roundSendForCheck => 'Send for checking';

  @override
  String roundSentThanks(String who) {
    return 'Thank you. $who checks it and confirms. We send you a message when it is done.';
  }

  @override
  String get roundWalletHint =>
      'Pay from your mobile wallet. It is confirmed at once: no receipt or screenshot needed.';

  @override
  String get roundShowReceipt => 'Show receipt';

  @override
  String get roundHideReceipt => 'Hide receipt';

  @override
  String roundCheckedBy(String who) {
    return '$who checks it and confirms. Until then it shows as being checked.';
  }

  @override
  String get ruleDeadline => 'Payment deadline';

  @override
  String ruleDeadlineSameDay(String time) {
    return 'The day each round opens, by $time';
  }

  @override
  String ruleDeadlineNextDay(String time) {
    return 'The day after each round opens, by $time';
  }

  @override
  String ruleDeadlineDays(String days, String time) {
    return '$days days after each round opens, by $time';
  }

  @override
  String get ruleGraceNone => 'As soon as the deadline passes';

  @override
  String get ruleGraceOne => '1 hour after the deadline';

  @override
  String ruleGraceAfter(String hours) {
    return '$hours hours after the deadline';
  }

  @override
  String get ruleLateFeeNone => 'None';

  @override
  String ruleLateFeeFixed(String amount) {
    return '$amount for each late payment';
  }

  @override
  String ruleLateFeePercent(String percent) {
    return '$percent% of the late payment';
  }

  @override
  String get comingSoon => 'Coming soon';

  @override
  String get errAfterMidnight => 'Pick a time after 00:00: the round starts at midnight';

  @override
  String get errPayoutNextDay =>
      'Hand over the pot at least 1 day after. It is paid at 09:00, and on the same day that is before payments are late.';

  @override
  String get errPayoutTooLate => 'Too late: the next round\'s payment is due before then. Use fewer days.';

  @override
  String get errGraceTooLong =>
      'Too long: the pot would be handed over after the next round\'s payment is due. Use fewer hours.';

  @override
  String get errorScheduleInvalid =>
      'The deadline, extra time and hand-over day do not fit together. Check the notes under them, or hand over the pot 1 day later.';

  @override
  String get errorModeNotAvailable => 'Digital Ekub does not collect the money yet. Choose \"Keeps the record\".';

  @override
  String get errorPlanLimit => 'Your plan does not allow another Ekub. Choose a bigger plan or close one first.';

  @override
  String get errorGroupState => 'This Ekub can no longer be changed this way.';

  @override
  String get errorChangedMeanwhile => 'Someone changed this Ekub meanwhile. Open it again and redo your change.';

  @override
  String get langEnglish => 'English';

  @override
  String get langAmharic => 'Amharic';

  @override
  String get langOromo => 'Afaan Oromo';

  @override
  String agreementTranslated(String language) {
    return 'The organiser chose $language. This is the same agreement in your language.';
  }

  @override
  String agreementWrittenIn(String language) {
    return 'Written by the organiser in $language.';
  }

  @override
  String get placeMovedConfirm =>
      'Your place in the payout order changed after you signed. Check it and confirm your place again. You do not need to sign again.';

  @override
  String get rulesChangedSignAgain => 'The rules changed after you signed. Read them and sign again.';

  @override
  String get orderBeforeSigning =>
      'Best set before members sign. Signatures stay; only a member whose round you move later is asked to confirm their place again.';

  @override
  String get checkerMember => 'Another member of the Ekub';

  @override
  String checkerOrganizerNamed(String name) {
    return '$name, the organizer';
  }

  @override
  String checkerRecipientNamed(String name) {
    return '$name, who receives this round';
  }

  @override
  String get accountOfOrganizer => 'The organizer’s account';

  @override
  String get accountOfRecipient => 'The account of this round’s receiver';

  @override
  String get accountOfCompany => 'Digital Ekub’s account';

  @override
  String roundApprovedBy(String who) {
    return '$who checks that the money arrived and approves your payment.';
  }

  @override
  String get ownShareTitle => 'Your own share';

  @override
  String get ownShareOrganizer =>
      'You collect this Ekub’s money, so your share stays with you. There is nothing to send.';

  @override
  String get ownShareRecipient =>
      'This round’s pot comes to you, so your share stays with you. There is nothing to send.';

  @override
  String get ownShareMark => 'Mark my share as paid';

  @override
  String get ownShareNobody => 'Nobody needs to confirm it. It shows as paid to everyone in the Ekub.';

  @override
  String get ownShareDone => 'Your share is marked as paid. The other members see it as paid.';

  @override
  String get confirmTitle => 'Did this money reach you?';

  @override
  String confirmSaysPaid(String name) {
    return '$name says they paid you';
  }

  @override
  String get confirmReference => 'Transaction ID';

  @override
  String get confirmNoneGiven => 'None given';

  @override
  String get confirmAmount => 'Amount';

  @override
  String get confirmHow => 'How';

  @override
  String get confirmSentTo => 'Sent to your account';

  @override
  String get confirmRisk => 'Look at this one carefully: something about it is unusual.';

  @override
  String get confirmCheckFirst => 'Open your bank or wallet and check that this money arrived before you answer.';

  @override
  String get confirmNo => 'No';

  @override
  String get confirmYes => 'Yes, I received it';

  @override
  String confirmWhyTitle(String name) {
    return 'What is wrong? $name will see this.';
  }

  @override
  String get confirmWhyHint => 'For example: no money arrived, or a different amount';

  @override
  String get confirmNoSend => 'No, I did not receive it';

  @override
  String confirmDoneYes(String name) {
    return 'Thank you. $name’s payment is confirmed.';
  }

  @override
  String confirmDoneNo(String name) {
    return 'Sent. $name sees your reason and can send it again.';
  }

  @override
  String get confirmOpenProof => 'Open the proof they sent';

  @override
  String get confirmShot => 'Screenshot of the transfer';

  @override
  String get confirmShotTap => 'Tap to see it full size';

  @override
  String potPaidOf(String n, String total) {
    return '$n of $total paid';
  }

  @override
  String get potPaidWord => 'paid';

  @override
  String potRound(String n) {
    return 'Round $n pot';
  }

  @override
  String potOfCollected(String total) {
    return 'of $total collected';
  }

  @override
  String get potAllPaid => 'Everyone has paid.';

  @override
  String potAllPaidGoesTo(String name) {
    return 'Everyone has paid. The pot goes to $name now.';
  }

  @override
  String get potNoReceiver => 'Receiver not set yet';

  @override
  String potReceives(String name) {
    return '$name receives this round.';
  }

  @override
  String get potWhoPaid => 'Who has paid';

  @override
  String potHandOverBy(String date) {
    return 'Pot handed over as soon as everyone has paid, by $date at the latest';
  }

  @override
  String get potFullToday => 'Today’s pot is full';

  @override
  String get potFullWeek => 'This week’s pot is full';

  @override
  String get potFullMonth => 'This month’s pot is full';

  @override
  String get potFullRound => 'This round’s pot is full';

  @override
  String get potHearAgain => 'Hear it again';

  @override
  String get dayMonday => 'Monday';

  @override
  String get dayTuesday => 'Tuesday';

  @override
  String get dayWednesday => 'Wednesday';

  @override
  String get dayThursday => 'Thursday';

  @override
  String get dayFriday => 'Friday';

  @override
  String get daySaturday => 'Saturday';

  @override
  String get daySunday => 'Sunday';

  @override
  String get moneyEveryone => 'Everyone\'s payments';

  @override
  String get moneyPotsTitle => 'Pots handed over';

  @override
  String get moneyConfirmedStaff => 'Confirmed by Digital Ekub staff';

  @override
  String get moneyConfirmedProvider => 'Confirmed by the payment provider';

  @override
  String get moneyConfirmedOwn => 'Own share: nobody else needed to confirm';

  @override
  String moneyConfirmedRecipient(String name) {
    return 'Confirmed by $name, who received this round';
  }

  @override
  String moneyConfirmedOrganizer(String name) {
    return 'Confirmed by $name, the organizer';
  }

  @override
  String moneyNotReceived(String reason) {
    return 'Not received: $reason';
  }

  @override
  String get moneyStatusConfirmed => 'Confirmed';

  @override
  String get moneyStatusPending => 'Being checked';

  @override
  String get moneyStatusRejected => 'Rejected';

  @override
  String get moneyStatusReversed => 'Reversed';

  @override
  String moneyRoundConfirmed(String amount) {
    return '$amount confirmed';
  }

  @override
  String get moneyScreenshot => 'Screenshot';

  @override
  String get moneyMethodInApp => 'In the app';

  @override
  String get potStatusWaiting => 'Not sent yet';

  @override
  String get potStatusSent => 'Sent, waiting for the receiver';

  @override
  String get potStatusReceived => 'Received';

  @override
  String get potStatusRefused => 'Refused';

  @override
  String get potStatusFailed => 'Did not go through';

  @override
  String get potDirect => 'Members paid the receiver directly';

  @override
  String potSentOn(String date) {
    return 'Sent $date';
  }

  @override
  String potAskedOn(String date) {
    return 'Asked $date';
  }

  @override
  String potReceiverConfirmed(String date) {
    return 'The receiver confirmed on $date';
  }

  @override
  String get sheetTitle => 'Payment table';

  @override
  String get sheetEntryBody => 'Every member and every round on one sheet. Download it for Excel.';

  @override
  String get sheetStatePaid => 'Paid';

  @override
  String get sheetStateChecking => 'Being checked';

  @override
  String get sheetStateLate => 'Late';

  @override
  String get sheetStateDue => 'Not paid';

  @override
  String get sheetStateUpcoming => 'Not due yet';

  @override
  String get sheetStateExcused => 'Excused';

  @override
  String get sheetStateRejected => 'Not received';

  @override
  String get sheetFilterAll => 'Every status';

  @override
  String get sheetNowToday => 'Today';

  @override
  String get sheetNowWeek => 'This week';

  @override
  String get sheetNowTwoWeeks => 'These two weeks';

  @override
  String get sheetNowMonth => 'This month';

  @override
  String get sheetNow => 'Now';

  @override
  String sheetRoundOf(String n, String total) {
    return 'round $n of $total';
  }

  @override
  String sheetPayBy(String date) {
    return 'Pay by $date';
  }

  @override
  String sheetPotTo(String name) {
    return 'The pot goes to $name';
  }

  @override
  String get sheetCountPaid => 'paid';

  @override
  String get sheetCountChecking => 'being checked';

  @override
  String get sheetCountLate => 'late';

  @override
  String get sheetCountDue => 'not paid yet';

  @override
  String get sheetEveryRound => 'Every round';

  @override
  String get sheetMemberHint => 'Member name';

  @override
  String get sheetTicksOnly => 'Ticks only';

  @override
  String get sheetDownload => 'Download for Excel';

  @override
  String get sheetNobody => 'Nobody matches these filters.';

  @override
  String get sheetConfirmedRow => 'Confirmed';

  @override
  String get sheetMember => 'Member';

  @override
  String get sheetTurn => 'Turn';

  @override
  String sheetCsvRound(String n, String date) {
    return 'Round $n, pay by $date';
  }

  @override
  String get sheetCsvId => 'ID';

  @override
  String sheetCsvBy(String name) {
    return 'checked by $name';
  }

  @override
  String get sheetHint =>
      'Amounts are in ETB. A box turns green by itself when you answer Yes to “Did this money reach you?”.';

  @override
  String get sheetToPay => 'To pay';

  @override
  String get sheetPaidAmount => 'Paid';

  @override
  String get sheetSentOn => 'Sent on';

  @override
  String get sheetChecked => 'Checked';

  @override
  String get sheetReason => 'Reason';

  @override
  String get sheetOwnShare => 'Own share';

  @override
  String get sheetStaff => 'Staff';

  @override
  String get sheetNoRounds => 'No rounds yet';

  @override
  String get sheetNoRoundsBody => 'The table fills in once the Ekub starts.';

  @override
  String get sheetShareFailed => 'The file could not be shared. Try again.';

  @override
  String get sheetLegendPaid => 'Paid and confirmed';

  @override
  String get sheetLegendChecking => 'Sent, being checked';

  @override
  String get sheetLegendLate => 'Late or not received';

  @override
  String payOfRoundDay(String n, String total) {
    return 'Day $n of $total';
  }

  @override
  String payOfRoundWeek(String n, String total) {
    return 'Week $n of $total';
  }

  @override
  String payOfRoundMonth(String n, String total) {
    return 'Month $n of $total';
  }

  @override
  String payOfRoundPayment(String n, String total) {
    return 'Payment $n of $total';
  }

  @override
  String get potCycleEach => 'The pot goes out after every payment.';

  @override
  String potCycleDays(String n) {
    return 'Members pay every day; the pot goes out every $n days.';
  }

  @override
  String potCycleWeeks(String n) {
    return 'Members pay every week; the pot goes out every $n weeks.';
  }

  @override
  String potCycleBiweekly(String n) {
    return 'Members pay every two weeks; the pot goes out every $n weeks.';
  }

  @override
  String potCycleMonths(String n) {
    return 'Members pay every month; the pot goes out every $n months.';
  }

  @override
  String get potEveryEach => 'With each payment';

  @override
  String potEveryDays(String n) {
    return 'Every $n days';
  }

  @override
  String potEveryWeeks(String n) {
    return 'Every $n weeks';
  }

  @override
  String potEveryMonths(String n) {
    return 'Every $n months';
  }

  @override
  String get potFullYear => 'This year’s pot is full';

  @override
  String get potGoesOut => 'The pot goes out';

  @override
  String get errPaymentsPerRound => 'Choose from 1 to 12 payments';

  @override
  String get errPublicCompany => 'In a public Ekub members pay Digital Ekub’s account';

  @override
  String get visPublicCompanyBody => 'Listed in Discover after a review. Members pay Digital Ekub’s account.';

  @override
  String get visPublicLocked => 'Opens once Digital Ekub’s account takes payments.';

  @override
  String get publicPaysCompany =>
      'Public Ekubs always pay Digital Ekub, never the organizer. Digital Ekub’s finance team checks each payment and pays each pot.';

  @override
  String payOpensOn(String date) {
    return 'Paying opens on $date. We remind you before it is due.';
  }

  @override
  String get whenPotGoesOut => 'When the pot goes out';

  @override
  String get runByDigitalEkub => 'Run by Digital Ekub';

  @override
  String csvPaymentColumn(String round, String payment) {
    return 'Round $round, $payment';
  }
}
