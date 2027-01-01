import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:material_ui/material_ui.dart' show GlobalMaterialLocalizations;
import 'package:intl/intl.dart' as intl;

import 'app_localizations_am.dart';
import 'app_localizations_en.dart';
import 'app_localizations_om.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'l10n/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale) : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const LocalizationsDelegate<AppLocalizations> delegate = _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegates.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates = <LocalizationsDelegate<dynamic>>[
    delegate,
    ...GlobalMaterialLocalizations.delegates,
  ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[Locale('am'), Locale('en'), Locale('om')];

  /// No description provided for @appTitle.
  ///
  /// In en, this message translates to:
  /// **'Digital Ekub'**
  String get appTitle;

  /// No description provided for @signIn.
  ///
  /// In en, this message translates to:
  /// **'Sign in'**
  String get signIn;

  /// No description provided for @createAccount.
  ///
  /// In en, this message translates to:
  /// **'Create an account'**
  String get createAccount;

  /// No description provided for @resetPin.
  ///
  /// In en, this message translates to:
  /// **'Reset your PIN'**
  String get resetPin;

  /// No description provided for @forgotPin.
  ///
  /// In en, this message translates to:
  /// **'Forgot your PIN?'**
  String get forgotPin;

  /// No description provided for @phoneLabel.
  ///
  /// In en, this message translates to:
  /// **'Phone number'**
  String get phoneLabel;

  /// No description provided for @phoneHint.
  ///
  /// In en, this message translates to:
  /// **'09xx xxx xxx'**
  String get phoneHint;

  /// No description provided for @pinLabel.
  ///
  /// In en, this message translates to:
  /// **'PIN'**
  String get pinLabel;

  /// No description provided for @newPinLabel.
  ///
  /// In en, this message translates to:
  /// **'Choose a 6-digit PIN'**
  String get newPinLabel;

  /// No description provided for @confirmPinLabel.
  ///
  /// In en, this message translates to:
  /// **'Repeat the PIN'**
  String get confirmPinLabel;

  /// No description provided for @otpLabel.
  ///
  /// In en, this message translates to:
  /// **'SMS code'**
  String get otpLabel;

  /// No description provided for @otpSent.
  ///
  /// In en, this message translates to:
  /// **'We sent a 6-digit code by SMS.'**
  String get otpSent;

  /// No description provided for @newDeviceOtp.
  ///
  /// In en, this message translates to:
  /// **'This phone is new to your account. Enter the code we sent by SMS.'**
  String get newDeviceOtp;

  /// No description provided for @verify.
  ///
  /// In en, this message translates to:
  /// **'Verify'**
  String get verify;

  /// No description provided for @continueLabel.
  ///
  /// In en, this message translates to:
  /// **'Continue'**
  String get continueLabel;

  /// No description provided for @savePin.
  ///
  /// In en, this message translates to:
  /// **'Save PIN'**
  String get savePin;

  /// No description provided for @acceptTerms.
  ///
  /// In en, this message translates to:
  /// **'I accept the terms of service and the privacy notice'**
  String get acceptTerms;

  /// No description provided for @language.
  ///
  /// In en, this message translates to:
  /// **'Language'**
  String get language;

  /// No description provided for @pinChanged.
  ///
  /// In en, this message translates to:
  /// **'Your PIN was changed. Sign in with the new PIN.'**
  String get pinChanged;

  /// No description provided for @sessionEnded.
  ///
  /// In en, this message translates to:
  /// **'You were signed out. Please sign in again.'**
  String get sessionEnded;

  /// No description provided for @invalidPhone.
  ///
  /// In en, this message translates to:
  /// **'Enter an Ethiopian mobile number, for example 0911 234 567.'**
  String get invalidPhone;

  /// No description provided for @invalidPin.
  ///
  /// In en, this message translates to:
  /// **'Enter 6 digits.'**
  String get invalidPin;

  /// No description provided for @pinsDiffer.
  ///
  /// In en, this message translates to:
  /// **'The two PINs are different.'**
  String get pinsDiffer;

  /// No description provided for @invalidOtp.
  ///
  /// In en, this message translates to:
  /// **'Enter the 6-digit code.'**
  String get invalidOtp;

  /// No description provided for @mustAcceptTerms.
  ///
  /// In en, this message translates to:
  /// **'Accept the terms to continue.'**
  String get mustAcceptTerms;

  /// No description provided for @navHome.
  ///
  /// In en, this message translates to:
  /// **'Home'**
  String get navHome;

  /// No description provided for @navEkubs.
  ///
  /// In en, this message translates to:
  /// **'Ekubs'**
  String get navEkubs;

  /// No description provided for @navInbox.
  ///
  /// In en, this message translates to:
  /// **'Inbox'**
  String get navInbox;

  /// No description provided for @navProfile.
  ///
  /// In en, this message translates to:
  /// **'Profile'**
  String get navProfile;

  /// No description provided for @retry.
  ///
  /// In en, this message translates to:
  /// **'Try again'**
  String get retry;

  /// No description provided for @cancel.
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get cancel;

  /// No description provided for @confirm.
  ///
  /// In en, this message translates to:
  /// **'Confirm'**
  String get confirm;

  /// No description provided for @save.
  ///
  /// In en, this message translates to:
  /// **'Save'**
  String get save;

  /// No description provided for @close.
  ///
  /// In en, this message translates to:
  /// **'Close'**
  String get close;

  /// No description provided for @send.
  ///
  /// In en, this message translates to:
  /// **'Send'**
  String get send;

  /// No description provided for @seeAll.
  ///
  /// In en, this message translates to:
  /// **'See all'**
  String get seeAll;

  /// No description provided for @emptyList.
  ///
  /// In en, this message translates to:
  /// **'Nothing here yet.'**
  String get emptyList;

  /// No description provided for @offlineBanner.
  ///
  /// In en, this message translates to:
  /// **'You\'re offline. Showing saved information.'**
  String get offlineBanner;

  /// No description provided for @signOut.
  ///
  /// In en, this message translates to:
  /// **'Sign out'**
  String get signOut;

  /// No description provided for @signOutEverywhere.
  ///
  /// In en, this message translates to:
  /// **'Sign out on all devices'**
  String get signOutEverywhere;

  /// No description provided for @noteLabel.
  ///
  /// In en, this message translates to:
  /// **'Note (optional)'**
  String get noteLabel;

  /// No description provided for @dateLabel.
  ///
  /// In en, this message translates to:
  /// **'Date'**
  String get dateLabel;

  /// No description provided for @statusLabel.
  ///
  /// In en, this message translates to:
  /// **'Status'**
  String get statusLabel;

  /// No description provided for @homeGreeting.
  ///
  /// In en, this message translates to:
  /// **'Selam, {name}'**
  String homeGreeting(String name);

  /// No description provided for @homeGreetingNoName.
  ///
  /// In en, this message translates to:
  /// **'Selam'**
  String get homeGreetingNoName;

  /// No description provided for @overdue.
  ///
  /// In en, this message translates to:
  /// **'Overdue'**
  String get overdue;

  /// No description provided for @dueNow.
  ///
  /// In en, this message translates to:
  /// **'Due now'**
  String get dueNow;

  /// No description provided for @toConfirm.
  ///
  /// In en, this message translates to:
  /// **'Payments to confirm'**
  String get toConfirm;

  /// No description provided for @toConfirmHint.
  ///
  /// In en, this message translates to:
  /// **'A member recorded a payment made outside the app. Confirm it only if you received the money.'**
  String get toConfirmHint;

  /// No description provided for @myEkubs.
  ///
  /// In en, this message translates to:
  /// **'My Ekubs'**
  String get myEkubs;

  /// No description provided for @ekubsTitle.
  ///
  /// In en, this message translates to:
  /// **'My Ekubs'**
  String get ekubsTitle;

  /// No description provided for @joinWithCode.
  ///
  /// In en, this message translates to:
  /// **'Join with an invitation'**
  String get joinWithCode;

  /// No description provided for @organizedBy.
  ///
  /// In en, this message translates to:
  /// **'Organised by {name}'**
  String organizedBy(String name);

  /// No description provided for @membersCount.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 member} other{{count} members}}'**
  String membersCount(num count);

  /// No description provided for @roundNumber.
  ///
  /// In en, this message translates to:
  /// **'Round {number}'**
  String roundNumber(String number);

  /// No description provided for @payNow.
  ///
  /// In en, this message translates to:
  /// **'Pay'**
  String get payNow;

  /// No description provided for @nothingToPay.
  ///
  /// In en, this message translates to:
  /// **'Nothing to pay right now'**
  String get nothingToPay;

  /// No description provided for @trackNow.
  ///
  /// In en, this message translates to:
  /// **'Round {number} of {total}'**
  String trackNow(String number, String total);

  /// No description provided for @trackRounds.
  ///
  /// In en, this message translates to:
  /// **'{total} rounds'**
  String trackRounds(String total);

  /// No description provided for @trackMine.
  ///
  /// In en, this message translates to:
  /// **'Your turn is round {number}'**
  String trackMine(String number);

  /// No description provided for @payoutPerRound.
  ///
  /// In en, this message translates to:
  /// **'Payout per round'**
  String get payoutPerRound;

  /// No description provided for @rounds.
  ///
  /// In en, this message translates to:
  /// **'Rounds'**
  String get rounds;

  /// No description provided for @members.
  ///
  /// In en, this message translates to:
  /// **'Members'**
  String get members;

  /// No description provided for @payments.
  ///
  /// In en, this message translates to:
  /// **'Payments'**
  String get payments;

  /// No description provided for @announcements.
  ///
  /// In en, this message translates to:
  /// **'Announcements'**
  String get announcements;

  /// No description provided for @rules.
  ///
  /// In en, this message translates to:
  /// **'Rules'**
  String get rules;

  /// No description provided for @recipient.
  ///
  /// In en, this message translates to:
  /// **'Recipient'**
  String get recipient;

  /// No description provided for @collected.
  ///
  /// In en, this message translates to:
  /// **'Collected'**
  String get collected;

  /// No description provided for @actionConfirm.
  ///
  /// In en, this message translates to:
  /// **'Confirm membership'**
  String get actionConfirm;

  /// No description provided for @actionExit.
  ///
  /// In en, this message translates to:
  /// **'Leave this Ekub'**
  String get actionExit;

  /// No description provided for @actionInvite.
  ///
  /// In en, this message translates to:
  /// **'Invite members'**
  String get actionInvite;

  /// No description provided for @actionSubmit.
  ///
  /// In en, this message translates to:
  /// **'Submit for review'**
  String get actionSubmit;

  /// No description provided for @actionActivate.
  ///
  /// In en, this message translates to:
  /// **'Start the Ekub'**
  String get actionActivate;

  /// No description provided for @actionPostAnnouncement.
  ///
  /// In en, this message translates to:
  /// **'Post an announcement'**
  String get actionPostAnnouncement;

  /// No description provided for @actionCancel.
  ///
  /// In en, this message translates to:
  /// **'Cancel the Ekub'**
  String get actionCancel;

  /// No description provided for @confirmMembershipHint.
  ///
  /// In en, this message translates to:
  /// **'By confirming you agree to this Ekub\'s rules as shown.'**
  String get confirmMembershipHint;

  /// No description provided for @exitHint.
  ///
  /// In en, this message translates to:
  /// **'You can leave only while the Ekub has not started.'**
  String get exitHint;

  /// No description provided for @announcementTitle.
  ///
  /// In en, this message translates to:
  /// **'Title'**
  String get announcementTitle;

  /// No description provided for @announcementBody.
  ///
  /// In en, this message translates to:
  /// **'Message'**
  String get announcementBody;

  /// No description provided for @contributionTitle.
  ///
  /// In en, this message translates to:
  /// **'Round {number} contribution'**
  String contributionTitle(String number);

  /// No description provided for @contributionsTitle.
  ///
  /// In en, this message translates to:
  /// **'Contributions'**
  String get contributionsTitle;

  /// No description provided for @amountDue.
  ///
  /// In en, this message translates to:
  /// **'Amount due'**
  String get amountDue;

  /// No description provided for @lateFee.
  ///
  /// In en, this message translates to:
  /// **'Late fee'**
  String get lateFee;

  /// No description provided for @totalDue.
  ///
  /// In en, this message translates to:
  /// **'Total due'**
  String get totalDue;

  /// No description provided for @dueAt.
  ///
  /// In en, this message translates to:
  /// **'Due'**
  String get dueAt;

  /// No description provided for @graceEndsAt.
  ///
  /// In en, this message translates to:
  /// **'Grace period ends'**
  String get graceEndsAt;

  /// No description provided for @payWith.
  ///
  /// In en, this message translates to:
  /// **'Pay with {provider}'**
  String payWith(String provider);

  /// No description provided for @payerAccount.
  ///
  /// In en, this message translates to:
  /// **'Paying account (phone number)'**
  String get payerAccount;

  /// No description provided for @recordOffPlatform.
  ///
  /// In en, this message translates to:
  /// **'I paid outside the app'**
  String get recordOffPlatform;

  /// No description provided for @offPlatformHint.
  ///
  /// In en, this message translates to:
  /// **'This Ekub collects money outside the app. Pay the collector as agreed, then record it here; the recipient or organiser confirms it.'**
  String get offPlatformHint;

  /// No description provided for @paidAt.
  ///
  /// In en, this message translates to:
  /// **'Paid on'**
  String get paidAt;

  /// No description provided for @methodLabel.
  ///
  /// In en, this message translates to:
  /// **'How you paid'**
  String get methodLabel;

  /// No description provided for @methodCash.
  ///
  /// In en, this message translates to:
  /// **'Cash'**
  String get methodCash;

  /// No description provided for @methodBank.
  ///
  /// In en, this message translates to:
  /// **'Bank transfer'**
  String get methodBank;

  /// No description provided for @methodMobileMoney.
  ///
  /// In en, this message translates to:
  /// **'Mobile money'**
  String get methodMobileMoney;

  /// No description provided for @referenceLabel.
  ///
  /// In en, this message translates to:
  /// **'Reference (optional)'**
  String get referenceLabel;

  /// No description provided for @paymentStarted.
  ///
  /// In en, this message translates to:
  /// **'Payment started. Finish it in the payment app; this page updates when it settles.'**
  String get paymentStarted;

  /// No description provided for @paymentRecorded.
  ///
  /// In en, this message translates to:
  /// **'Recorded. It counts once it is confirmed.'**
  String get paymentRecorded;

  /// No description provided for @receipt.
  ///
  /// In en, this message translates to:
  /// **'Receipt'**
  String get receipt;

  /// No description provided for @receiptNumber.
  ///
  /// In en, this message translates to:
  /// **'Receipt number'**
  String get receiptNumber;

  /// No description provided for @confirmReceived.
  ///
  /// In en, this message translates to:
  /// **'I received it'**
  String get confirmReceived;

  /// No description provided for @denyReceived.
  ///
  /// In en, this message translates to:
  /// **'I did not receive it'**
  String get denyReceived;

  /// No description provided for @payoutTitle.
  ///
  /// In en, this message translates to:
  /// **'Round {number} payout'**
  String payoutTitle(String number);

  /// No description provided for @confirmPayout.
  ///
  /// In en, this message translates to:
  /// **'I received the payout'**
  String get confirmPayout;

  /// No description provided for @reportPayoutMissing.
  ///
  /// In en, this message translates to:
  /// **'I did not receive it'**
  String get reportPayoutMissing;

  /// No description provided for @inboxTitle.
  ///
  /// In en, this message translates to:
  /// **'Inbox'**
  String get inboxTitle;

  /// No description provided for @markAllRead.
  ///
  /// In en, this message translates to:
  /// **'Mark all as read'**
  String get markAllRead;

  /// No description provided for @joinTitle.
  ///
  /// In en, this message translates to:
  /// **'Join with an invitation'**
  String get joinTitle;

  /// No description provided for @invitationCode.
  ///
  /// In en, this message translates to:
  /// **'Invitation code or link'**
  String get invitationCode;

  /// No description provided for @preview.
  ///
  /// In en, this message translates to:
  /// **'Preview'**
  String get preview;

  /// No description provided for @acceptAndJoin.
  ///
  /// In en, this message translates to:
  /// **'Accept and join'**
  String get acceptAndJoin;

  /// No description provided for @agreementTitle.
  ///
  /// In en, this message translates to:
  /// **'The agreement'**
  String get agreementTitle;

  /// No description provided for @profileTitle.
  ///
  /// In en, this message translates to:
  /// **'Profile'**
  String get profileTitle;

  /// No description provided for @kycLevel.
  ///
  /// In en, this message translates to:
  /// **'Verification level {level}'**
  String kycLevel(String level);

  /// No description provided for @sessions.
  ///
  /// In en, this message translates to:
  /// **'Signed-in sessions'**
  String get sessions;

  /// No description provided for @devices.
  ///
  /// In en, this message translates to:
  /// **'Trusted devices'**
  String get devices;

  /// No description provided for @thisDevice.
  ///
  /// In en, this message translates to:
  /// **'This device'**
  String get thisDevice;

  /// No description provided for @endSession.
  ///
  /// In en, this message translates to:
  /// **'End'**
  String get endSession;

  /// No description provided for @forgetDevice.
  ///
  /// In en, this message translates to:
  /// **'Forget'**
  String get forgetDevice;

  /// No description provided for @payoutAccounts.
  ///
  /// In en, this message translates to:
  /// **'Payout accounts'**
  String get payoutAccounts;

  /// No description provided for @organizerDashboard.
  ///
  /// In en, this message translates to:
  /// **'Organiser dashboard'**
  String get organizerDashboard;

  /// No description provided for @outstanding.
  ///
  /// In en, this message translates to:
  /// **'Outstanding payments'**
  String get outstanding;

  /// No description provided for @stepUpTitle.
  ///
  /// In en, this message translates to:
  /// **'Confirm it\'s you'**
  String get stepUpTitle;

  /// No description provided for @stepUpHint.
  ///
  /// In en, this message translates to:
  /// **'Enter your PIN to continue.'**
  String get stepUpHint;

  /// No description provided for @errorOffline.
  ///
  /// In en, this message translates to:
  /// **'Couldn\'t reach Digital Ekub. Check your connection. Trying again is safe: nothing is done twice.'**
  String get errorOffline;

  /// No description provided for @errorTimeout.
  ///
  /// In en, this message translates to:
  /// **'Digital Ekub took too long to answer. Trying again is safe: nothing is done twice.'**
  String get errorTimeout;

  /// No description provided for @errorUnknown.
  ///
  /// In en, this message translates to:
  /// **'Something went wrong. Please try again.'**
  String get errorUnknown;

  /// No description provided for @errorInvalidCredentials.
  ///
  /// In en, this message translates to:
  /// **'Wrong phone number or PIN.'**
  String get errorInvalidCredentials;

  /// No description provided for @errorAccountLocked.
  ///
  /// In en, this message translates to:
  /// **'Too many wrong attempts. Your account is locked for a while.'**
  String get errorAccountLocked;

  /// No description provided for @errorAccountSuspended.
  ///
  /// In en, this message translates to:
  /// **'This account is suspended. Contact support.'**
  String get errorAccountSuspended;

  /// No description provided for @errorOtpInvalid.
  ///
  /// In en, this message translates to:
  /// **'That code is not right.'**
  String get errorOtpInvalid;

  /// No description provided for @errorOtpExpired.
  ///
  /// In en, this message translates to:
  /// **'That code has expired. Request a new one.'**
  String get errorOtpExpired;

  /// No description provided for @errorOtpAttempts.
  ///
  /// In en, this message translates to:
  /// **'Too many wrong codes. Request a new one.'**
  String get errorOtpAttempts;

  /// No description provided for @errorOtpResend.
  ///
  /// In en, this message translates to:
  /// **'Wait a moment before asking for another code.'**
  String get errorOtpResend;

  /// No description provided for @errorPhoneRegistered.
  ///
  /// In en, this message translates to:
  /// **'This phone number already has an account. Sign in instead.'**
  String get errorPhoneRegistered;

  /// No description provided for @errorWeakPin.
  ///
  /// In en, this message translates to:
  /// **'That PIN is too easy to guess. Avoid repeated or sequential digits.'**
  String get errorWeakPin;

  /// No description provided for @errorInvalidPhone.
  ///
  /// In en, this message translates to:
  /// **'That phone number is not valid.'**
  String get errorInvalidPhone;

  /// No description provided for @errorRateLimited.
  ///
  /// In en, this message translates to:
  /// **'Too many attempts. Wait a few minutes and try again.'**
  String get errorRateLimited;

  /// No description provided for @errorStepExpired.
  ///
  /// In en, this message translates to:
  /// **'This step expired. Please start again.'**
  String get errorStepExpired;

  /// No description provided for @errorSessionRevoked.
  ///
  /// In en, this message translates to:
  /// **'You were signed out. Please sign in again.'**
  String get errorSessionRevoked;

  /// No description provided for @errorKycLevel.
  ///
  /// In en, this message translates to:
  /// **'Verify your identity to a higher level first.'**
  String get errorKycLevel;

  /// No description provided for @errorGroupFull.
  ///
  /// In en, this message translates to:
  /// **'This Ekub is full.'**
  String get errorGroupFull;

  /// No description provided for @errorAlreadyMember.
  ///
  /// In en, this message translates to:
  /// **'You are already a member of this Ekub.'**
  String get errorAlreadyMember;

  /// No description provided for @errorInvitationNotFound.
  ///
  /// In en, this message translates to:
  /// **'That invitation was not found.'**
  String get errorInvitationNotFound;

  /// No description provided for @errorInvitationExpired.
  ///
  /// In en, this message translates to:
  /// **'That invitation has expired. Ask the organiser for a new one.'**
  String get errorInvitationExpired;

  /// No description provided for @errorAgreementChanged.
  ///
  /// In en, this message translates to:
  /// **'The rules changed since you opened them. Review them again.'**
  String get errorAgreementChanged;

  /// No description provided for @errorAlreadySettled.
  ///
  /// In en, this message translates to:
  /// **'This contribution is already paid.'**
  String get errorAlreadySettled;

  /// No description provided for @errorPaymentInProgress.
  ///
  /// In en, this message translates to:
  /// **'A payment for this is already in progress.'**
  String get errorPaymentInProgress;

  /// No description provided for @errorProviderUnavailable.
  ///
  /// In en, this message translates to:
  /// **'That payment service is not available right now. Try again later.'**
  String get errorProviderUnavailable;

  /// No description provided for @errorExitNotAllowed.
  ///
  /// In en, this message translates to:
  /// **'This Ekub\'s rules do not allow leaving now.'**
  String get errorExitNotAllowed;

  /// No description provided for @errorUnavailable.
  ///
  /// In en, this message translates to:
  /// **'Digital Ekub is busy. Try again in a moment.'**
  String get errorUnavailable;

  /// No description provided for @errorValidation.
  ///
  /// In en, this message translates to:
  /// **'Check the highlighted fields.'**
  String get errorValidation;

  /// No description provided for @errorNotFound.
  ///
  /// In en, this message translates to:
  /// **'This was not found. It may have been removed.'**
  String get errorNotFound;

  /// No description provided for @errorForbidden.
  ///
  /// In en, this message translates to:
  /// **'You can\'t do this.'**
  String get errorForbidden;

  /// No description provided for @errorInProgress.
  ///
  /// In en, this message translates to:
  /// **'This is already being processed. Check again in a moment.'**
  String get errorInProgress;

  /// No description provided for @errorPayoutsPaused.
  ///
  /// In en, this message translates to:
  /// **'Payouts are paused for now. Your money is safe.'**
  String get errorPayoutsPaused;

  /// No description provided for @errorAttestationClosed.
  ///
  /// In en, this message translates to:
  /// **'This payment can no longer be confirmed here.'**
  String get errorAttestationClosed;

  /// No description provided for @ruleFrequency.
  ///
  /// In en, this message translates to:
  /// **'How often'**
  String get ruleFrequency;

  /// No description provided for @ruleMaxMembers.
  ///
  /// In en, this message translates to:
  /// **'Members'**
  String get ruleMaxMembers;

  /// No description provided for @ruleStart.
  ///
  /// In en, this message translates to:
  /// **'Starts'**
  String get ruleStart;

  /// No description provided for @ruleGrace.
  ///
  /// In en, this message translates to:
  /// **'Grace period'**
  String get ruleGrace;

  /// No description provided for @ruleGraceHours.
  ///
  /// In en, this message translates to:
  /// **'{hours} hours'**
  String ruleGraceHours(String hours);

  /// No description provided for @rulePayoutOrder.
  ///
  /// In en, this message translates to:
  /// **'Payout order'**
  String get rulePayoutOrder;

  /// No description provided for @ruleCollector.
  ///
  /// In en, this message translates to:
  /// **'Collected by'**
  String get ruleCollector;

  /// No description provided for @ruleShortfall.
  ///
  /// In en, this message translates to:
  /// **'If a round is short'**
  String get ruleShortfall;

  /// No description provided for @ruleMinKyc.
  ///
  /// In en, this message translates to:
  /// **'Minimum verification'**
  String get ruleMinKyc;

  /// No description provided for @onboardSkip.
  ///
  /// In en, this message translates to:
  /// **'Skip'**
  String get onboardSkip;

  /// No description provided for @onboardNext.
  ///
  /// In en, this message translates to:
  /// **'Next'**
  String get onboardNext;

  /// No description provided for @onboardHaveAccount.
  ///
  /// In en, this message translates to:
  /// **'I already have an account'**
  String get onboardHaveAccount;

  /// No description provided for @onboardStep.
  ///
  /// In en, this message translates to:
  /// **'Page {number} of {total}'**
  String onboardStep(String number, String total);

  /// No description provided for @onboardCircleTitle.
  ///
  /// In en, this message translates to:
  /// **'Save together, with people you trust'**
  String get onboardCircleTitle;

  /// No description provided for @onboardCircleBody.
  ///
  /// In en, this message translates to:
  /// **'An Ekub is a circle of members who each put in the same amount every round. The rules are agreed once, and everyone sees them.'**
  String get onboardCircleBody;

  /// No description provided for @onboardRecordTitle.
  ///
  /// In en, this message translates to:
  /// **'Every payment, on the record'**
  String get onboardRecordTitle;

  /// No description provided for @onboardRecordBody.
  ///
  /// In en, this message translates to:
  /// **'Pay, then add your receipt. The collector confirms it, and the group can see who has paid this round.'**
  String get onboardRecordBody;

  /// No description provided for @onboardPotTitle.
  ///
  /// In en, this message translates to:
  /// **'Everyone receives the pot once'**
  String get onboardPotTitle;

  /// No description provided for @onboardPotBody.
  ///
  /// In en, this message translates to:
  /// **'One member each round, in the order the group agreed or by an open draw that anyone can check.'**
  String get onboardPotBody;

  /// No description provided for @guideLoginTitle.
  ///
  /// In en, this message translates to:
  /// **'Sign in with your phone'**
  String get guideLoginTitle;

  /// No description provided for @guideLoginBody.
  ///
  /// In en, this message translates to:
  /// **'Enter the phone number you registered with and your 6-digit PIN.'**
  String get guideLoginBody;

  /// No description provided for @guideLoginNewPhoneTitle.
  ///
  /// In en, this message translates to:
  /// **'A new phone gets a code'**
  String get guideLoginNewPhoneTitle;

  /// No description provided for @guideLoginNewPhoneBody.
  ///
  /// In en, this message translates to:
  /// **'The first time you sign in on a phone, we send a code by SMS to make sure it is you.'**
  String get guideLoginNewPhoneBody;

  /// No description provided for @guideLoginForgotTitle.
  ///
  /// In en, this message translates to:
  /// **'Forgot your PIN?'**
  String get guideLoginForgotTitle;

  /// No description provided for @guideLoginForgotBody.
  ///
  /// In en, this message translates to:
  /// **'Use the link below the button. We send a code by SMS and you choose a new PIN.'**
  String get guideLoginForgotBody;

  /// No description provided for @guideRegisterTitle.
  ///
  /// In en, this message translates to:
  /// **'Start with your phone number'**
  String get guideRegisterTitle;

  /// No description provided for @guideRegisterBody.
  ///
  /// In en, this message translates to:
  /// **'We send a code by SMS to check the number is yours. It takes three short steps.'**
  String get guideRegisterBody;

  /// No description provided for @guideRegisterPinTitle.
  ///
  /// In en, this message translates to:
  /// **'Then choose a PIN'**
  String get guideRegisterPinTitle;

  /// No description provided for @guideRegisterPinBody.
  ///
  /// In en, this message translates to:
  /// **'Six digits that only you know. You use it to sign in and to confirm payments.'**
  String get guideRegisterPinBody;

  /// No description provided for @guideResetTitle.
  ///
  /// In en, this message translates to:
  /// **'Choose a new PIN'**
  String get guideResetTitle;

  /// No description provided for @guideResetBody.
  ///
  /// In en, this message translates to:
  /// **'Enter your phone number. After the SMS code you choose a new PIN; your Ekubs and money stay as they are.'**
  String get guideResetBody;

  /// No description provided for @guidePayTitle.
  ///
  /// In en, this message translates to:
  /// **'What you owe'**
  String get guidePayTitle;

  /// No description provided for @guidePayBody.
  ///
  /// In en, this message translates to:
  /// **'The amount for this round and when it is due. A late fee is added only after the extra time ends.'**
  String get guidePayBody;

  /// No description provided for @guidePayHowTitle.
  ///
  /// In en, this message translates to:
  /// **'Pay your way'**
  String get guidePayHowTitle;

  /// No description provided for @guidePayHowBody.
  ///
  /// In en, this message translates to:
  /// **'Choose your wallet by its logo and enter its phone number. Then approve the payment in that wallet\'s app.'**
  String get guidePayHowBody;

  /// No description provided for @guidePayReceiptTitle.
  ///
  /// In en, this message translates to:
  /// **'Your receipt'**
  String get guidePayReceiptTitle;

  /// No description provided for @guidePayReceiptBody.
  ///
  /// In en, this message translates to:
  /// **'Once the payment is confirmed, a receipt appears here. Trying again is safe: nothing is paid twice.'**
  String get guidePayReceiptBody;

  /// No description provided for @reportProblem.
  ///
  /// In en, this message translates to:
  /// **'Report a problem'**
  String get reportProblem;

  /// No description provided for @payWithWhich.
  ///
  /// In en, this message translates to:
  /// **'Pay with'**
  String get payWithWhich;

  /// No description provided for @feeNote.
  ///
  /// In en, this message translates to:
  /// **'A service fee of {fee} is added.'**
  String feeNote(String fee);

  /// No description provided for @openPaymentPage.
  ///
  /// In en, this message translates to:
  /// **'Open the payment page'**
  String get openPaymentPage;

  /// No description provided for @guidePaymentsTitle.
  ///
  /// In en, this message translates to:
  /// **'All your payments'**
  String get guidePaymentsTitle;

  /// No description provided for @guidePaymentsBody.
  ///
  /// In en, this message translates to:
  /// **'Choose what to see: due now, late, being processed or already paid.'**
  String get guidePaymentsBody;

  /// No description provided for @guidePaymentsRowTitle.
  ///
  /// In en, this message translates to:
  /// **'Open one to pay'**
  String get guidePaymentsRowTitle;

  /// No description provided for @guidePaymentsRowBody.
  ///
  /// In en, this message translates to:
  /// **'Each row is one round of one Ekub. Tap it to pay or to see the receipt.'**
  String get guidePaymentsRowBody;

  /// No description provided for @processing.
  ///
  /// In en, this message translates to:
  /// **'Processing'**
  String get processing;

  /// No description provided for @paidWord.
  ///
  /// In en, this message translates to:
  /// **'Paid'**
  String get paidWord;

  /// No description provided for @all.
  ///
  /// In en, this message translates to:
  /// **'All'**
  String get all;

  /// No description provided for @paymentsNone.
  ///
  /// In en, this message translates to:
  /// **'Nothing here.'**
  String get paymentsNone;

  /// No description provided for @guideDiscoverTitle.
  ///
  /// In en, this message translates to:
  /// **'Find an Ekub'**
  String get guideDiscoverTitle;

  /// No description provided for @guideDiscoverBody.
  ///
  /// In en, this message translates to:
  /// **'Search by name, or choose how often you want to pay. Verified organisers have a blue tick.'**
  String get guideDiscoverBody;

  /// No description provided for @guideDiscoverCardTitle.
  ///
  /// In en, this message translates to:
  /// **'Compare at a glance'**
  String get guideDiscoverCardTitle;

  /// No description provided for @guideDiscoverCardBody.
  ///
  /// In en, this message translates to:
  /// **'What you pay, the pot in yellow, places left and the start date. Tap one for the full rules.'**
  String get guideDiscoverCardBody;

  /// No description provided for @discoverTitle.
  ///
  /// In en, this message translates to:
  /// **'Find an Ekub'**
  String get discoverTitle;

  /// No description provided for @discoverSearch.
  ///
  /// In en, this message translates to:
  /// **'Search by name'**
  String get discoverSearch;

  /// No description provided for @discoverVerified.
  ///
  /// In en, this message translates to:
  /// **'Verified organiser'**
  String get discoverVerified;

  /// No description provided for @myRequests.
  ///
  /// In en, this message translates to:
  /// **'Your requests'**
  String get myRequests;

  /// No description provided for @requestWaiting.
  ///
  /// In en, this message translates to:
  /// **'Waiting for the organiser'**
  String get requestWaiting;

  /// No description provided for @requestWaitlist.
  ///
  /// In en, this message translates to:
  /// **'On the waiting list, number {number}'**
  String requestWaitlist(String number);

  /// No description provided for @requestWithdrawn.
  ///
  /// In en, this message translates to:
  /// **'Request withdrawn.'**
  String get requestWithdrawn;

  /// No description provided for @requestWithdraw.
  ///
  /// In en, this message translates to:
  /// **'Withdraw'**
  String get requestWithdraw;

  /// No description provided for @discoverOpen.
  ///
  /// In en, this message translates to:
  /// **'Open to join'**
  String get discoverOpen;

  /// No description provided for @discoverNone.
  ///
  /// In en, this message translates to:
  /// **'No Ekub matches'**
  String get discoverNone;

  /// No description provided for @discoverNoneBody.
  ///
  /// In en, this message translates to:
  /// **'Try another name or remove a filter.'**
  String get discoverNoneBody;

  /// No description provided for @youPay.
  ///
  /// In en, this message translates to:
  /// **'You pay'**
  String get youPay;

  /// No description provided for @potLabel.
  ///
  /// In en, this message translates to:
  /// **'The pot'**
  String get potLabel;

  /// No description provided for @placesLeft.
  ///
  /// In en, this message translates to:
  /// **'{left} of {total} places left'**
  String placesLeft(String left, String total);

  /// No description provided for @startsOn.
  ///
  /// In en, this message translates to:
  /// **'Starts {date}'**
  String startsOn(String date);

  /// No description provided for @guideJoinPotTitle.
  ///
  /// In en, this message translates to:
  /// **'What you get'**
  String get guideJoinPotTitle;

  /// No description provided for @guideJoinPotBody.
  ///
  /// In en, this message translates to:
  /// **'The pot you receive on your turn, and what you pay each round.'**
  String get guideJoinPotBody;

  /// No description provided for @guideJoinRulesTitle.
  ///
  /// In en, this message translates to:
  /// **'The rules'**
  String get guideJoinRulesTitle;

  /// No description provided for @guideJoinRulesBody.
  ///
  /// In en, this message translates to:
  /// **'Read them, and the agreement. Asking to join means you accept them.'**
  String get guideJoinRulesBody;

  /// No description provided for @guideJoinCheckTitle.
  ///
  /// In en, this message translates to:
  /// **'Can you join?'**
  String get guideJoinCheckTitle;

  /// No description provided for @guideJoinCheckBody.
  ///
  /// In en, this message translates to:
  /// **'We check each requirement for you. If all are ticked, you can ask to join; the organiser answers.'**
  String get guideJoinCheckBody;

  /// No description provided for @canIJoin.
  ///
  /// In en, this message translates to:
  /// **'Can you join?'**
  String get canIJoin;

  /// No description provided for @askToJoin.
  ///
  /// In en, this message translates to:
  /// **'Ask to join'**
  String get askToJoin;

  /// No description provided for @verifyId.
  ///
  /// In en, this message translates to:
  /// **'Check my ID'**
  String get verifyId;

  /// No description provided for @applyHint.
  ///
  /// In en, this message translates to:
  /// **'The organiser sees your name, your ID level and how many Ekubs you have finished.'**
  String get applyHint;

  /// No description provided for @applyMessage.
  ///
  /// In en, this message translates to:
  /// **'A note to the organiser'**
  String get applyMessage;

  /// No description provided for @optional.
  ///
  /// In en, this message translates to:
  /// **'optional'**
  String get optional;

  /// No description provided for @applySent.
  ///
  /// In en, this message translates to:
  /// **'Request sent. The organiser will answer.'**
  String get applySent;

  /// No description provided for @orderJoin.
  ///
  /// In en, this message translates to:
  /// **'In the order members joined'**
  String get orderJoin;

  /// No description provided for @orderMine.
  ///
  /// In en, this message translates to:
  /// **'The organiser sets the order'**
  String get orderMine;

  /// No description provided for @orderAgreed.
  ///
  /// In en, this message translates to:
  /// **'Agreed by the members'**
  String get orderAgreed;

  /// No description provided for @collectTurn.
  ///
  /// In en, this message translates to:
  /// **'Paid straight to whoever\'s turn it is'**
  String get collectTurn;

  /// No description provided for @collectOrganizer.
  ///
  /// In en, this message translates to:
  /// **'Collected by the organiser'**
  String get collectOrganizer;

  /// No description provided for @shortWait.
  ///
  /// In en, this message translates to:
  /// **'The pot waits until everyone has paid'**
  String get shortWait;

  /// No description provided for @shortPart.
  ///
  /// In en, this message translates to:
  /// **'What came in is paid, if members agree'**
  String get shortPart;

  /// No description provided for @shortCover.
  ///
  /// In en, this message translates to:
  /// **'The organiser covers the gap'**
  String get shortCover;

  /// No description provided for @guideDisputesTitle.
  ///
  /// In en, this message translates to:
  /// **'Problems, handled fairly'**
  String get guideDisputesTitle;

  /// No description provided for @guideDisputesBody.
  ///
  /// In en, this message translates to:
  /// **'If a payment, a pot or an Ekub went wrong, report it here. Our team looks into every case.'**
  String get guideDisputesBody;

  /// No description provided for @guideDisputesNewTitle.
  ///
  /// In en, this message translates to:
  /// **'Report a problem'**
  String get guideDisputesNewTitle;

  /// No description provided for @guideDisputesNewBody.
  ///
  /// In en, this message translates to:
  /// **'Say what happened and add a photo, like an SMS or a receipt. We reply here.'**
  String get guideDisputesNewBody;

  /// No description provided for @disputesTitle.
  ///
  /// In en, this message translates to:
  /// **'Problems'**
  String get disputesTitle;

  /// No description provided for @disputeNew.
  ///
  /// In en, this message translates to:
  /// **'Report a problem'**
  String get disputeNew;

  /// No description provided for @disputesIntro.
  ///
  /// In en, this message translates to:
  /// **'Something wrong with a payment, a pot or an Ekub? Tell us and we will look into it.'**
  String get disputesIntro;

  /// No description provided for @disputesNone.
  ///
  /// In en, this message translates to:
  /// **'No problems reported'**
  String get disputesNone;

  /// No description provided for @disputesNoneBody.
  ///
  /// In en, this message translates to:
  /// **'If something goes wrong, report it here.'**
  String get disputesNoneBody;

  /// No description provided for @disputeByYou.
  ///
  /// In en, this message translates to:
  /// **'Reported by you'**
  String get disputeByYou;

  /// No description provided for @disputeAboutYou.
  ///
  /// In en, this message translates to:
  /// **'About you'**
  String get disputeAboutYou;

  /// No description provided for @atLeastChars.
  ///
  /// In en, this message translates to:
  /// **'Write at least {count} characters.'**
  String atLeastChars(int count);

  /// No description provided for @disputeSent.
  ///
  /// In en, this message translates to:
  /// **'Sent. We will reply here.'**
  String get disputeSent;

  /// No description provided for @disputeWhat.
  ///
  /// In en, this message translates to:
  /// **'What is it about?'**
  String get disputeWhat;

  /// No description provided for @disputeWhichEkub.
  ///
  /// In en, this message translates to:
  /// **'Which Ekub?'**
  String get disputeWhichEkub;

  /// No description provided for @disputeNoEkub.
  ///
  /// In en, this message translates to:
  /// **'Not about one Ekub'**
  String get disputeNoEkub;

  /// No description provided for @disputeTell.
  ///
  /// In en, this message translates to:
  /// **'What happened?'**
  String get disputeTell;

  /// No description provided for @disputeTellHint.
  ///
  /// In en, this message translates to:
  /// **'Dates, amounts and names help us most.'**
  String get disputeTellHint;

  /// No description provided for @disputePhoto.
  ///
  /// In en, this message translates to:
  /// **'A photo'**
  String get disputePhoto;

  /// No description provided for @disputePhotoHint.
  ///
  /// In en, this message translates to:
  /// **'Like a payment SMS or a receipt.'**
  String get disputePhotoHint;

  /// No description provided for @saving.
  ///
  /// In en, this message translates to:
  /// **'Saving…'**
  String get saving;

  /// No description provided for @guideDisputeTalkTitle.
  ///
  /// In en, this message translates to:
  /// **'The conversation'**
  String get guideDisputeTalkTitle;

  /// No description provided for @guideDisputeTalkBody.
  ///
  /// In en, this message translates to:
  /// **'Your messages are on the right, ours on the left. Our decision shows at the top in green.'**
  String get guideDisputeTalkBody;

  /// No description provided for @guideDisputeActTitle.
  ///
  /// In en, this message translates to:
  /// **'Add to it'**
  String get guideDisputeActTitle;

  /// No description provided for @guideDisputeActBody.
  ///
  /// In en, this message translates to:
  /// **'Write a message or add a file at any time until the case is closed.'**
  String get guideDisputeActBody;

  /// No description provided for @disputeAnswerBy.
  ///
  /// In en, this message translates to:
  /// **'We aim to answer by {date}'**
  String disputeAnswerBy(String date);

  /// No description provided for @disputeDecision.
  ///
  /// In en, this message translates to:
  /// **'Our decision'**
  String get disputeDecision;

  /// No description provided for @you.
  ///
  /// In en, this message translates to:
  /// **'You'**
  String get you;

  /// No description provided for @otherSide.
  ///
  /// In en, this message translates to:
  /// **'Digital Ekub'**
  String get otherSide;

  /// No description provided for @disputeFiles.
  ///
  /// In en, this message translates to:
  /// **'Files'**
  String get disputeFiles;

  /// No description provided for @fileYours.
  ///
  /// In en, this message translates to:
  /// **'Added by you'**
  String get fileYours;

  /// No description provided for @fileTheirs.
  ///
  /// In en, this message translates to:
  /// **'Added by others'**
  String get fileTheirs;

  /// No description provided for @disputeWrite.
  ///
  /// In en, this message translates to:
  /// **'Write'**
  String get disputeWrite;

  /// No description provided for @disputeAddFile.
  ///
  /// In en, this message translates to:
  /// **'Add a file'**
  String get disputeAddFile;

  /// No description provided for @disputeWithdraw.
  ///
  /// In en, this message translates to:
  /// **'Withdraw'**
  String get disputeWithdraw;

  /// No description provided for @message.
  ///
  /// In en, this message translates to:
  /// **'Message'**
  String get message;

  /// No description provided for @sent.
  ///
  /// In en, this message translates to:
  /// **'Sent.'**
  String get sent;

  /// No description provided for @disputeWithdrawHint.
  ///
  /// In en, this message translates to:
  /// **'We close the case and stop looking into it. You can report it again later.'**
  String get disputeWithdrawHint;

  /// No description provided for @fileWhat.
  ///
  /// In en, this message translates to:
  /// **'What is this file?'**
  String get fileWhat;

  /// No description provided for @disputeAddToCase.
  ///
  /// In en, this message translates to:
  /// **'Add to the case'**
  String get disputeAddToCase;

  /// No description provided for @confirmedPlace.
  ///
  /// In en, this message translates to:
  /// **'Your place is confirmed.'**
  String get confirmedPlace;

  /// No description provided for @activateHint.
  ///
  /// In en, this message translates to:
  /// **'The first round starts and members can pay. The rules can no longer be changed without a vote.'**
  String get activateHint;

  /// No description provided for @activated.
  ///
  /// In en, this message translates to:
  /// **'The Ekub has started.'**
  String get activated;

  /// No description provided for @actionOpen.
  ///
  /// In en, this message translates to:
  /// **'Open for joining'**
  String get actionOpen;

  /// No description provided for @openHint.
  ///
  /// In en, this message translates to:
  /// **'Members you invite can then join. You can still change the rules until it starts.'**
  String get openHint;

  /// No description provided for @submitHint.
  ///
  /// In en, this message translates to:
  /// **'It is listed for others to find and ask to join.'**
  String get submitHint;

  /// No description provided for @submitted.
  ///
  /// In en, this message translates to:
  /// **'Done. Members can now join.'**
  String get submitted;

  /// No description provided for @left.
  ///
  /// In en, this message translates to:
  /// **'You left the Ekub.'**
  String get left;

  /// No description provided for @cancelHint.
  ///
  /// In en, this message translates to:
  /// **'The Ekub ends for everyone. Members are told why.'**
  String get cancelHint;

  /// No description provided for @reason.
  ///
  /// In en, this message translates to:
  /// **'Reason'**
  String get reason;

  /// No description provided for @cancelled.
  ///
  /// In en, this message translates to:
  /// **'The Ekub was cancelled.'**
  String get cancelled;

  /// No description provided for @announceHint.
  ///
  /// In en, this message translates to:
  /// **'Every member gets it in their messages.'**
  String get announceHint;

  /// No description provided for @invitationReady.
  ///
  /// In en, this message translates to:
  /// **'Invitation ready'**
  String get invitationReady;

  /// No description provided for @invitationShare.
  ///
  /// In en, this message translates to:
  /// **'Send this code or link to the people you invite.'**
  String get invitationShare;

  /// No description provided for @copied.
  ///
  /// In en, this message translates to:
  /// **'Copied.'**
  String get copied;

  /// No description provided for @copy.
  ///
  /// In en, this message translates to:
  /// **'Copy'**
  String get copy;

  /// No description provided for @inviteCode.
  ///
  /// In en, this message translates to:
  /// **'A code to share'**
  String get inviteCode;

  /// No description provided for @inviteCodeBody.
  ///
  /// In en, this message translates to:
  /// **'Anyone with the code can join, up to the number you choose.'**
  String get inviteCodeBody;

  /// No description provided for @invitePhone.
  ///
  /// In en, this message translates to:
  /// **'One person by phone'**
  String get invitePhone;

  /// No description provided for @invitePhoneBody.
  ///
  /// In en, this message translates to:
  /// **'Only the person with this number can use it. They get an SMS.'**
  String get invitePhoneBody;

  /// No description provided for @inviteCreate.
  ///
  /// In en, this message translates to:
  /// **'Create invitation'**
  String get inviteCreate;

  /// No description provided for @actionPositions.
  ///
  /// In en, this message translates to:
  /// **'Set the payout order'**
  String get actionPositions;

  /// No description provided for @positionsJoinHint.
  ///
  /// In en, this message translates to:
  /// **'Members are given turns in the order they joined.'**
  String get positionsJoinHint;

  /// No description provided for @positionsJoin.
  ///
  /// In en, this message translates to:
  /// **'Use the join order'**
  String get positionsJoin;

  /// No description provided for @positionsSet.
  ///
  /// In en, this message translates to:
  /// **'Payout order saved.'**
  String get positionsSet;

  /// No description provided for @choose.
  ///
  /// In en, this message translates to:
  /// **'Choose'**
  String get choose;

  /// No description provided for @positionsTwice.
  ///
  /// In en, this message translates to:
  /// **'Each turn can go to only one member.'**
  String get positionsTwice;

  /// No description provided for @positionsSave.
  ///
  /// In en, this message translates to:
  /// **'Save order'**
  String get positionsSave;

  /// No description provided for @proposeNothing.
  ///
  /// In en, this message translates to:
  /// **'Change at least one value.'**
  String get proposeNothing;

  /// No description provided for @proposeSent.
  ///
  /// In en, this message translates to:
  /// **'Proposal sent. Members can now vote.'**
  String get proposeSent;

  /// No description provided for @actionProposeRule.
  ///
  /// In en, this message translates to:
  /// **'Propose a rule change'**
  String get actionProposeRule;

  /// No description provided for @proposeHint.
  ///
  /// In en, this message translates to:
  /// **'The change applies only if enough members accept it.'**
  String get proposeHint;

  /// No description provided for @eachPays.
  ///
  /// In en, this message translates to:
  /// **'Each member pays'**
  String get eachPays;

  /// No description provided for @birr.
  ///
  /// In en, this message translates to:
  /// **'birr'**
  String get birr;

  /// No description provided for @extraTime.
  ///
  /// In en, this message translates to:
  /// **'Extra time'**
  String get extraTime;

  /// No description provided for @hoursUnit.
  ///
  /// In en, this message translates to:
  /// **'hours'**
  String get hoursUnit;

  /// No description provided for @potAfter.
  ///
  /// In en, this message translates to:
  /// **'Pot paid after'**
  String get potAfter;

  /// No description provided for @daysUnit.
  ///
  /// In en, this message translates to:
  /// **'days'**
  String get daysUnit;

  /// No description provided for @whoMustAgree.
  ///
  /// In en, this message translates to:
  /// **'Who must agree'**
  String get whoMustAgree;

  /// No description provided for @consentAll.
  ///
  /// In en, this message translates to:
  /// **'Every member'**
  String get consentAll;

  /// No description provided for @consentMost.
  ///
  /// In en, this message translates to:
  /// **'Two thirds of members'**
  String get consentMost;

  /// No description provided for @proposeSend.
  ///
  /// In en, this message translates to:
  /// **'Send for a vote'**
  String get proposeSend;

  /// No description provided for @roleChanged.
  ///
  /// In en, this message translates to:
  /// **'{name} is now {role}.'**
  String roleChanged(String name, String role);

  /// No description provided for @removeMemberTitle.
  ///
  /// In en, this message translates to:
  /// **'Remove {name}?'**
  String removeMemberTitle(String name);

  /// No description provided for @removeMemberHint.
  ///
  /// In en, this message translates to:
  /// **'They leave the Ekub and are told by message.'**
  String get removeMemberHint;

  /// No description provided for @removeMember.
  ///
  /// In en, this message translates to:
  /// **'Remove'**
  String get removeMember;

  /// No description provided for @memberRemoved.
  ///
  /// In en, this message translates to:
  /// **'Member removed.'**
  String get memberRemoved;

  /// No description provided for @requestAccepted.
  ///
  /// In en, this message translates to:
  /// **'{name} can now join.'**
  String requestAccepted(String name);

  /// No description provided for @declineRequest.
  ///
  /// In en, this message translates to:
  /// **'Decline this request?'**
  String get declineRequest;

  /// No description provided for @decline.
  ///
  /// In en, this message translates to:
  /// **'Decline'**
  String get decline;

  /// No description provided for @requestDeclined.
  ///
  /// In en, this message translates to:
  /// **'Request declined.'**
  String get requestDeclined;

  /// No description provided for @guideFormPotTitle.
  ///
  /// In en, this message translates to:
  /// **'See it add up'**
  String get guideFormPotTitle;

  /// No description provided for @guideFormPotBody.
  ///
  /// In en, this message translates to:
  /// **'As you answer, this shows the pot each round and when the first and last rounds are.'**
  String get guideFormPotBody;

  /// No description provided for @guideFormBasicsTitle.
  ///
  /// In en, this message translates to:
  /// **'The main questions'**
  String get guideFormBasicsTitle;

  /// No description provided for @guideFormBasicsBody.
  ///
  /// In en, this message translates to:
  /// **'A name, how much each member pays, how many members, and how often. That is most of it.'**
  String get guideFormBasicsBody;

  /// No description provided for @guideFormMoreTitle.
  ///
  /// In en, this message translates to:
  /// **'More settings'**
  String get guideFormMoreTitle;

  /// No description provided for @guideFormMoreBody.
  ///
  /// In en, this message translates to:
  /// **'Deadlines, late fees and the payout order already have answers that suit most Ekubs. Open this to change them.'**
  String get guideFormMoreBody;

  /// No description provided for @guideFormAgreementTitle.
  ///
  /// In en, this message translates to:
  /// **'The agreement'**
  String get guideFormAgreementTitle;

  /// No description provided for @guideFormAgreementBody.
  ///
  /// In en, this message translates to:
  /// **'Written for you from your answers. Every member reads and accepts exactly this text. You can change it.'**
  String get guideFormAgreementBody;

  /// No description provided for @ekubEditTitle.
  ///
  /// In en, this message translates to:
  /// **'Edit Ekub'**
  String get ekubEditTitle;

  /// No description provided for @ekubNewTitle.
  ///
  /// In en, this message translates to:
  /// **'New Ekub'**
  String get ekubNewTitle;

  /// No description provided for @errName.
  ///
  /// In en, this message translates to:
  /// **'Give it a name of at least 3 letters.'**
  String get errName;

  /// No description provided for @errAmount.
  ///
  /// In en, this message translates to:
  /// **'Enter an amount in birr, like 500.'**
  String get errAmount;

  /// No description provided for @errMembers.
  ///
  /// In en, this message translates to:
  /// **'Enter a number from 2 to 500.'**
  String get errMembers;

  /// No description provided for @errStartDate.
  ///
  /// In en, this message translates to:
  /// **'Choose a date from tomorrow on.'**
  String get errStartDate;

  /// No description provided for @errTime.
  ///
  /// In en, this message translates to:
  /// **'Choose a time.'**
  String get errTime;

  /// No description provided for @errDailySameDay.
  ///
  /// In en, this message translates to:
  /// **'For a daily Ekub, payment is due the same day.'**
  String get errDailySameDay;

  /// No description provided for @errDaysRange.
  ///
  /// In en, this message translates to:
  /// **'Between 0 and {max} days.'**
  String errDaysRange(String max);

  /// No description provided for @errRange.
  ///
  /// In en, this message translates to:
  /// **'Between {min} and {max}.'**
  String errRange(String min, String max);

  /// No description provided for @errPercent.
  ///
  /// In en, this message translates to:
  /// **'A percentage between 0 and 100.'**
  String get errPercent;

  /// No description provided for @errMinAge.
  ///
  /// In en, this message translates to:
  /// **'An age between 18 and 100.'**
  String get errMinAge;

  /// No description provided for @errAgreement.
  ///
  /// In en, this message translates to:
  /// **'Write at least 50 characters, so everyone agrees to the same thing.'**
  String get errAgreement;

  /// No description provided for @errCheckFields.
  ///
  /// In en, this message translates to:
  /// **'Please check the fields marked in red.'**
  String get errCheckFields;

  /// No description provided for @saved.
  ///
  /// In en, this message translates to:
  /// **'Saved.'**
  String get saved;

  /// No description provided for @ekubCreated.
  ///
  /// In en, this message translates to:
  /// **'Your Ekub is ready. Now invite members.'**
  String get ekubCreated;

  /// No description provided for @errPlanLimit.
  ///
  /// In en, this message translates to:
  /// **'Your plan does not allow this. Choose a bigger plan in your profile.'**
  String get errPlanLimit;

  /// No description provided for @errOutOfRange.
  ///
  /// In en, this message translates to:
  /// **'This value is outside what is allowed.'**
  String get errOutOfRange;

  /// No description provided for @errCheckThis.
  ///
  /// In en, this message translates to:
  /// **'Please check this.'**
  String get errCheckThis;

  /// No description provided for @firstPaymentDue.
  ///
  /// In en, this message translates to:
  /// **'First payment due'**
  String get firstPaymentDue;

  /// No description provided for @lastRoundStarts.
  ///
  /// In en, this message translates to:
  /// **'Last round starts'**
  String get lastRoundStarts;

  /// No description provided for @formBasics.
  ///
  /// In en, this message translates to:
  /// **'The basics'**
  String get formBasics;

  /// No description provided for @ekubName.
  ///
  /// In en, this message translates to:
  /// **'Name'**
  String get ekubName;

  /// No description provided for @ekubNameHint.
  ///
  /// In en, this message translates to:
  /// **'Like \"Merkato traders\" or \"Family Ekub\"'**
  String get ekubNameHint;

  /// No description provided for @ekubPurpose.
  ///
  /// In en, this message translates to:
  /// **'What it is for'**
  String get ekubPurpose;

  /// No description provided for @whoCanFind.
  ///
  /// In en, this message translates to:
  /// **'Who can join'**
  String get whoCanFind;

  /// No description provided for @visPrivate.
  ///
  /// In en, this message translates to:
  /// **'Only people I invite'**
  String get visPrivate;

  /// No description provided for @visPrivateBody.
  ///
  /// In en, this message translates to:
  /// **'Members join with your invitation code.'**
  String get visPrivateBody;

  /// No description provided for @visPublic.
  ///
  /// In en, this message translates to:
  /// **'Anyone can ask'**
  String get visPublic;

  /// No description provided for @visPublicBody.
  ///
  /// In en, this message translates to:
  /// **'Listed in Find an Ekub. You accept each request. Needs a full ID check.'**
  String get visPublicBody;

  /// No description provided for @formMoney.
  ///
  /// In en, this message translates to:
  /// **'Money and time'**
  String get formMoney;

  /// No description provided for @memberCount.
  ///
  /// In en, this message translates to:
  /// **'Members'**
  String get memberCount;

  /// No description provided for @memberCountHint.
  ///
  /// In en, this message translates to:
  /// **'Also the number of rounds'**
  String get memberCountHint;

  /// No description provided for @firstRoundStarts.
  ///
  /// In en, this message translates to:
  /// **'First round starts'**
  String get firstRoundStarts;

  /// No description provided for @payBefore.
  ///
  /// In en, this message translates to:
  /// **'Pay before'**
  String get payBefore;

  /// No description provided for @whoCollects.
  ///
  /// In en, this message translates to:
  /// **'Where the money goes'**
  String get whoCollects;

  /// No description provided for @collectTurnBody.
  ///
  /// In en, this message translates to:
  /// **'Members pay the person whose turn it is. Nobody holds the money.'**
  String get collectTurnBody;

  /// No description provided for @collectOrganizerBody.
  ///
  /// In en, this message translates to:
  /// **'Members pay you, and you hand over the pot.'**
  String get collectOrganizerBody;

  /// No description provided for @formMore.
  ///
  /// In en, this message translates to:
  /// **'More settings'**
  String get formMore;

  /// No description provided for @formMoreHint.
  ///
  /// In en, this message translates to:
  /// **'Deadlines, late fees, payout order'**
  String get formMoreHint;

  /// No description provided for @daysToPay.
  ///
  /// In en, this message translates to:
  /// **'Days to pay'**
  String get daysToPay;

  /// No description provided for @unpaidAfter.
  ///
  /// In en, this message translates to:
  /// **'Counted as unpaid after'**
  String get unpaidAfter;

  /// No description provided for @orderJoinBody.
  ///
  /// In en, this message translates to:
  /// **'First to join, first to receive.'**
  String get orderJoinBody;

  /// No description provided for @orderMineBody.
  ///
  /// In en, this message translates to:
  /// **'You choose who receives in which round.'**
  String get orderMineBody;

  /// No description provided for @orderAgreedBody.
  ///
  /// In en, this message translates to:
  /// **'Members agree the order together.'**
  String get orderAgreedBody;

  /// No description provided for @ifUnpaid.
  ///
  /// In en, this message translates to:
  /// **'If someone has not paid'**
  String get ifUnpaid;

  /// No description provided for @shortWaitBody.
  ///
  /// In en, this message translates to:
  /// **'The pot is paid only when everyone has paid. Safest.'**
  String get shortWaitBody;

  /// No description provided for @shortPartBody.
  ///
  /// In en, this message translates to:
  /// **'The receiver gets what came in, if members agree.'**
  String get shortPartBody;

  /// No description provided for @shortCoverBody.
  ///
  /// In en, this message translates to:
  /// **'You pay the missing part and collect it later.'**
  String get shortCoverBody;

  /// No description provided for @feeNone.
  ///
  /// In en, this message translates to:
  /// **'None'**
  String get feeNone;

  /// No description provided for @feeFixed.
  ///
  /// In en, this message translates to:
  /// **'Fixed'**
  String get feeFixed;

  /// No description provided for @feePercent.
  ///
  /// In en, this message translates to:
  /// **'Percent'**
  String get feePercent;

  /// No description provided for @feeAmount.
  ///
  /// In en, this message translates to:
  /// **'Late fee'**
  String get feeAmount;

  /// No description provided for @levelBasic.
  ///
  /// In en, this message translates to:
  /// **'Basic ID check'**
  String get levelBasic;

  /// No description provided for @levelFull.
  ///
  /// In en, this message translates to:
  /// **'Full ID check'**
  String get levelFull;

  /// No description provided for @minAge.
  ///
  /// In en, this message translates to:
  /// **'Minimum age'**
  String get minAge;

  /// No description provided for @yearsUnit.
  ///
  /// In en, this message translates to:
  /// **'years'**
  String get yearsUnit;

  /// No description provided for @approveEach.
  ///
  /// In en, this message translates to:
  /// **'I approve each member before they join'**
  String get approveEach;

  /// No description provided for @whatAppDoes.
  ///
  /// In en, this message translates to:
  /// **'What the app does'**
  String get whatAppDoes;

  /// No description provided for @modeTracking.
  ///
  /// In en, this message translates to:
  /// **'Keeps the record'**
  String get modeTracking;

  /// No description provided for @modeTrackingBody.
  ///
  /// In en, this message translates to:
  /// **'Money moves between you as usual. The app records who paid and who received.'**
  String get modeTrackingBody;

  /// No description provided for @modeCollect.
  ///
  /// In en, this message translates to:
  /// **'Collects and pays out'**
  String get modeCollect;

  /// No description provided for @modeCollectBody.
  ///
  /// In en, this message translates to:
  /// **'Members pay through the app and the pot is sent to the receiver\'s account.'**
  String get modeCollectBody;

  /// No description provided for @agreementEmpty.
  ///
  /// In en, this message translates to:
  /// **'Fill in the amount and members, and the agreement is written for you.'**
  String get agreementEmpty;

  /// No description provided for @agreementOwn.
  ///
  /// In en, this message translates to:
  /// **'You wrote this yourself.'**
  String get agreementOwn;

  /// No description provided for @agreementAuto.
  ///
  /// In en, this message translates to:
  /// **'Written from your answers. It updates as you change them.'**
  String get agreementAuto;

  /// No description provided for @agreementRewrite.
  ///
  /// In en, this message translates to:
  /// **'Write it again from my answers'**
  String get agreementRewrite;

  /// No description provided for @rulesLocked.
  ///
  /// In en, this message translates to:
  /// **'The Ekub has started, so these rules change only by a members\' vote.'**
  String get rulesLocked;

  /// No description provided for @couldNotSave.
  ///
  /// In en, this message translates to:
  /// **'Could not save'**
  String get couldNotSave;

  /// No description provided for @ekubCreateHint.
  ///
  /// In en, this message translates to:
  /// **'You can change everything until the Ekub starts.'**
  String get ekubCreateHint;

  /// No description provided for @guideEkubPotTitle.
  ///
  /// In en, this message translates to:
  /// **'The pot'**
  String get guideEkubPotTitle;

  /// No description provided for @guideEkubPotBody.
  ///
  /// In en, this message translates to:
  /// **'What one member receives each round. The boxes are the rounds: ticked ones are paid out, the white one is now, the ringed one is your turn.'**
  String get guideEkubPotBody;

  /// No description provided for @guideEkubActionsTitle.
  ///
  /// In en, this message translates to:
  /// **'Your next step'**
  String get guideEkubActionsTitle;

  /// No description provided for @guideEkubActionsBody.
  ///
  /// In en, this message translates to:
  /// **'When something is waiting for you, like confirming your place or inviting members, its button shows here.'**
  String get guideEkubActionsBody;

  /// No description provided for @guideEkubTabsTitle.
  ///
  /// In en, this message translates to:
  /// **'Everything about this Ekub'**
  String get guideEkubTabsTitle;

  /// No description provided for @guideEkubTabsBody.
  ///
  /// In en, this message translates to:
  /// **'Swipe between rounds, your payments, members, announcements and the rules everyone agreed to.'**
  String get guideEkubTabsBody;

  /// No description provided for @guideEkubMoreTitle.
  ///
  /// In en, this message translates to:
  /// **'More'**
  String get guideEkubMoreTitle;

  /// No description provided for @guideEkubMoreBody.
  ///
  /// In en, this message translates to:
  /// **'Editing, the payout order, announcements, leaving and reporting a problem are in this menu.'**
  String get guideEkubMoreBody;

  /// No description provided for @actionEdit.
  ///
  /// In en, this message translates to:
  /// **'Edit details'**
  String get actionEdit;

  /// No description provided for @organizerTools.
  ///
  /// In en, this message translates to:
  /// **'Reports and who owes'**
  String get organizerTools;

  /// No description provided for @more.
  ///
  /// In en, this message translates to:
  /// **'More'**
  String get more;

  /// No description provided for @confirmNeeded.
  ///
  /// In en, this message translates to:
  /// **'Read the agreement and confirm your place.'**
  String get confirmNeeded;

  /// No description provided for @roundsNone.
  ///
  /// In en, this message translates to:
  /// **'No rounds yet'**
  String get roundsNone;

  /// No description provided for @roundsNoneBody.
  ///
  /// In en, this message translates to:
  /// **'Rounds appear when the Ekub starts.'**
  String get roundsNoneBody;

  /// No description provided for @myPayments.
  ///
  /// In en, this message translates to:
  /// **'My payments'**
  String get myPayments;

  /// No description provided for @payoutsTitle.
  ///
  /// In en, this message translates to:
  /// **'Pots paid out'**
  String get payoutsTitle;

  /// No description provided for @memberNotConfirmed.
  ///
  /// In en, this message translates to:
  /// **'Not confirmed yet'**
  String get memberNotConfirmed;

  /// No description provided for @makeMember.
  ///
  /// In en, this message translates to:
  /// **'Make member'**
  String get makeMember;

  /// No description provided for @makeAdmin.
  ///
  /// In en, this message translates to:
  /// **'Make helper'**
  String get makeAdmin;

  /// No description provided for @joinRequests.
  ///
  /// In en, this message translates to:
  /// **'Join requests'**
  String get joinRequests;

  /// No description provided for @joinRequestsNone.
  ///
  /// In en, this message translates to:
  /// **'No requests waiting.'**
  String get joinRequestsNone;

  /// No description provided for @ekubsFinished.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =0{No Ekubs finished} =1{1 Ekub finished} other{{count} Ekubs finished}}'**
  String ekubsFinished(int count);

  /// No description provided for @accept.
  ///
  /// In en, this message translates to:
  /// **'Accept'**
  String get accept;

  /// No description provided for @invitationsOpen.
  ///
  /// In en, this message translates to:
  /// **'Open invitations'**
  String get invitationsOpen;

  /// No description provided for @invitationCodeLabel.
  ///
  /// In en, this message translates to:
  /// **'Code'**
  String get invitationCodeLabel;

  /// No description provided for @invitationUses.
  ///
  /// In en, this message translates to:
  /// **'Used {used} of {max}'**
  String invitationUses(String used, String max);

  /// No description provided for @expiresOn.
  ///
  /// In en, this message translates to:
  /// **'ends {date}'**
  String expiresOn(String date);

  /// No description provided for @invitationRevoked.
  ///
  /// In en, this message translates to:
  /// **'Invitation withdrawn.'**
  String get invitationRevoked;

  /// No description provided for @withdraw.
  ///
  /// In en, this message translates to:
  /// **'Withdraw'**
  String get withdraw;

  /// No description provided for @announcementsNone.
  ///
  /// In en, this message translates to:
  /// **'No announcements yet.'**
  String get announcementsNone;

  /// No description provided for @ruleChanges.
  ///
  /// In en, this message translates to:
  /// **'Proposed changes'**
  String get ruleChanges;

  /// No description provided for @ruleChanged.
  ///
  /// In en, this message translates to:
  /// **'Change'**
  String get ruleChanged;

  /// No description provided for @votes.
  ///
  /// In en, this message translates to:
  /// **'Votes'**
  String get votes;

  /// No description provided for @votesTally.
  ///
  /// In en, this message translates to:
  /// **'{accepted} yes · {rejected} no · of {eligible}'**
  String votesTally(String accepted, String rejected, String eligible);

  /// No description provided for @expiresAt.
  ///
  /// In en, this message translates to:
  /// **'Vote ends'**
  String get expiresAt;

  /// No description provided for @yourVote.
  ///
  /// In en, this message translates to:
  /// **'Your vote'**
  String get yourVote;

  /// No description provided for @voteSaved.
  ///
  /// In en, this message translates to:
  /// **'Your vote is saved.'**
  String get voteSaved;

  /// No description provided for @guideEkubsStartTitle.
  ///
  /// In en, this message translates to:
  /// **'Three ways to start'**
  String get guideEkubsStartTitle;

  /// No description provided for @guideEkubsStartBody.
  ///
  /// In en, this message translates to:
  /// **'Create your own Ekub, join one with an invitation code, or find a public Ekub to ask to join.'**
  String get guideEkubsStartBody;

  /// No description provided for @guideEkubsListTitle.
  ///
  /// In en, this message translates to:
  /// **'Your Ekubs'**
  String get guideEkubsListTitle;

  /// No description provided for @guideEkubsListBody.
  ///
  /// In en, this message translates to:
  /// **'Each one shows its state, its members and how much each member pays.'**
  String get guideEkubsListBody;

  /// No description provided for @ekubCreate.
  ///
  /// In en, this message translates to:
  /// **'Create'**
  String get ekubCreate;

  /// No description provided for @joinShort.
  ///
  /// In en, this message translates to:
  /// **'Join'**
  String get joinShort;

  /// No description provided for @organizeLockedBody.
  ///
  /// In en, this message translates to:
  /// **'To create an Ekub, first check your ID. It takes a few minutes.'**
  String get organizeLockedBody;

  /// No description provided for @ekubsNone.
  ///
  /// In en, this message translates to:
  /// **'No Ekubs yet'**
  String get ekubsNone;

  /// No description provided for @ekubsNoneBody.
  ///
  /// In en, this message translates to:
  /// **'Create one, join with a code or find one to ask to join.'**
  String get ekubsNoneBody;

  /// No description provided for @guideRoundTitle.
  ///
  /// In en, this message translates to:
  /// **'This round'**
  String get guideRoundTitle;

  /// No description provided for @guideRoundBody.
  ///
  /// In en, this message translates to:
  /// **'Who receives the pot, how much has come in, and the deadline.'**
  String get guideRoundBody;

  /// No description provided for @guideRoundPaidTitle.
  ///
  /// In en, this message translates to:
  /// **'Who has paid'**
  String get guideRoundPaidTitle;

  /// No description provided for @guideRoundPaidBody.
  ///
  /// In en, this message translates to:
  /// **'A tick means paid; red means late.'**
  String get guideRoundPaidBody;

  /// No description provided for @potGoesTo.
  ///
  /// In en, this message translates to:
  /// **'The pot goes to {name}'**
  String potGoesTo(String name);

  /// No description provided for @collectedOf.
  ///
  /// In en, this message translates to:
  /// **'collected of {amount}'**
  String collectedOf(String amount);

  /// No description provided for @paidCount.
  ///
  /// In en, this message translates to:
  /// **'{paid} of {total} paid'**
  String paidCount(String paid, String total);

  /// No description provided for @payoutRequest.
  ///
  /// In en, this message translates to:
  /// **'Pay out the pot'**
  String get payoutRequest;

  /// No description provided for @whoPaid.
  ///
  /// In en, this message translates to:
  /// **'Who has paid'**
  String get whoPaid;

  /// No description provided for @paidOn.
  ///
  /// In en, this message translates to:
  /// **'Paid {date}'**
  String paidOn(String date);

  /// No description provided for @lateWord.
  ///
  /// In en, this message translates to:
  /// **'Late'**
  String get lateWord;

  /// No description provided for @notYet.
  ///
  /// In en, this message translates to:
  /// **'Not yet'**
  String get notYet;

  /// No description provided for @handedOverHow.
  ///
  /// In en, this message translates to:
  /// **'How was it handed over?'**
  String get handedOverHow;

  /// No description provided for @handedOverHint.
  ///
  /// In en, this message translates to:
  /// **'The receiver is asked to confirm they got it.'**
  String get handedOverHint;

  /// No description provided for @payoutRequestSend.
  ///
  /// In en, this message translates to:
  /// **'Record the payout'**
  String get payoutRequestSend;

  /// No description provided for @guideHomeWelcomeTitle.
  ///
  /// In en, this message translates to:
  /// **'Welcome to Digital Ekub'**
  String get guideHomeWelcomeTitle;

  /// No description provided for @guideHomeWelcomeBody.
  ///
  /// In en, this message translates to:
  /// **'This short tour shows you around. You can skip it, and open it again any time with the ? button.'**
  String get guideHomeWelcomeBody;

  /// No description provided for @guideHomePayTitle.
  ///
  /// In en, this message translates to:
  /// **'What to pay now'**
  String get guideHomePayTitle;

  /// No description provided for @guideHomePayBody.
  ///
  /// In en, this message translates to:
  /// **'Your next payment shows here in yellow, with its amount and due date. Tap Pay to pay it.'**
  String get guideHomePayBody;

  /// No description provided for @guideHomeEkubsTitle.
  ///
  /// In en, this message translates to:
  /// **'Your Ekubs'**
  String get guideHomeEkubsTitle;

  /// No description provided for @guideHomeEkubsBody.
  ///
  /// In en, this message translates to:
  /// **'Every Ekub you belong to. Tap one to see its rounds, members and whose turn it is.'**
  String get guideHomeEkubsBody;

  /// No description provided for @guideHomeNavTitle.
  ///
  /// In en, this message translates to:
  /// **'Move around'**
  String get guideHomeNavTitle;

  /// No description provided for @guideHomeNavBody.
  ///
  /// In en, this message translates to:
  /// **'Use the bar at the bottom: Home, your Ekubs, your messages and your profile.'**
  String get guideHomeNavBody;

  /// No description provided for @guideInboxTitle.
  ///
  /// In en, this message translates to:
  /// **'Your messages'**
  String get guideInboxTitle;

  /// No description provided for @guideInboxBody.
  ///
  /// In en, this message translates to:
  /// **'Reminders, receipts and news from your Ekubs arrive here.'**
  String get guideInboxBody;

  /// No description provided for @guideInboxReadTitle.
  ///
  /// In en, this message translates to:
  /// **'Clear the list'**
  String get guideInboxReadTitle;

  /// No description provided for @guideInboxReadBody.
  ///
  /// In en, this message translates to:
  /// **'Mark everything as read when you have seen it.'**
  String get guideInboxReadBody;

  /// No description provided for @guideJoinCodeTitle.
  ///
  /// In en, this message translates to:
  /// **'Your invitation'**
  String get guideJoinCodeTitle;

  /// No description provided for @guideJoinCodeBody.
  ///
  /// In en, this message translates to:
  /// **'Type the code the organiser sent you, or paste the link. Then tap Preview.'**
  String get guideJoinCodeBody;

  /// No description provided for @guideJoinReadTitle.
  ///
  /// In en, this message translates to:
  /// **'Read before you join'**
  String get guideJoinReadTitle;

  /// No description provided for @guideJoinReadBody.
  ///
  /// In en, this message translates to:
  /// **'You see the amount, the pot and the agreement. Joining means you accept them as shown.'**
  String get guideJoinReadBody;

  /// No description provided for @joinAgreeHint.
  ///
  /// In en, this message translates to:
  /// **'By joining you accept the rules and the agreement above.'**
  String get joinAgreeHint;

  /// No description provided for @guideOrgTitle.
  ///
  /// In en, this message translates to:
  /// **'Each Ekub you run'**
  String get guideOrgTitle;

  /// No description provided for @guideOrgBody.
  ///
  /// In en, this message translates to:
  /// **'How much has come in this round, and what needs you: late payments, join requests, payouts.'**
  String get guideOrgBody;

  /// No description provided for @guideOrgNewTitle.
  ///
  /// In en, this message translates to:
  /// **'Start another'**
  String get guideOrgNewTitle;

  /// No description provided for @guideOrgNewBody.
  ///
  /// In en, this message translates to:
  /// **'Create a new Ekub here. Your plan decides how many you can run at once.'**
  String get guideOrgNewBody;

  /// No description provided for @orgNone.
  ///
  /// In en, this message translates to:
  /// **'You run no Ekubs yet'**
  String get orgNone;

  /// No description provided for @orgNoneBody.
  ///
  /// In en, this message translates to:
  /// **'Create one and invite the people you save with.'**
  String get orgNoneBody;

  /// No description provided for @needsLate.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 late payment} other{{count} late payments}}'**
  String needsLate(int count);

  /// No description provided for @needsRequests.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 join request} other{{count} join requests}}'**
  String needsRequests(int count);

  /// No description provided for @needsPayouts.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 payout to approve} other{{count} payouts to approve}}'**
  String needsPayouts(int count);

  /// No description provided for @needsDisputes.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 open problem} other{{count} open problems}}'**
  String needsDisputes(int count);

  /// No description provided for @noRoundRunning.
  ///
  /// In en, this message translates to:
  /// **'No round running'**
  String get noRoundRunning;

  /// No description provided for @nothingNeedsYou.
  ///
  /// In en, this message translates to:
  /// **'Nothing needs you'**
  String get nothingNeedsYou;

  /// No description provided for @guideOwesTitle.
  ///
  /// In en, this message translates to:
  /// **'Who still owes'**
  String get guideOwesTitle;

  /// No description provided for @guideOwesBody.
  ///
  /// In en, this message translates to:
  /// **'Members with money still due, the late ones first.'**
  String get guideOwesBody;

  /// No description provided for @guideReportsTitle.
  ///
  /// In en, this message translates to:
  /// **'Reports'**
  String get guideReportsTitle;

  /// No description provided for @guideReportsBody.
  ///
  /// In en, this message translates to:
  /// **'A spreadsheet of payments, rounds or members, ready in a few seconds.'**
  String get guideReportsBody;

  /// No description provided for @whoOwes.
  ///
  /// In en, this message translates to:
  /// **'Who still owes'**
  String get whoOwes;

  /// No description provided for @nobodyOwes.
  ///
  /// In en, this message translates to:
  /// **'Everyone has paid.'**
  String get nobodyOwes;

  /// No description provided for @daysLate.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 day late} other{{count} days late}}'**
  String daysLate(int count);

  /// No description provided for @saysPaid.
  ///
  /// In en, this message translates to:
  /// **'Says they paid'**
  String get saysPaid;

  /// No description provided for @reportsTitle.
  ///
  /// In en, this message translates to:
  /// **'Reports'**
  String get reportsTitle;

  /// No description provided for @whatHappened.
  ///
  /// In en, this message translates to:
  /// **'What happened'**
  String get whatHappened;

  /// No description provided for @evApplicationApproved.
  ///
  /// In en, this message translates to:
  /// **'Join request accepted'**
  String get evApplicationApproved;

  /// No description provided for @evApplicationRejected.
  ///
  /// In en, this message translates to:
  /// **'Join request declined'**
  String get evApplicationRejected;

  /// No description provided for @evApplicationSubmitted.
  ///
  /// In en, this message translates to:
  /// **'New join request'**
  String get evApplicationSubmitted;

  /// No description provided for @evContributionConfirmed.
  ///
  /// In en, this message translates to:
  /// **'Payment confirmed'**
  String get evContributionConfirmed;

  /// No description provided for @evPaymentStarted.
  ///
  /// In en, this message translates to:
  /// **'Payment started'**
  String get evPaymentStarted;

  /// No description provided for @evRecordedOffPlatform.
  ///
  /// In en, this message translates to:
  /// **'Payment recorded by hand'**
  String get evRecordedOffPlatform;

  /// No description provided for @evActivated.
  ///
  /// In en, this message translates to:
  /// **'Ekub started'**
  String get evActivated;

  /// No description provided for @evAnnouncement.
  ///
  /// In en, this message translates to:
  /// **'Announcement posted'**
  String get evAnnouncement;

  /// No description provided for @evCreated.
  ///
  /// In en, this message translates to:
  /// **'Ekub created'**
  String get evCreated;

  /// No description provided for @evPositions.
  ///
  /// In en, this message translates to:
  /// **'Payout order set'**
  String get evPositions;

  /// No description provided for @evRuleApplied.
  ///
  /// In en, this message translates to:
  /// **'Rule change applied'**
  String get evRuleApplied;

  /// No description provided for @evRuleProposed.
  ///
  /// In en, this message translates to:
  /// **'Rule change proposed'**
  String get evRuleProposed;

  /// No description provided for @evSubmitted.
  ///
  /// In en, this message translates to:
  /// **'Opened for joining'**
  String get evSubmitted;

  /// No description provided for @evUpdated.
  ///
  /// In en, this message translates to:
  /// **'Details changed'**
  String get evUpdated;

  /// No description provided for @evInvitationAccepted.
  ///
  /// In en, this message translates to:
  /// **'Invitation used'**
  String get evInvitationAccepted;

  /// No description provided for @evInvitationCreated.
  ///
  /// In en, this message translates to:
  /// **'Invitation created'**
  String get evInvitationCreated;

  /// No description provided for @evInvitationRevoked.
  ///
  /// In en, this message translates to:
  /// **'Invitation withdrawn'**
  String get evInvitationRevoked;

  /// No description provided for @evMemberConfirmed.
  ///
  /// In en, this message translates to:
  /// **'Member confirmed'**
  String get evMemberConfirmed;

  /// No description provided for @evMemberLeft.
  ///
  /// In en, this message translates to:
  /// **'Member left'**
  String get evMemberLeft;

  /// No description provided for @evMemberRemoved.
  ///
  /// In en, this message translates to:
  /// **'Member removed'**
  String get evMemberRemoved;

  /// No description provided for @evRoleChanged.
  ///
  /// In en, this message translates to:
  /// **'Role changed'**
  String get evRoleChanged;

  /// No description provided for @evDefaulted.
  ///
  /// In en, this message translates to:
  /// **'Member defaulted'**
  String get evDefaulted;

  /// No description provided for @reportsHint.
  ///
  /// In en, this message translates to:
  /// **'A spreadsheet file you can open in Excel or Google Sheets.'**
  String get reportsHint;

  /// No description provided for @reportPayments.
  ///
  /// In en, this message translates to:
  /// **'Payments'**
  String get reportPayments;

  /// No description provided for @reportRounds.
  ///
  /// In en, this message translates to:
  /// **'Rounds'**
  String get reportRounds;

  /// No description provided for @reportMembers.
  ///
  /// In en, this message translates to:
  /// **'Members'**
  String get reportMembers;

  /// No description provided for @reportCreate.
  ///
  /// In en, this message translates to:
  /// **'Make report'**
  String get reportCreate;

  /// No description provided for @reportReady.
  ///
  /// In en, this message translates to:
  /// **'Report ready'**
  String get reportReady;

  /// No description provided for @reportReadyHint.
  ///
  /// In en, this message translates to:
  /// **'The download link works for a short time.'**
  String get reportReadyHint;

  /// No description provided for @reportFailed.
  ///
  /// In en, this message translates to:
  /// **'The report could not be made. Try again.'**
  String get reportFailed;

  /// No description provided for @reportMaking.
  ///
  /// In en, this message translates to:
  /// **'Making the report…'**
  String get reportMaking;

  /// No description provided for @reportDownload.
  ///
  /// In en, this message translates to:
  /// **'Download'**
  String get reportDownload;

  /// No description provided for @guidePayoutTitle.
  ///
  /// In en, this message translates to:
  /// **'The pot for this round'**
  String get guidePayoutTitle;

  /// No description provided for @guidePayoutBody.
  ///
  /// In en, this message translates to:
  /// **'How much is paid out, and to whom.'**
  String get guidePayoutBody;

  /// No description provided for @guidePayoutConfirmTitle.
  ///
  /// In en, this message translates to:
  /// **'Did it arrive?'**
  String get guidePayoutConfirmTitle;

  /// No description provided for @guidePayoutConfirmBody.
  ///
  /// In en, this message translates to:
  /// **'If the pot is yours, tell us when it reaches you, or that it did not. Either answer protects you.'**
  String get guidePayoutConfirmBody;

  /// No description provided for @approvals.
  ///
  /// In en, this message translates to:
  /// **'Approvals'**
  String get approvals;

  /// No description provided for @payoutAttemptFailed.
  ///
  /// In en, this message translates to:
  /// **'Sending attempt {number} did not go through.'**
  String payoutAttemptFailed(String number);

  /// No description provided for @payoutCancel.
  ///
  /// In en, this message translates to:
  /// **'Cancel this payout'**
  String get payoutCancel;

  /// No description provided for @payoutCancelHint.
  ///
  /// In en, this message translates to:
  /// **'The request is withdrawn. You can make it again later.'**
  String get payoutCancelHint;

  /// No description provided for @guideDetailsNameTitle.
  ///
  /// In en, this message translates to:
  /// **'Your name as on your ID'**
  String get guideDetailsNameTitle;

  /// No description provided for @guideDetailsNameBody.
  ///
  /// In en, this message translates to:
  /// **'The ID check compares these details with your document, so write them exactly.'**
  String get guideDetailsNameBody;

  /// No description provided for @guideDetailsPhoneTitle.
  ///
  /// In en, this message translates to:
  /// **'Your phone number'**
  String get guideDetailsPhoneTitle;

  /// No description provided for @guideDetailsPhoneBody.
  ///
  /// In en, this message translates to:
  /// **'Change it here. The new number gets a code by SMS first.'**
  String get guideDetailsPhoneBody;

  /// No description provided for @guideDetailsCloseTitle.
  ///
  /// In en, this message translates to:
  /// **'Closing your account'**
  String get guideDetailsCloseTitle;

  /// No description provided for @guideDetailsCloseBody.
  ///
  /// In en, this message translates to:
  /// **'Your account is deleted after a waiting period. Until then you can keep it.'**
  String get guideDetailsCloseBody;

  /// No description provided for @detailsTitle.
  ///
  /// In en, this message translates to:
  /// **'Your details'**
  String get detailsTitle;

  /// No description provided for @detailsNameTitle.
  ///
  /// In en, this message translates to:
  /// **'Your name'**
  String get detailsNameTitle;

  /// No description provided for @detailsNameHint.
  ///
  /// In en, this message translates to:
  /// **'Write it as it is on your ID.'**
  String get detailsNameHint;

  /// No description provided for @givenName.
  ///
  /// In en, this message translates to:
  /// **'First name'**
  String get givenName;

  /// No description provided for @nameNeeded.
  ///
  /// In en, this message translates to:
  /// **'Please enter this.'**
  String get nameNeeded;

  /// No description provided for @fatherName.
  ///
  /// In en, this message translates to:
  /// **'Father\'s name'**
  String get fatherName;

  /// No description provided for @grandfatherName.
  ///
  /// In en, this message translates to:
  /// **'Grandfather\'s name'**
  String get grandfatherName;

  /// No description provided for @displayName.
  ///
  /// In en, this message translates to:
  /// **'Name others see'**
  String get displayName;

  /// No description provided for @displayNameHint.
  ///
  /// In en, this message translates to:
  /// **'Like \"Abebe K.\" Leave empty to use your first name.'**
  String get displayNameHint;

  /// No description provided for @birthDate.
  ///
  /// In en, this message translates to:
  /// **'Date of birth'**
  String get birthDate;

  /// No description provided for @notSet.
  ///
  /// In en, this message translates to:
  /// **'Not set'**
  String get notSet;

  /// No description provided for @addressTitle.
  ///
  /// In en, this message translates to:
  /// **'Address'**
  String get addressTitle;

  /// No description provided for @addrRegion.
  ///
  /// In en, this message translates to:
  /// **'Region'**
  String get addrRegion;

  /// No description provided for @addrCity.
  ///
  /// In en, this message translates to:
  /// **'City'**
  String get addrCity;

  /// No description provided for @addrSubCity.
  ///
  /// In en, this message translates to:
  /// **'Sub-city'**
  String get addrSubCity;

  /// No description provided for @addrWoreda.
  ///
  /// In en, this message translates to:
  /// **'Woreda'**
  String get addrWoreda;

  /// No description provided for @addrKebele.
  ///
  /// In en, this message translates to:
  /// **'Kebele'**
  String get addrKebele;

  /// No description provided for @change.
  ///
  /// In en, this message translates to:
  /// **'Change'**
  String get change;

  /// No description provided for @phoneChanged.
  ///
  /// In en, this message translates to:
  /// **'Your phone number is changed.'**
  String get phoneChanged;

  /// No description provided for @phoneChangeTitle.
  ///
  /// In en, this message translates to:
  /// **'Change phone number'**
  String get phoneChangeTitle;

  /// No description provided for @phoneChangeHint.
  ///
  /// In en, this message translates to:
  /// **'We send a code to the new number. You sign in with it from then on.'**
  String get phoneChangeHint;

  /// No description provided for @newPhone.
  ///
  /// In en, this message translates to:
  /// **'New phone number'**
  String get newPhone;

  /// No description provided for @closeScheduled.
  ///
  /// In en, this message translates to:
  /// **'Your account will be closed on {date}.'**
  String closeScheduled(String date);

  /// No description provided for @closeKeepHint.
  ///
  /// In en, this message translates to:
  /// **'Changed your mind? Keep your account and nothing is lost.'**
  String get closeKeepHint;

  /// No description provided for @closeKept.
  ///
  /// In en, this message translates to:
  /// **'Your account stays open.'**
  String get closeKept;

  /// No description provided for @closeKeep.
  ///
  /// In en, this message translates to:
  /// **'Keep my account'**
  String get closeKeep;

  /// No description provided for @closeAccount.
  ///
  /// In en, this message translates to:
  /// **'Close my account'**
  String get closeAccount;

  /// No description provided for @closeAccountHint.
  ///
  /// In en, this message translates to:
  /// **'You need to have left all your Ekubs first.'**
  String get closeAccountHint;

  /// No description provided for @closeAccountConfirm.
  ///
  /// In en, this message translates to:
  /// **'Your account will be closed after a waiting period. Until then you can keep it.'**
  String get closeAccountConfirm;

  /// No description provided for @guidePrefsTitle.
  ///
  /// In en, this message translates to:
  /// **'Choose how we reach you'**
  String get guidePrefsTitle;

  /// No description provided for @guidePrefsBody.
  ///
  /// In en, this message translates to:
  /// **'For each kind of message, turn app alerts and SMS on or off.'**
  String get guidePrefsBody;

  /// No description provided for @guidePrefsLockedTitle.
  ///
  /// In en, this message translates to:
  /// **'Some always arrive'**
  String get guidePrefsLockedTitle;

  /// No description provided for @guidePrefsLockedBody.
  ///
  /// In en, this message translates to:
  /// **'Messages with a lock protect your account and money, so they cannot be turned off.'**
  String get guidePrefsLockedBody;

  /// No description provided for @prefsTitle.
  ///
  /// In en, this message translates to:
  /// **'Notifications'**
  String get prefsTitle;

  /// No description provided for @prefsLockedNote.
  ///
  /// In en, this message translates to:
  /// **'Messages with a lock always arrive, because they protect your account and money.'**
  String get prefsLockedNote;

  /// No description provided for @channelPush.
  ///
  /// In en, this message translates to:
  /// **'App'**
  String get channelPush;

  /// No description provided for @channelSms.
  ///
  /// In en, this message translates to:
  /// **'SMS'**
  String get channelSms;

  /// No description provided for @channelInbox.
  ///
  /// In en, this message translates to:
  /// **'Messages'**
  String get channelInbox;

  /// No description provided for @catSecurity.
  ///
  /// In en, this message translates to:
  /// **'Security'**
  String get catSecurity;

  /// No description provided for @catSecurityBody.
  ///
  /// In en, this message translates to:
  /// **'Sign-ins, PIN and phone changes'**
  String get catSecurityBody;

  /// No description provided for @catPayment.
  ///
  /// In en, this message translates to:
  /// **'Payments'**
  String get catPayment;

  /// No description provided for @catPaymentBody.
  ///
  /// In en, this message translates to:
  /// **'Receipts and pots paid to you'**
  String get catPaymentBody;

  /// No description provided for @catRound.
  ///
  /// In en, this message translates to:
  /// **'Reminders'**
  String get catRound;

  /// No description provided for @catRoundBody.
  ///
  /// In en, this message translates to:
  /// **'When a payment is due or late'**
  String get catRoundBody;

  /// No description provided for @catGroup.
  ///
  /// In en, this message translates to:
  /// **'Your Ekubs'**
  String get catGroup;

  /// No description provided for @catGroupBody.
  ///
  /// In en, this message translates to:
  /// **'Announcements, members and votes'**
  String get catGroupBody;

  /// No description provided for @catNews.
  ///
  /// In en, this message translates to:
  /// **'News and offers'**
  String get catNews;

  /// No description provided for @catNewsBody.
  ///
  /// In en, this message translates to:
  /// **'Now and then, from Digital Ekub'**
  String get catNewsBody;

  /// No description provided for @guideAccountsListTitle.
  ///
  /// In en, this message translates to:
  /// **'Where your pots go'**
  String get guideAccountsListTitle;

  /// No description provided for @guideAccountsListBody.
  ///
  /// In en, this message translates to:
  /// **'Your wallets and bank accounts, each with its logo. The one with a star receives your pots.'**
  String get guideAccountsListBody;

  /// No description provided for @guideAccountsAddTitle.
  ///
  /// In en, this message translates to:
  /// **'Add one'**
  String get guideAccountsAddTitle;

  /// No description provided for @guideAccountsAddBody.
  ///
  /// In en, this message translates to:
  /// **'Pick telebirr, CBE Birr, M-Pesa or your bank by its logo, then enter the number.'**
  String get guideAccountsAddBody;

  /// No description provided for @guideAccountsNameTitle.
  ///
  /// In en, this message translates to:
  /// **'The name must match'**
  String get guideAccountsNameTitle;

  /// No description provided for @guideAccountsNameBody.
  ///
  /// In en, this message translates to:
  /// **'We check that the name on the account matches your ID, so money only reaches you.'**
  String get guideAccountsNameBody;

  /// No description provided for @accountAdd.
  ///
  /// In en, this message translates to:
  /// **'Add an account'**
  String get accountAdd;

  /// No description provided for @accountsIntro.
  ///
  /// In en, this message translates to:
  /// **'Where we send your pot when it is your turn.'**
  String get accountsIntro;

  /// No description provided for @accountsEmpty.
  ///
  /// In en, this message translates to:
  /// **'No accounts yet'**
  String get accountsEmpty;

  /// No description provided for @accountsEmptyBody.
  ///
  /// In en, this message translates to:
  /// **'Add telebirr, CBE Birr, M-Pesa or a bank account to receive your pot.'**
  String get accountsEmptyBody;

  /// No description provided for @accountDefault.
  ///
  /// In en, this message translates to:
  /// **'Receives your pots'**
  String get accountDefault;

  /// No description provided for @accountCooling.
  ///
  /// In en, this message translates to:
  /// **'Usable soon'**
  String get accountCooling;

  /// No description provided for @accountRemove.
  ///
  /// In en, this message translates to:
  /// **'Remove account'**
  String get accountRemove;

  /// No description provided for @accountNameMatched.
  ///
  /// In en, this message translates to:
  /// **'Name checked'**
  String get accountNameMatched;

  /// No description provided for @accountNameMismatch.
  ///
  /// In en, this message translates to:
  /// **'Name does not match your ID'**
  String get accountNameMismatch;

  /// No description provided for @accountNameChecking.
  ///
  /// In en, this message translates to:
  /// **'Checking the name'**
  String get accountNameChecking;

  /// No description provided for @accountRemoveHint.
  ///
  /// In en, this message translates to:
  /// **'Pots will no longer be sent here.'**
  String get accountRemoveHint;

  /// No description provided for @accountRemoved.
  ///
  /// In en, this message translates to:
  /// **'Account removed.'**
  String get accountRemoved;

  /// No description provided for @accountPickProvider.
  ///
  /// In en, this message translates to:
  /// **'Choose where the money goes.'**
  String get accountPickProvider;

  /// No description provided for @accountCbeForWallet.
  ///
  /// In en, this message translates to:
  /// **'This looks like a CBE bank account number. CBE Birr uses your phone number; for a bank account choose Commercial Bank of Ethiopia.'**
  String get accountCbeForWallet;

  /// No description provided for @accountPhoneForBank.
  ///
  /// In en, this message translates to:
  /// **'This looks like a phone number. Enter the bank account number, or choose a wallet.'**
  String get accountPhoneForBank;

  /// No description provided for @accountBankNumber.
  ///
  /// In en, this message translates to:
  /// **'Enter the account number, 8 to 20 digits.'**
  String get accountBankNumber;

  /// No description provided for @accountWalletPhone.
  ///
  /// In en, this message translates to:
  /// **'Enter the wallet\'s phone number, like 0911 234 567.'**
  String get accountWalletPhone;

  /// No description provided for @accountHolderInvalid.
  ///
  /// In en, this message translates to:
  /// **'Enter the name on the account.'**
  String get accountHolderInvalid;

  /// No description provided for @accountDuplicate.
  ///
  /// In en, this message translates to:
  /// **'You have already added this account.'**
  String get accountDuplicate;

  /// No description provided for @accountWallets.
  ///
  /// In en, this message translates to:
  /// **'Mobile wallets'**
  String get accountWallets;

  /// No description provided for @accountBanks.
  ///
  /// In en, this message translates to:
  /// **'Banks'**
  String get accountBanks;

  /// No description provided for @accountNumberLabel.
  ///
  /// In en, this message translates to:
  /// **'Account number'**
  String get accountNumberLabel;

  /// No description provided for @accountWalletLabel.
  ///
  /// In en, this message translates to:
  /// **'Wallet phone number'**
  String get accountWalletLabel;

  /// No description provided for @accountHolderLabel.
  ///
  /// In en, this message translates to:
  /// **'Name on the account'**
  String get accountHolderLabel;

  /// No description provided for @accountHolderHint.
  ///
  /// In en, this message translates to:
  /// **'As the wallet or bank shows it'**
  String get accountHolderHint;

  /// No description provided for @accountMakeDefault.
  ///
  /// In en, this message translates to:
  /// **'Send my pots here'**
  String get accountMakeDefault;

  /// No description provided for @accountSave.
  ///
  /// In en, this message translates to:
  /// **'Add account'**
  String get accountSave;

  /// No description provided for @guideProfileIdTitle.
  ///
  /// In en, this message translates to:
  /// **'You and your ID check'**
  String get guideProfileIdTitle;

  /// No description provided for @guideProfileIdBody.
  ///
  /// In en, this message translates to:
  /// **'The label under your name shows your ID check. Tap it to send your ID.'**
  String get guideProfileIdBody;

  /// No description provided for @guideProfileMoneyTitle.
  ///
  /// In en, this message translates to:
  /// **'Your account'**
  String get guideProfileMoneyTitle;

  /// No description provided for @guideProfileMoneyBody.
  ///
  /// In en, this message translates to:
  /// **'Your details, where your pots are sent, your payments, messages and security.'**
  String get guideProfileMoneyBody;

  /// No description provided for @guideProfileHelpTitle.
  ///
  /// In en, this message translates to:
  /// **'Help and tips'**
  String get guideProfileHelpTitle;

  /// No description provided for @guideProfileHelpBody.
  ///
  /// In en, this message translates to:
  /// **'Report a problem, turn these tips on or off, and change the language.'**
  String get guideProfileHelpBody;

  /// No description provided for @addYourName.
  ///
  /// In en, this message translates to:
  /// **'Add your name'**
  String get addYourName;

  /// No description provided for @verifyFullCta.
  ///
  /// In en, this message translates to:
  /// **'Get the full ID check to join any Ekub'**
  String get verifyFullCta;

  /// No description provided for @verifyCta.
  ///
  /// In en, this message translates to:
  /// **'Check your ID to join and create Ekubs'**
  String get verifyCta;

  /// No description provided for @groupAccount.
  ///
  /// In en, this message translates to:
  /// **'Account'**
  String get groupAccount;

  /// No description provided for @kycTitle.
  ///
  /// In en, this message translates to:
  /// **'ID check'**
  String get kycTitle;

  /// No description provided for @groupOrganise.
  ///
  /// In en, this message translates to:
  /// **'Organise'**
  String get groupOrganise;

  /// No description provided for @planTitle.
  ///
  /// In en, this message translates to:
  /// **'Your plan'**
  String get planTitle;

  /// No description provided for @organizeLocked.
  ///
  /// In en, this message translates to:
  /// **'Check your ID to organise Ekubs'**
  String get organizeLocked;

  /// No description provided for @groupHelp.
  ///
  /// In en, this message translates to:
  /// **'Help'**
  String get groupHelp;

  /// No description provided for @tipsOn.
  ///
  /// In en, this message translates to:
  /// **'Show tips'**
  String get tipsOn;

  /// No description provided for @tipsOnBody.
  ///
  /// In en, this message translates to:
  /// **'A short tour the first time you open each screen'**
  String get tipsOnBody;

  /// No description provided for @liteMode.
  ///
  /// In en, this message translates to:
  /// **'Lite mode'**
  String get liteMode;

  /// No description provided for @liteModeBody.
  ///
  /// In en, this message translates to:
  /// **'Uses less data: smaller lists, lighter photos, no animations or logos'**
  String get liteModeBody;

  /// No description provided for @tipsReset.
  ///
  /// In en, this message translates to:
  /// **'Show all tips again'**
  String get tipsReset;

  /// No description provided for @tipsResetDone.
  ///
  /// In en, this message translates to:
  /// **'Tips will show again on each screen.'**
  String get tipsResetDone;

  /// No description provided for @signOutEverywhereHint.
  ///
  /// In en, this message translates to:
  /// **'You will be signed out on every phone and browser, including this one.'**
  String get signOutEverywhereHint;

  /// No description provided for @guideSecurityTitle.
  ///
  /// In en, this message translates to:
  /// **'Where you are signed in'**
  String get guideSecurityTitle;

  /// No description provided for @guideSecurityBody.
  ///
  /// In en, this message translates to:
  /// **'Every phone or browser signed in to your account. End any you do not recognise.'**
  String get guideSecurityBody;

  /// No description provided for @guideSecurityDevicesTitle.
  ///
  /// In en, this message translates to:
  /// **'Trusted devices'**
  String get guideSecurityDevicesTitle;

  /// No description provided for @guideSecurityDevicesBody.
  ///
  /// In en, this message translates to:
  /// **'Phones that do not need an SMS code to sign in. Forget one you no longer use.'**
  String get guideSecurityDevicesBody;

  /// No description provided for @guidePlanTitle.
  ///
  /// In en, this message translates to:
  /// **'Your plan'**
  String get guidePlanTitle;

  /// No description provided for @guidePlanBody.
  ///
  /// In en, this message translates to:
  /// **'How many Ekubs you can run at once, and how many members each can have.'**
  String get guidePlanBody;

  /// No description provided for @guidePlansTitle.
  ///
  /// In en, this message translates to:
  /// **'Need more?'**
  String get guidePlansTitle;

  /// No description provided for @guidePlansBody.
  ///
  /// In en, this message translates to:
  /// **'Choose a bigger plan and pay with your wallet.'**
  String get guidePlansBody;

  /// No description provided for @planYours.
  ///
  /// In en, this message translates to:
  /// **'Your plan'**
  String get planYours;

  /// No description provided for @planAllows.
  ///
  /// In en, this message translates to:
  /// **'Up to {groups} Ekubs at once, {members} members each'**
  String planAllows(String groups, String members);

  /// No description provided for @planEnds.
  ///
  /// In en, this message translates to:
  /// **'Ends {date}'**
  String planEnds(String date);

  /// No description provided for @planRenews.
  ///
  /// In en, this message translates to:
  /// **'Renews {date}'**
  String planRenews(String date);

  /// No description provided for @planCancel.
  ///
  /// In en, this message translates to:
  /// **'Cancel plan'**
  String get planCancel;

  /// No description provided for @plansTitle.
  ///
  /// In en, this message translates to:
  /// **'Plans'**
  String get plansTitle;

  /// No description provided for @plansNone.
  ///
  /// In en, this message translates to:
  /// **'No plans available right now.'**
  String get plansNone;

  /// No description provided for @invoicesTitle.
  ///
  /// In en, this message translates to:
  /// **'Bills'**
  String get invoicesTitle;

  /// No description provided for @invoicePaid.
  ///
  /// In en, this message translates to:
  /// **'Paid {date}'**
  String invoicePaid(String date);

  /// No description provided for @invoiceDue.
  ///
  /// In en, this message translates to:
  /// **'Due {date}'**
  String invoiceDue(String date);

  /// No description provided for @planCancelHint.
  ///
  /// In en, this message translates to:
  /// **'Your plan stays until the end of the period you paid for.'**
  String get planCancelHint;

  /// No description provided for @perMonth.
  ///
  /// In en, this message translates to:
  /// **'a month'**
  String get perMonth;

  /// No description provided for @perQuarter.
  ///
  /// In en, this message translates to:
  /// **'every 3 months'**
  String get perQuarter;

  /// No description provided for @perYear.
  ///
  /// In en, this message translates to:
  /// **'a year'**
  String get perYear;

  /// No description provided for @planCurrent.
  ///
  /// In en, this message translates to:
  /// **'Current plan'**
  String get planCurrent;

  /// No description provided for @planChoose.
  ///
  /// In en, this message translates to:
  /// **'Choose {name}'**
  String planChoose(String name);

  /// No description provided for @paymentStartedTitle.
  ///
  /// In en, this message translates to:
  /// **'Payment started'**
  String get paymentStartedTitle;

  /// No description provided for @guideKycLevelTitle.
  ///
  /// In en, this message translates to:
  /// **'Your level'**
  String get guideKycLevelTitle;

  /// No description provided for @guideKycLevelBody.
  ///
  /// In en, this message translates to:
  /// **'The basic check lets you join and run private Ekubs; the full check opens every kind of Ekub.'**
  String get guideKycLevelBody;

  /// No description provided for @guideKycPhotoTitle.
  ///
  /// In en, this message translates to:
  /// **'Send a photo of your ID'**
  String get guideKycPhotoTitle;

  /// No description provided for @guideKycPhotoBody.
  ///
  /// In en, this message translates to:
  /// **'Take it in good light, flat, with all four corners showing. For the full check, add a photo of your face.'**
  String get guideKycPhotoBody;

  /// No description provided for @guideKycWaitTitle.
  ///
  /// In en, this message translates to:
  /// **'Then we check'**
  String get guideKycWaitTitle;

  /// No description provided for @guideKycWaitBody.
  ///
  /// In en, this message translates to:
  /// **'Usually within a day. We send you a message when it is done.'**
  String get guideKycWaitBody;

  /// No description provided for @kycYourLevel.
  ///
  /// In en, this message translates to:
  /// **'Your level'**
  String get kycYourLevel;

  /// No description provided for @kycFullAllows.
  ///
  /// In en, this message translates to:
  /// **'You can join and run every kind of Ekub.'**
  String get kycFullAllows;

  /// No description provided for @kycBasicAllows.
  ///
  /// In en, this message translates to:
  /// **'You can join and run private Ekubs. The full check also opens public ones.'**
  String get kycBasicAllows;

  /// No description provided for @kycPhoneAllows.
  ///
  /// In en, this message translates to:
  /// **'Only your phone is checked. Send your ID to join an Ekub.'**
  String get kycPhoneAllows;

  /// No description provided for @kycWaitingTitle.
  ///
  /// In en, this message translates to:
  /// **'We are checking your ID'**
  String get kycWaitingTitle;

  /// No description provided for @kycWaitingBody.
  ///
  /// In en, this message translates to:
  /// **'Usually within a day. We send you a message when it is done.'**
  String get kycWaitingBody;

  /// No description provided for @kycRejectedTitle.
  ///
  /// In en, this message translates to:
  /// **'We could not accept your ID'**
  String get kycRejectedTitle;

  /// No description provided for @kycInfoTitle.
  ///
  /// In en, this message translates to:
  /// **'We need a little more'**
  String get kycInfoTitle;

  /// No description provided for @kycRejectedBody.
  ///
  /// In en, this message translates to:
  /// **'Read the note below and send it again.'**
  String get kycRejectedBody;

  /// No description provided for @kycHistory.
  ///
  /// In en, this message translates to:
  /// **'Earlier checks'**
  String get kycHistory;

  /// No description provided for @kycSent.
  ///
  /// In en, this message translates to:
  /// **'Sent. We will let you know.'**
  String get kycSent;

  /// No description provided for @kycSendTitle.
  ///
  /// In en, this message translates to:
  /// **'Send your ID'**
  String get kycSendTitle;

  /// No description provided for @kycWhichDoc.
  ///
  /// In en, this message translates to:
  /// **'Which document?'**
  String get kycWhichDoc;

  /// No description provided for @kycDocNumber.
  ///
  /// In en, this message translates to:
  /// **'Document number'**
  String get kycDocNumber;

  /// No description provided for @kycIdPhoto.
  ///
  /// In en, this message translates to:
  /// **'Photo of your ID'**
  String get kycIdPhoto;

  /// No description provided for @kycIdPhotoHint.
  ///
  /// In en, this message translates to:
  /// **'Flat, in good light, all four corners showing.'**
  String get kycIdPhotoHint;

  /// No description provided for @kycSelfie.
  ///
  /// In en, this message translates to:
  /// **'Photo of your face'**
  String get kycSelfie;

  /// No description provided for @kycSelfieHint.
  ///
  /// In en, this message translates to:
  /// **'Look at the camera, no hat or sunglasses.'**
  String get kycSelfieHint;

  /// No description provided for @kycSubmit.
  ///
  /// In en, this message translates to:
  /// **'Send for checking'**
  String get kycSubmit;

  /// No description provided for @kycMissingBoth.
  ///
  /// In en, this message translates to:
  /// **'Add a photo of your ID and of your face.'**
  String get kycMissingBoth;

  /// No description provided for @kycMissing.
  ///
  /// In en, this message translates to:
  /// **'Add a photo of your ID.'**
  String get kycMissing;

  /// No description provided for @photoUnavailable.
  ///
  /// In en, this message translates to:
  /// **'The camera or photos could not be opened. Check the app\'s permissions.'**
  String get photoUnavailable;

  /// No description provided for @uploadPreparing.
  ///
  /// In en, this message translates to:
  /// **'Preparing…'**
  String get uploadPreparing;

  /// No description provided for @uploadSending.
  ///
  /// In en, this message translates to:
  /// **'Sending…'**
  String get uploadSending;

  /// No description provided for @uploadChecking.
  ///
  /// In en, this message translates to:
  /// **'Checking the file…'**
  String get uploadChecking;

  /// No description provided for @uploadReady.
  ///
  /// In en, this message translates to:
  /// **'Ready'**
  String get uploadReady;

  /// No description provided for @photoTake.
  ///
  /// In en, this message translates to:
  /// **'Take photo'**
  String get photoTake;

  /// No description provided for @photoRetake.
  ///
  /// In en, this message translates to:
  /// **'Take again'**
  String get photoRetake;

  /// No description provided for @photoChoose.
  ///
  /// In en, this message translates to:
  /// **'From gallery'**
  String get photoChoose;

  /// No description provided for @guideStep.
  ///
  /// In en, this message translates to:
  /// **'{number} of {total}'**
  String guideStep(String number, String total);

  /// No description provided for @guideClose.
  ///
  /// In en, this message translates to:
  /// **'Close'**
  String get guideClose;

  /// No description provided for @guideSkip.
  ///
  /// In en, this message translates to:
  /// **'Skip'**
  String get guideSkip;

  /// No description provided for @guideBack.
  ///
  /// In en, this message translates to:
  /// **'Back'**
  String get guideBack;

  /// No description provided for @guideDone.
  ///
  /// In en, this message translates to:
  /// **'Got it'**
  String get guideDone;

  /// No description provided for @guideNext.
  ///
  /// In en, this message translates to:
  /// **'Next'**
  String get guideNext;

  /// No description provided for @guideTurnOff.
  ///
  /// In en, this message translates to:
  /// **'Don\'t show tips again'**
  String get guideTurnOff;

  /// No description provided for @guideHelp.
  ///
  /// In en, this message translates to:
  /// **'How this screen works'**
  String get guideHelp;

  /// No description provided for @linkFailed.
  ///
  /// In en, this message translates to:
  /// **'The link could not be opened.'**
  String get linkFailed;

  /// No description provided for @uploadType.
  ///
  /// In en, this message translates to:
  /// **'Use a photo (JPG or PNG) or a PDF.'**
  String get uploadType;

  /// No description provided for @uploadSize.
  ///
  /// In en, this message translates to:
  /// **'The file is too big. The limit is 10 MB.'**
  String get uploadSize;

  /// No description provided for @uploadTransfer.
  ///
  /// In en, this message translates to:
  /// **'Sending failed. Check your connection and try again.'**
  String get uploadTransfer;

  /// No description provided for @uploadSlow.
  ///
  /// In en, this message translates to:
  /// **'The check is taking long. Try again in a minute.'**
  String get uploadSlow;

  /// No description provided for @uploadRejected.
  ///
  /// In en, this message translates to:
  /// **'This file could not be accepted. Try another one.'**
  String get uploadRejected;

  /// No description provided for @levelPhone.
  ///
  /// In en, this message translates to:
  /// **'Phone checked'**
  String get levelPhone;

  /// No description provided for @docFayda.
  ///
  /// In en, this message translates to:
  /// **'Fayda national ID'**
  String get docFayda;

  /// No description provided for @docKebele.
  ///
  /// In en, this message translates to:
  /// **'Kebele ID'**
  String get docKebele;

  /// No description provided for @docPassport.
  ///
  /// In en, this message translates to:
  /// **'Passport'**
  String get docPassport;

  /// No description provided for @docDriving.
  ///
  /// In en, this message translates to:
  /// **'Driving licence'**
  String get docDriving;

  /// No description provided for @docSelfie.
  ///
  /// In en, this message translates to:
  /// **'Face photo'**
  String get docSelfie;

  /// No description provided for @freqDaily.
  ///
  /// In en, this message translates to:
  /// **'Daily'**
  String get freqDaily;

  /// No description provided for @freqWeekly.
  ///
  /// In en, this message translates to:
  /// **'Weekly'**
  String get freqWeekly;

  /// No description provided for @freqBiweekly.
  ///
  /// In en, this message translates to:
  /// **'Every 2 weeks'**
  String get freqBiweekly;

  /// No description provided for @freqMonthly.
  ///
  /// In en, this message translates to:
  /// **'Monthly'**
  String get freqMonthly;

  /// No description provided for @roleOrganizer.
  ///
  /// In en, this message translates to:
  /// **'Organiser'**
  String get roleOrganizer;

  /// No description provided for @roleAdmin.
  ///
  /// In en, this message translates to:
  /// **'Helper'**
  String get roleAdmin;

  /// No description provided for @roleMember.
  ///
  /// In en, this message translates to:
  /// **'Member'**
  String get roleMember;

  /// No description provided for @topicNotRecorded.
  ///
  /// In en, this message translates to:
  /// **'My payment is not showing'**
  String get topicNotRecorded;

  /// No description provided for @topicAmount.
  ///
  /// In en, this message translates to:
  /// **'Wrong amount'**
  String get topicAmount;

  /// No description provided for @topicPayout.
  ///
  /// In en, this message translates to:
  /// **'I did not get my pot'**
  String get topicPayout;

  /// No description provided for @topicUnauthorised.
  ///
  /// In en, this message translates to:
  /// **'A payment I did not make'**
  String get topicUnauthorised;

  /// No description provided for @topicOrganizer.
  ///
  /// In en, this message translates to:
  /// **'A problem with the organiser'**
  String get topicOrganizer;

  /// No description provided for @topicMemberDefault.
  ///
  /// In en, this message translates to:
  /// **'A member is not paying'**
  String get topicMemberDefault;

  /// No description provided for @topicRefund.
  ///
  /// In en, this message translates to:
  /// **'I want money back'**
  String get topicRefund;

  /// No description provided for @topicAccess.
  ///
  /// In en, this message translates to:
  /// **'I cannot get into my account'**
  String get topicAccess;

  /// No description provided for @topicOther.
  ///
  /// In en, this message translates to:
  /// **'Something else'**
  String get topicOther;

  /// No description provided for @methodOther.
  ///
  /// In en, this message translates to:
  /// **'Another way'**
  String get methodOther;

  /// No description provided for @deckPosition.
  ///
  /// In en, this message translates to:
  /// **'{n} of {total}'**
  String deckPosition(String n, String total);

  /// No description provided for @deckPrevious.
  ///
  /// In en, this message translates to:
  /// **'Previous Ekub'**
  String get deckPrevious;

  /// No description provided for @deckNext.
  ///
  /// In en, this message translates to:
  /// **'Next Ekub'**
  String get deckNext;

  /// No description provided for @deckMore.
  ///
  /// In en, this message translates to:
  /// **'Tap to see more'**
  String get deckMore;

  /// No description provided for @deckLess.
  ///
  /// In en, this message translates to:
  /// **'Show less'**
  String get deckLess;

  /// No description provided for @deckSwipe.
  ///
  /// In en, this message translates to:
  /// **'Swipe to see other Ekubs'**
  String get deckSwipe;

  /// No description provided for @deckFeatured.
  ///
  /// In en, this message translates to:
  /// **'Featured'**
  String get deckFeatured;

  /// No description provided for @deckOpen.
  ///
  /// In en, this message translates to:
  /// **'See details'**
  String get deckOpen;

  /// No description provided for @deckOrganizerDone.
  ///
  /// In en, this message translates to:
  /// **'Finished Ekubs: {count}'**
  String deckOrganizerDone(String count);

  /// No description provided for @deckGoal.
  ///
  /// In en, this message translates to:
  /// **'Saving for: {name}'**
  String deckGoal(String name);

  /// No description provided for @deckMembers.
  ///
  /// In en, this message translates to:
  /// **'Members so far'**
  String get deckMembers;

  /// No description provided for @denyWhyTitle.
  ///
  /// In en, this message translates to:
  /// **'Why did it not reach you?'**
  String get denyWhyTitle;

  /// No description provided for @denyWhyHint.
  ///
  /// In en, this message translates to:
  /// **'The payer sees this, so they can check their transfer or open a dispute.'**
  String get denyWhyHint;

  /// No description provided for @payToTitle.
  ///
  /// In en, this message translates to:
  /// **'Where members pay you'**
  String get payToTitle;

  /// No description provided for @payToHint.
  ///
  /// In en, this message translates to:
  /// **'Members see this account when they pay. Pick one of your receiving accounts.'**
  String get payToHint;

  /// No description provided for @payToNone.
  ///
  /// In en, this message translates to:
  /// **'You have no receiving account ready. Add one first: it can be used after its short waiting time.'**
  String get payToNone;

  /// No description provided for @payToAdd.
  ///
  /// In en, this message translates to:
  /// **'Add a receiving account'**
  String get payToAdd;

  /// No description provided for @payToNow.
  ///
  /// In en, this message translates to:
  /// **'Now: {account}. Pick another to change it.'**
  String payToNow(String account);

  /// No description provided for @errPayTo.
  ///
  /// In en, this message translates to:
  /// **'Choose the account members pay into.'**
  String get errPayTo;

  /// No description provided for @kycIdFront.
  ///
  /// In en, this message translates to:
  /// **'Front of the ID'**
  String get kycIdFront;

  /// No description provided for @kycIdBack.
  ///
  /// In en, this message translates to:
  /// **'Back of the ID'**
  String get kycIdBack;

  /// No description provided for @kycIdBackHint.
  ///
  /// In en, this message translates to:
  /// **'Turn the card over. All of it in the photo, nothing covered.'**
  String get kycIdBackHint;

  /// No description provided for @kycFaceStraight.
  ///
  /// In en, this message translates to:
  /// **'Your face, looking straight'**
  String get kycFaceStraight;

  /// No description provided for @kycFaceLeft.
  ///
  /// In en, this message translates to:
  /// **'Your face, turned to the left'**
  String get kycFaceLeft;

  /// No description provided for @kycFaceRight.
  ///
  /// In en, this message translates to:
  /// **'Your face, turned to the right'**
  String get kycFaceRight;

  /// No description provided for @kycFaceTurnHint.
  ///
  /// In en, this message translates to:
  /// **'Three photos show it is really you, now. Good light, no hat or dark glasses.'**
  String get kycFaceTurnHint;

  /// No description provided for @kycFanLabel.
  ///
  /// In en, this message translates to:
  /// **'Fayda number (FAN)'**
  String get kycFanLabel;

  /// No description provided for @kycFanHint.
  ///
  /// In en, this message translates to:
  /// **'The 16 digits printed on your Fayda card.'**
  String get kycFanHint;

  /// No description provided for @errFan.
  ///
  /// In en, this message translates to:
  /// **'The FAN has 16 digits.'**
  String get errFan;

  /// No description provided for @kycMissingFull.
  ///
  /// In en, this message translates to:
  /// **'Add every photo and the number to send it.'**
  String get kycMissingFull;

  /// No description provided for @signTitle.
  ///
  /// In en, this message translates to:
  /// **'Sign the agreement'**
  String get signTitle;

  /// No description provided for @signHint.
  ///
  /// In en, this message translates to:
  /// **'Sign with your finger, the way you sign on paper. Then we send a code to your phone to make sure it is you.'**
  String get signHint;

  /// No description provided for @signCodeHint.
  ///
  /// In en, this message translates to:
  /// **'Type the 6-digit code we sent to your phone. Signing confirms your place in this Ekub.'**
  String get signCodeHint;

  /// No description provided for @signPadEmpty.
  ///
  /// In en, this message translates to:
  /// **'Empty signature box'**
  String get signPadEmpty;

  /// No description provided for @signPadDone.
  ///
  /// In en, this message translates to:
  /// **'Your signature'**
  String get signPadDone;

  /// No description provided for @signLine.
  ///
  /// In en, this message translates to:
  /// **'Sign inside the box'**
  String get signLine;

  /// No description provided for @clear.
  ///
  /// In en, this message translates to:
  /// **'Clear'**
  String get clear;

  /// No description provided for @signSendCode.
  ///
  /// In en, this message translates to:
  /// **'Send me the code'**
  String get signSendCode;

  /// No description provided for @signCodeLabel.
  ///
  /// In en, this message translates to:
  /// **'Code from the SMS'**
  String get signCodeLabel;

  /// No description provided for @signSubmit.
  ///
  /// In en, this message translates to:
  /// **'Sign and confirm my place'**
  String get signSubmit;

  /// No description provided for @signResend.
  ///
  /// In en, this message translates to:
  /// **'Send the code again'**
  String get signResend;

  /// No description provided for @signResendIn.
  ///
  /// In en, this message translates to:
  /// **'Send again in {seconds} s'**
  String signResendIn(String seconds);

  /// No description provided for @signDone.
  ///
  /// In en, this message translates to:
  /// **'Signed. Your place is confirmed.'**
  String get signDone;

  /// No description provided for @signRequired.
  ///
  /// In en, this message translates to:
  /// **'This Ekub asks for your signature to confirm your place.'**
  String get signRequired;

  /// No description provided for @signInstead.
  ///
  /// In en, this message translates to:
  /// **'Sign the agreement instead'**
  String get signInstead;

  /// No description provided for @signedCopies.
  ///
  /// In en, this message translates to:
  /// **'Signed agreements'**
  String get signedCopies;

  /// No description provided for @signedOn.
  ///
  /// In en, this message translates to:
  /// **'Signed on {date} · tap for the PDF'**
  String signedOn(String date);

  /// No description provided for @signedCopyPending.
  ///
  /// In en, this message translates to:
  /// **'The signed copy is being made'**
  String get signedCopyPending;

  /// No description provided for @certTitle.
  ///
  /// In en, this message translates to:
  /// **'Savings certificate'**
  String get certTitle;

  /// No description provided for @certIntro.
  ///
  /// In en, this message translates to:
  /// **'A PDF of your Ekub record, with a QR code anyone can scan to check it is genuine. Banks and microfinance offices can use it.'**
  String get certIntro;

  /// No description provided for @certNone.
  ///
  /// In en, this message translates to:
  /// **'No certificate yet'**
  String get certNone;

  /// No description provided for @certMake.
  ///
  /// In en, this message translates to:
  /// **'Make my certificate'**
  String get certMake;

  /// No description provided for @certMakeNew.
  ///
  /// In en, this message translates to:
  /// **'Make a new one with today\'s record'**
  String get certMakeNew;

  /// No description provided for @certMade.
  ///
  /// In en, this message translates to:
  /// **'Your certificate is ready.'**
  String get certMade;

  /// No description provided for @certTotals.
  ///
  /// In en, this message translates to:
  /// **'{ekubs} Ekubs · paid in {paid} · received {received}'**
  String certTotals(String ekubs, String paid, String received);

  /// No description provided for @certWithdrawnOn.
  ///
  /// In en, this message translates to:
  /// **'Withdrawn {date}'**
  String certWithdrawnOn(String date);

  /// No description provided for @certPdf.
  ///
  /// In en, this message translates to:
  /// **'PDF'**
  String get certPdf;

  /// No description provided for @certCopyLink.
  ///
  /// In en, this message translates to:
  /// **'Copy the check link'**
  String get certCopyLink;

  /// No description provided for @certLinkCopied.
  ///
  /// In en, this message translates to:
  /// **'Link copied'**
  String get certLinkCopied;

  /// No description provided for @certWithdraw.
  ///
  /// In en, this message translates to:
  /// **'Withdraw'**
  String get certWithdraw;

  /// No description provided for @certWithdrawTitle.
  ///
  /// In en, this message translates to:
  /// **'Withdraw this certificate?'**
  String get certWithdrawTitle;

  /// No description provided for @certWithdrawBody.
  ///
  /// In en, this message translates to:
  /// **'Whoever scans it will see it was withdrawn. You can make a new one at any time.'**
  String get certWithdrawBody;

  /// No description provided for @certWithdrawn.
  ///
  /// In en, this message translates to:
  /// **'Certificate withdrawn.'**
  String get certWithdrawn;

  /// No description provided for @helpTitle.
  ///
  /// In en, this message translates to:
  /// **'Help a relative'**
  String get helpTitle;

  /// No description provided for @helpIntro.
  ///
  /// In en, this message translates to:
  /// **'Pay and follow Ekubs for a parent or relative who has their own account. They agree with a code we send to their phone.'**
  String get helpIntro;

  /// No description provided for @helpBackFirst.
  ///
  /// In en, this message translates to:
  /// **'Go back to your own account to change who you help.'**
  String get helpBackFirst;

  /// No description provided for @helpPeopleIHelp.
  ///
  /// In en, this message translates to:
  /// **'People I help'**
  String get helpPeopleIHelp;

  /// No description provided for @helpNobody.
  ///
  /// In en, this message translates to:
  /// **'Nobody yet'**
  String get helpNobody;

  /// No description provided for @helpAdd.
  ///
  /// In en, this message translates to:
  /// **'Help someone new'**
  String get helpAdd;

  /// No description provided for @helpHelpedBy.
  ///
  /// In en, this message translates to:
  /// **'People who help me'**
  String get helpHelpedBy;

  /// No description provided for @helpWaiting.
  ///
  /// In en, this message translates to:
  /// **'Waiting for their code'**
  String get helpWaiting;

  /// No description provided for @helpStop.
  ///
  /// In en, this message translates to:
  /// **'Stop helping'**
  String get helpStop;

  /// No description provided for @helpStopBody.
  ///
  /// In en, this message translates to:
  /// **'You will no longer see or pay for {name}\'s Ekubs.'**
  String helpStopBody(String name);

  /// No description provided for @helpActFor.
  ///
  /// In en, this message translates to:
  /// **'Act for {name}'**
  String helpActFor(String name);

  /// No description provided for @helpRemove.
  ///
  /// In en, this message translates to:
  /// **'Remove'**
  String get helpRemove;

  /// No description provided for @helpTheirCode.
  ///
  /// In en, this message translates to:
  /// **'Their code'**
  String get helpTheirCode;

  /// No description provided for @helpPhone.
  ///
  /// In en, this message translates to:
  /// **'Their phone number'**
  String get helpPhone;

  /// No description provided for @helpPhoneHint.
  ///
  /// In en, this message translates to:
  /// **'They must already have a Digital Ekub account.'**
  String get helpPhoneHint;

  /// No description provided for @helpTheyAre.
  ///
  /// In en, this message translates to:
  /// **'They are'**
  String get helpTheyAre;

  /// No description provided for @helpSendCode.
  ///
  /// In en, this message translates to:
  /// **'Send them a code'**
  String get helpSendCode;

  /// No description provided for @helpCodeHint.
  ///
  /// In en, this message translates to:
  /// **'We sent a 6-digit code to their phone. Ask them for it, and only if they agree that you help them.'**
  String get helpCodeHint;

  /// No description provided for @helpConfirmed.
  ///
  /// In en, this message translates to:
  /// **'Done. You can now act for them.'**
  String get helpConfirmed;

  /// No description provided for @helpActing.
  ///
  /// In en, this message translates to:
  /// **'You are helping {name}'**
  String helpActing(String name);

  /// No description provided for @helpBack.
  ///
  /// In en, this message translates to:
  /// **'My account'**
  String get helpBack;

  /// No description provided for @relParent.
  ///
  /// In en, this message translates to:
  /// **'My mother or father'**
  String get relParent;

  /// No description provided for @relChild.
  ///
  /// In en, this message translates to:
  /// **'My son or daughter'**
  String get relChild;

  /// No description provided for @relSpouse.
  ///
  /// In en, this message translates to:
  /// **'My husband or wife'**
  String get relSpouse;

  /// No description provided for @relSibling.
  ///
  /// In en, this message translates to:
  /// **'My brother or sister'**
  String get relSibling;

  /// No description provided for @relRelative.
  ///
  /// In en, this message translates to:
  /// **'Another relative'**
  String get relRelative;

  /// No description provided for @relOther.
  ///
  /// In en, this message translates to:
  /// **'Someone else I help'**
  String get relOther;

  /// No description provided for @shareTelegram.
  ///
  /// In en, this message translates to:
  /// **'Telegram'**
  String get shareTelegram;

  /// No description provided for @shareEkub.
  ///
  /// In en, this message translates to:
  /// **'Share this Ekub'**
  String get shareEkub;

  /// No description provided for @shareEkubText.
  ///
  /// In en, this message translates to:
  /// **'Join the Ekub \"{name}\" on Digital Ekub'**
  String shareEkubText(String name);

  /// No description provided for @shareEkubHint.
  ///
  /// In en, this message translates to:
  /// **'When their Ekub starts, it counts for your referral rewards.'**
  String get shareEkubHint;

  /// No description provided for @qrLabel.
  ///
  /// In en, this message translates to:
  /// **'The link as a QR code'**
  String get qrLabel;

  /// No description provided for @inviteLink.
  ///
  /// In en, this message translates to:
  /// **'A link'**
  String get inviteLink;

  /// No description provided for @inviteLinkBody.
  ///
  /// In en, this message translates to:
  /// **'Send it on Telegram or show the QR code. Anyone with it can ask to join.'**
  String get inviteLinkBody;

  /// No description provided for @refTitle.
  ///
  /// In en, this message translates to:
  /// **'Invite friends'**
  String get refTitle;

  /// No description provided for @refIntro.
  ///
  /// In en, this message translates to:
  /// **'Share Digital Ekub or a public Ekub. When people you brought start saving, you earn credit for your organizer plan.'**
  String get refIntro;

  /// No description provided for @refShareText.
  ///
  /// In en, this message translates to:
  /// **'Save together with an Ekub on Digital Ekub'**
  String get refShareText;

  /// No description provided for @refQrLabel.
  ///
  /// In en, this message translates to:
  /// **'Your invitation link as a QR code'**
  String get refQrLabel;

  /// No description provided for @refCode.
  ///
  /// In en, this message translates to:
  /// **'Your code: {code}'**
  String refCode(String code);

  /// No description provided for @refJoined.
  ///
  /// In en, this message translates to:
  /// **'Joined through you'**
  String get refJoined;

  /// No description provided for @refStarted.
  ///
  /// In en, this message translates to:
  /// **'Their Ekub started'**
  String get refStarted;

  /// No description provided for @refCredit.
  ///
  /// In en, this message translates to:
  /// **'Credit to use'**
  String get refCredit;

  /// No description provided for @refPaused.
  ///
  /// In en, this message translates to:
  /// **'Rewards are paused at the moment. People you bring are still counted.'**
  String get refPaused;

  /// No description provided for @refRule.
  ///
  /// In en, this message translates to:
  /// **'For every {count} people whose Ekub starts, you get {amount} off your organizer plan.'**
  String refRule(String count, String amount);

  /// No description provided for @refToNext.
  ///
  /// In en, this message translates to:
  /// **'{count} more until the next one.'**
  String refToNext(String count);

  /// No description provided for @refCredits.
  ///
  /// In en, this message translates to:
  /// **'Credit earned'**
  String get refCredits;

  /// No description provided for @refLeft.
  ///
  /// In en, this message translates to:
  /// **'{amount} left'**
  String refLeft(String amount);

  /// No description provided for @goalAsk.
  ///
  /// In en, this message translates to:
  /// **'Saving for something?'**
  String get goalAsk;

  /// No description provided for @goalAskHint.
  ///
  /// In en, this message translates to:
  /// **'Add a goal: members see how much they have saved towards it and how much is left.'**
  String get goalAskHint;

  /// No description provided for @goalWhat.
  ///
  /// In en, this message translates to:
  /// **'What for'**
  String get goalWhat;

  /// No description provided for @goalWhatHint.
  ///
  /// In en, this message translates to:
  /// **'School fees for September'**
  String get goalWhatHint;

  /// No description provided for @goalTarget.
  ///
  /// In en, this message translates to:
  /// **'Target'**
  String get goalTarget;

  /// No description provided for @errGoalName.
  ///
  /// In en, this message translates to:
  /// **'Say what it is for, in at least 3 letters'**
  String get errGoalName;

  /// No description provided for @goalSavingFor.
  ///
  /// In en, this message translates to:
  /// **'Saving for: {name}'**
  String goalSavingFor(String name);

  /// No description provided for @goalPercent.
  ///
  /// In en, this message translates to:
  /// **'{percent}% of the goal saved'**
  String goalPercent(String percent);

  /// No description provided for @goalSaved.
  ///
  /// In en, this message translates to:
  /// **'Saved'**
  String get goalSaved;

  /// No description provided for @goalLeft.
  ///
  /// In en, this message translates to:
  /// **'Left'**
  String get goalLeft;

  /// No description provided for @goalReached.
  ///
  /// In en, this message translates to:
  /// **'Reached'**
  String get goalReached;

  /// No description provided for @goalMine.
  ///
  /// In en, this message translates to:
  /// **'Your own goal.'**
  String get goalMine;

  /// No description provided for @goalGroup.
  ///
  /// In en, this message translates to:
  /// **'The goal the organizer set for everyone.'**
  String get goalGroup;

  /// No description provided for @goalPotShort.
  ///
  /// In en, this message translates to:
  /// **'One pot is less than the target: it takes more than this Ekub to reach it.'**
  String get goalPotShort;

  /// No description provided for @goalSetMine.
  ///
  /// In en, this message translates to:
  /// **'Set my own goal'**
  String get goalSetMine;

  /// No description provided for @goalChange.
  ///
  /// In en, this message translates to:
  /// **'Change my goal'**
  String get goalChange;

  /// No description provided for @goalSave.
  ///
  /// In en, this message translates to:
  /// **'Save my goal'**
  String get goalSave;

  /// No description provided for @goalRemove.
  ///
  /// In en, this message translates to:
  /// **'Remove my goal'**
  String get goalRemove;

  /// No description provided for @stateLinePaid.
  ///
  /// In en, this message translates to:
  /// **'{n} paid'**
  String stateLinePaid(String n);

  /// No description provided for @stateLineChecking.
  ///
  /// In en, this message translates to:
  /// **'{n} being checked'**
  String stateLineChecking(String n);

  /// No description provided for @stateLineLate.
  ///
  /// In en, this message translates to:
  /// **'{n} late'**
  String stateLineLate(String n);

  /// No description provided for @stateLineDue.
  ///
  /// In en, this message translates to:
  /// **'{n} to pay'**
  String stateLineDue(String n);

  /// No description provided for @stateChecking.
  ///
  /// In en, this message translates to:
  /// **'Being checked'**
  String get stateChecking;

  /// No description provided for @stateExcused.
  ///
  /// In en, this message translates to:
  /// **'Excused'**
  String get stateExcused;

  /// No description provided for @trustedPayer.
  ///
  /// In en, this message translates to:
  /// **'Trusted payer'**
  String get trustedPayer;

  /// No description provided for @trustNew.
  ///
  /// In en, this message translates to:
  /// **'New'**
  String get trustNew;

  /// No description provided for @trustExcellent.
  ///
  /// In en, this message translates to:
  /// **'Pays on time'**
  String get trustExcellent;

  /// No description provided for @trustGood.
  ///
  /// In en, this message translates to:
  /// **'Mostly on time'**
  String get trustGood;

  /// No description provided for @trustFair.
  ///
  /// In en, this message translates to:
  /// **'Sometimes late'**
  String get trustFair;

  /// No description provided for @trustLow.
  ///
  /// In en, this message translates to:
  /// **'Often late'**
  String get trustLow;

  /// No description provided for @trustRecord.
  ///
  /// In en, this message translates to:
  /// **'{onTime} on time, {late} late, {missed} missed'**
  String trustRecord(String onTime, String late, String missed);

  /// No description provided for @payingRecord.
  ///
  /// In en, this message translates to:
  /// **'Paying record'**
  String get payingRecord;

  /// No description provided for @drawTitle.
  ///
  /// In en, this message translates to:
  /// **'The draw'**
  String get drawTitle;

  /// No description provided for @drawIntro.
  ///
  /// In en, this message translates to:
  /// **'Who takes the pot in which round is drawn at random, in the open.'**
  String get drawIntro;

  /// No description provided for @drawHeld.
  ///
  /// In en, this message translates to:
  /// **'Drawn {date}.'**
  String drawHeld(String date);

  /// No description provided for @drawCheck.
  ///
  /// In en, this message translates to:
  /// **'Check it yourself'**
  String get drawCheck;

  /// No description provided for @drawSeed.
  ///
  /// In en, this message translates to:
  /// **'Seed'**
  String get drawSeed;

  /// No description provided for @drawReady.
  ///
  /// In en, this message translates to:
  /// **'Everyone is in and confirmed. Hold the draw now: the order is final once drawn.'**
  String get drawReady;

  /// No description provided for @drawHold.
  ///
  /// In en, this message translates to:
  /// **'Hold the draw'**
  String get drawHold;

  /// No description provided for @drawHoldConfirm.
  ///
  /// In en, this message translates to:
  /// **'Hold the draw now? The order cannot be changed afterwards.'**
  String get drawHoldConfirm;

  /// No description provided for @drawWaiting.
  ///
  /// In en, this message translates to:
  /// **'The organizer holds the draw once every place is taken and every member has confirmed.'**
  String get drawWaiting;

  /// No description provided for @swapsTitle.
  ///
  /// In en, this message translates to:
  /// **'Trade turns'**
  String get swapsTitle;

  /// No description provided for @swapsIntro.
  ///
  /// In en, this message translates to:
  /// **'Need the pot sooner? Ask a member with an earlier turn. If they agree, the organizer approves.'**
  String get swapsIntro;

  /// No description provided for @swapAsk.
  ///
  /// In en, this message translates to:
  /// **'Ask for an earlier turn'**
  String get swapAsk;

  /// No description provided for @swapAsks.
  ///
  /// In en, this message translates to:
  /// **'{requester} (turn {rPos}) asks {counterpart} (turn {cPos})'**
  String swapAsks(String requester, String rPos, String counterpart, String cPos);

  /// No description provided for @swapAwaitingMember.
  ///
  /// In en, this message translates to:
  /// **'Waiting for an answer'**
  String get swapAwaitingMember;

  /// No description provided for @swapAwaitingApproval.
  ///
  /// In en, this message translates to:
  /// **'Waiting for approval'**
  String get swapAwaitingApproval;

  /// No description provided for @swapApproved.
  ///
  /// In en, this message translates to:
  /// **'Turns traded'**
  String get swapApproved;

  /// No description provided for @swapDeclined.
  ///
  /// In en, this message translates to:
  /// **'Declined'**
  String get swapDeclined;

  /// No description provided for @swapRejected.
  ///
  /// In en, this message translates to:
  /// **'Not approved'**
  String get swapRejected;

  /// No description provided for @swapCancelled.
  ///
  /// In en, this message translates to:
  /// **'Withdrawn'**
  String get swapCancelled;

  /// No description provided for @swapExpired.
  ///
  /// In en, this message translates to:
  /// **'Expired'**
  String get swapExpired;

  /// No description provided for @swapUntil.
  ///
  /// In en, this message translates to:
  /// **'until {date}'**
  String swapUntil(String date);

  /// No description provided for @swapAgree.
  ///
  /// In en, this message translates to:
  /// **'Agree to trade'**
  String get swapAgree;

  /// No description provided for @swapKeep.
  ///
  /// In en, this message translates to:
  /// **'No, keep my turn'**
  String get swapKeep;

  /// No description provided for @swapWithdraw.
  ///
  /// In en, this message translates to:
  /// **'Withdraw my request'**
  String get swapWithdraw;

  /// No description provided for @swapApprove.
  ///
  /// In en, this message translates to:
  /// **'Approve'**
  String get swapApprove;

  /// No description provided for @swapReject.
  ///
  /// In en, this message translates to:
  /// **'Don\'t approve'**
  String get swapReject;

  /// No description provided for @swapRejectWhy.
  ///
  /// In en, this message translates to:
  /// **'Why not? Both members see this.'**
  String get swapRejectWhy;

  /// No description provided for @swapWho.
  ///
  /// In en, this message translates to:
  /// **'Whose turn you would like'**
  String get swapWho;

  /// No description provided for @swapTurnOf.
  ///
  /// In en, this message translates to:
  /// **'Turn {n}: {name}'**
  String swapTurnOf(String n, String name);

  /// No description provided for @swapNote.
  ///
  /// In en, this message translates to:
  /// **'A word to them (optional)'**
  String get swapNote;

  /// No description provided for @swapSend.
  ///
  /// In en, this message translates to:
  /// **'Ask them'**
  String get swapSend;

  /// No description provided for @swapEarlier.
  ///
  /// In en, this message translates to:
  /// **'Earlier requests'**
  String get swapEarlier;

  /// No description provided for @swapFirst.
  ///
  /// In en, this message translates to:
  /// **'You have the first turn.'**
  String get swapFirst;

  /// No description provided for @swapNoGroupState.
  ///
  /// In en, this message translates to:
  /// **'Turns can be traded only before or while the Ekub runs.'**
  String get swapNoGroupState;

  /// No description provided for @swapNoTurnYet.
  ///
  /// In en, this message translates to:
  /// **'Both of you need a turn first.'**
  String get swapNoTurnYet;

  /// No description provided for @swapOnlyEarlier.
  ///
  /// In en, this message translates to:
  /// **'You can only ask for a turn earlier than yours.'**
  String get swapOnlyEarlier;

  /// No description provided for @swapTurnsChanged.
  ///
  /// In en, this message translates to:
  /// **'The turns changed since this was asked. Ask again.'**
  String get swapTurnsChanged;

  /// No description provided for @swapPayoutStarted.
  ///
  /// In en, this message translates to:
  /// **'One of these pots is already being paid out.'**
  String get swapPayoutStarted;

  /// No description provided for @swapSameMember.
  ///
  /// In en, this message translates to:
  /// **'Choose another member.'**
  String get swapSameMember;

  /// No description provided for @transferSendExactly.
  ///
  /// In en, this message translates to:
  /// **'Send exactly {amount} to one of these accounts:'**
  String transferSendExactly(String amount);

  /// No description provided for @transferWhen.
  ///
  /// In en, this message translates to:
  /// **'When you sent it'**
  String get transferWhen;

  /// No description provided for @transferReference.
  ///
  /// In en, this message translates to:
  /// **'Transaction ID'**
  String get transferReference;

  /// No description provided for @transferReferenceHint.
  ///
  /// In en, this message translates to:
  /// **'From the SMS or the receipt'**
  String get transferReferenceHint;

  /// No description provided for @transferScreenshot.
  ///
  /// In en, this message translates to:
  /// **'Or add a screenshot of the transfer'**
  String get transferScreenshot;

  /// No description provided for @transferScreenshotAdded.
  ///
  /// In en, this message translates to:
  /// **'Screenshot added'**
  String get transferScreenshotAdded;

  /// No description provided for @transferOneIsEnough.
  ///
  /// In en, this message translates to:
  /// **'The transaction ID or a screenshot: one of the two is enough.'**
  String get transferOneIsEnough;

  /// No description provided for @transferSentIt.
  ///
  /// In en, this message translates to:
  /// **'I sent it'**
  String get transferSentIt;

  /// No description provided for @transferThanks.
  ///
  /// In en, this message translates to:
  /// **'Thank you. We check transfers against our statement, usually within one working day, and send you a message when it is confirmed.'**
  String get transferThanks;

  /// No description provided for @transferNotOpen.
  ///
  /// In en, this message translates to:
  /// **'Paying by transfer is not open yet. Try again later.'**
  String get transferNotOpen;

  /// No description provided for @transferTitle.
  ///
  /// In en, this message translates to:
  /// **'Pay by bank transfer'**
  String get transferTitle;

  /// No description provided for @transferInstead.
  ///
  /// In en, this message translates to:
  /// **'Pay by bank transfer instead'**
  String get transferInstead;

  /// No description provided for @transferPaidBy.
  ///
  /// In en, this message translates to:
  /// **'I paid by transfer'**
  String get transferPaidBy;

  /// No description provided for @transferMine.
  ///
  /// In en, this message translates to:
  /// **'Your transfers'**
  String get transferMine;

  /// No description provided for @transferChecking.
  ///
  /// In en, this message translates to:
  /// **'Being checked'**
  String get transferChecking;

  /// No description provided for @transferReceived.
  ///
  /// In en, this message translates to:
  /// **'Received'**
  String get transferReceived;

  /// No description provided for @transferNotAccepted.
  ///
  /// In en, this message translates to:
  /// **'Not accepted'**
  String get transferNotAccepted;

  /// No description provided for @transferSentOn.
  ///
  /// In en, this message translates to:
  /// **'Sent {date}'**
  String transferSentOn(String date);

  /// No description provided for @transferForPlan.
  ///
  /// In en, this message translates to:
  /// **'Plan'**
  String get transferForPlan;

  /// No description provided for @transferForFeatured.
  ///
  /// In en, this message translates to:
  /// **'Featured listing'**
  String get transferForFeatured;

  /// No description provided for @transferProofRequired.
  ///
  /// In en, this message translates to:
  /// **'Add the transaction ID from the SMS or receipt, or a screenshot of the transfer.'**
  String get transferProofRequired;

  /// No description provided for @transferAmountMismatch.
  ///
  /// In en, this message translates to:
  /// **'The amount must be exactly what is due.'**
  String get transferAmountMismatch;

  /// No description provided for @transferIdUsed.
  ///
  /// In en, this message translates to:
  /// **'This transaction ID was already used for another payment.'**
  String get transferIdUsed;

  /// No description provided for @transferShotUsed.
  ///
  /// In en, this message translates to:
  /// **'This screenshot was already used for another payment.'**
  String get transferShotUsed;

  /// No description provided for @transferAlreadyChecking.
  ///
  /// In en, this message translates to:
  /// **'We are already checking a transfer for this. Wait for our answer.'**
  String get transferAlreadyChecking;

  /// No description provided for @transferChooseAccount.
  ///
  /// In en, this message translates to:
  /// **'Which account you sent it to'**
  String get transferChooseAccount;

  /// No description provided for @featuredTitle.
  ///
  /// In en, this message translates to:
  /// **'Show it first in Find an Ekub'**
  String get featuredTitle;

  /// No description provided for @featuredIntro.
  ///
  /// In en, this message translates to:
  /// **'More people see it first. {perDay} a day, paid by bank or wallet transfer.'**
  String featuredIntro(String perDay);

  /// No description provided for @featuredDays.
  ///
  /// In en, this message translates to:
  /// **'For how many days'**
  String get featuredDays;

  /// No description provided for @featuredTotal.
  ///
  /// In en, this message translates to:
  /// **'Total: {amount}'**
  String featuredTotal(String amount);

  /// No description provided for @featuredContinue.
  ///
  /// In en, this message translates to:
  /// **'Continue to payment'**
  String get featuredContinue;

  /// No description provided for @featuredActive.
  ///
  /// In en, this message translates to:
  /// **'Shown first in Find an Ekub until {date}.'**
  String featuredActive(String date);

  /// No description provided for @featuredWaiting.
  ///
  /// In en, this message translates to:
  /// **'{days} days for {amount}, waiting for your transfer.'**
  String featuredWaiting(String days, String amount);

  /// No description provided for @featuredChecking.
  ///
  /// In en, this message translates to:
  /// **'We are checking your transfer of {amount} for {days} days. It starts once it is confirmed.'**
  String featuredChecking(String days, String amount);

  /// No description provided for @featuredRefused.
  ///
  /// In en, this message translates to:
  /// **'Your last transfer was not accepted: {reason}'**
  String featuredRefused(String reason);

  /// No description provided for @featuredMenu.
  ///
  /// In en, this message translates to:
  /// **'Show it first'**
  String get featuredMenu;

  /// No description provided for @orderDraw.
  ///
  /// In en, this message translates to:
  /// **'Drawn at random, in the open'**
  String get orderDraw;

  /// No description provided for @collectCompany.
  ///
  /// In en, this message translates to:
  /// **'Run by Digital Ekub: members pay Digital Ekub, which pays out each round'**
  String get collectCompany;

  /// No description provided for @feesTitle.
  ///
  /// In en, this message translates to:
  /// **'What Digital Ekub charges'**
  String get feesTitle;

  /// No description provided for @feeService.
  ///
  /// In en, this message translates to:
  /// **'Service fee, from each payout'**
  String get feeService;

  /// No description provided for @feeGuarantee.
  ///
  /// In en, this message translates to:
  /// **'Guarantee fund, covers members who stop paying'**
  String get feeGuarantee;

  /// No description provided for @feeLateShare.
  ///
  /// In en, this message translates to:
  /// **'Share of late fees'**
  String get feeLateShare;

  /// No description provided for @feeOnRound.
  ///
  /// In en, this message translates to:
  /// **'{amount} on one full round'**
  String feeOnRound(String amount);

  /// No description provided for @feeExample.
  ///
  /// In en, this message translates to:
  /// **'One full round: a pot of {pot}; the member whose turn it is receives {receive}.'**
  String feeExample(String pot, String receive);

  /// No description provided for @orderDrawBody.
  ///
  /// In en, this message translates to:
  /// **'An open draw once everyone has confirmed. Anyone can check it.'**
  String get orderDrawBody;

  /// No description provided for @permAskTitle.
  ///
  /// In en, this message translates to:
  /// **'Set up your phone'**
  String get permAskTitle;

  /// No description provided for @permAskBody.
  ///
  /// In en, this message translates to:
  /// **'Digital Ekub works best with these. You can change any of them later in Profile, This phone.'**
  String get permAskBody;

  /// No description provided for @permNotifications.
  ///
  /// In en, this message translates to:
  /// **'Notifications'**
  String get permNotifications;

  /// No description provided for @permNotificationsWhy.
  ///
  /// In en, this message translates to:
  /// **'Reminders before each payment day, on the day, and when an Ekub is about to end.'**
  String get permNotificationsWhy;

  /// No description provided for @permCamera.
  ///
  /// In en, this message translates to:
  /// **'Camera'**
  String get permCamera;

  /// No description provided for @permCameraWhy.
  ///
  /// In en, this message translates to:
  /// **'To photograph your ID card and your face for the ID check.'**
  String get permCameraWhy;

  /// No description provided for @permPhotos.
  ///
  /// In en, this message translates to:
  /// **'Photos and files'**
  String get permPhotos;

  /// No description provided for @permPhotosWhy.
  ///
  /// In en, this message translates to:
  /// **'To choose a photo of your ID or a payment receipt from your phone.'**
  String get permPhotosWhy;

  /// No description provided for @permAllow.
  ///
  /// In en, this message translates to:
  /// **'Allow'**
  String get permAllow;

  /// No description provided for @permLater.
  ///
  /// In en, this message translates to:
  /// **'Not now'**
  String get permLater;

  /// No description provided for @permPanelTitle.
  ///
  /// In en, this message translates to:
  /// **'This phone'**
  String get permPanelTitle;

  /// No description provided for @permOn.
  ///
  /// In en, this message translates to:
  /// **'On'**
  String get permOn;

  /// No description provided for @permOff.
  ///
  /// In en, this message translates to:
  /// **'Off'**
  String get permOff;

  /// No description provided for @permTurnOn.
  ///
  /// In en, this message translates to:
  /// **'Turn on'**
  String get permTurnOn;

  /// No description provided for @permBlockedTitle.
  ///
  /// In en, this message translates to:
  /// **'{what} is off for Digital Ekub'**
  String permBlockedTitle(String what);

  /// No description provided for @permBlockedBody.
  ///
  /// In en, this message translates to:
  /// **'Turn it on in your phone\'s settings, then come back. Everything else in the app still works.'**
  String get permBlockedBody;

  /// No description provided for @permOpenSettings.
  ///
  /// In en, this message translates to:
  /// **'Open settings'**
  String get permOpenSettings;

  /// No description provided for @onboardCircleTag.
  ///
  /// In en, this message translates to:
  /// **'The circle'**
  String get onboardCircleTag;

  /// No description provided for @onboardRecordTag.
  ///
  /// In en, this message translates to:
  /// **'The record'**
  String get onboardRecordTag;

  /// No description provided for @onboardPotTag.
  ///
  /// In en, this message translates to:
  /// **'The pot'**
  String get onboardPotTag;

  /// No description provided for @splashTagline.
  ///
  /// In en, this message translates to:
  /// **'Save together. Receive in turn.'**
  String get splashTagline;

  /// No description provided for @homeEachRound.
  ///
  /// In en, this message translates to:
  /// **'Each round'**
  String get homeEachRound;

  /// No description provided for @homeDueToday.
  ///
  /// In en, this message translates to:
  /// **'Due today'**
  String get homeDueToday;

  /// No description provided for @homeDueTomorrow.
  ///
  /// In en, this message translates to:
  /// **'Due tomorrow'**
  String get homeDueTomorrow;

  /// No description provided for @homeDueInDays.
  ///
  /// In en, this message translates to:
  /// **'Due in {days} days'**
  String homeDueInDays(String days);

  /// No description provided for @homeMembersOf.
  ///
  /// In en, this message translates to:
  /// **'{count} of {max} members'**
  String homeMembersOf(String count, String max);

  /// No description provided for @homeAllClear.
  ///
  /// In en, this message translates to:
  /// **'All paid up'**
  String get homeAllClear;

  /// No description provided for @photoCheckingSharp.
  ///
  /// In en, this message translates to:
  /// **'Checking the photo is clear…'**
  String get photoCheckingSharp;

  /// No description provided for @photoBlurry.
  ///
  /// In en, this message translates to:
  /// **'This photo is blurry. Hold the phone still, in good light, and take it again.'**
  String get photoBlurry;

  /// No description provided for @photoBlurryAccepted.
  ///
  /// In en, this message translates to:
  /// **'Still a little blurry, but we will use this one. Our team will look at it.'**
  String get photoBlurryAccepted;

  /// No description provided for @kycLiveTitle.
  ///
  /// In en, this message translates to:
  /// **'Live face check'**
  String get kycLiveTitle;

  /// No description provided for @kycLiveBody.
  ///
  /// In en, this message translates to:
  /// **'Your camera follows your face while you do a few simple moves. It shows us it is really you, not a photo or a video.'**
  String get kycLiveBody;

  /// No description provided for @kycLiveStart.
  ///
  /// In en, this message translates to:
  /// **'Start the face check'**
  String get kycLiveStart;

  /// No description provided for @kycLiveDone.
  ///
  /// In en, this message translates to:
  /// **'Face check done'**
  String get kycLiveDone;

  /// No description provided for @kycLiveAgain.
  ///
  /// In en, this message translates to:
  /// **'Do it again'**
  String get kycLiveAgain;

  /// No description provided for @kycLiveExpired.
  ///
  /// In en, this message translates to:
  /// **'The face check is too old now. Please do it again.'**
  String get kycLiveExpired;

  /// No description provided for @liveTitle.
  ///
  /// In en, this message translates to:
  /// **'Live face check'**
  String get liveTitle;

  /// No description provided for @liveStep.
  ///
  /// In en, this message translates to:
  /// **'{step} of {total}'**
  String liveStep(String step, String total);

  /// No description provided for @liveStarting.
  ///
  /// In en, this message translates to:
  /// **'Starting the camera…'**
  String get liveStarting;

  /// No description provided for @liveSending.
  ///
  /// In en, this message translates to:
  /// **'Sending your face check securely…'**
  String get liveSending;

  /// No description provided for @liveStartFailed.
  ///
  /// In en, this message translates to:
  /// **'The face check could not start. Check your internet and try again.'**
  String get liveStartFailed;

  /// No description provided for @liveCameraFailed.
  ///
  /// In en, this message translates to:
  /// **'The camera could not start. Close other apps that use it and try again.'**
  String get liveCameraFailed;

  /// No description provided for @liveSendFailed.
  ///
  /// In en, this message translates to:
  /// **'Your face check could not be sent. Try again.'**
  String get liveSendFailed;

  /// No description provided for @livePrivate.
  ///
  /// In en, this message translates to:
  /// **'Only you see the camera here. The photos go encrypted to our ID team.'**
  String get livePrivate;

  /// No description provided for @liveStraight.
  ///
  /// In en, this message translates to:
  /// **'Look straight at the camera'**
  String get liveStraight;

  /// No description provided for @liveTurnLeft.
  ///
  /// In en, this message translates to:
  /// **'Turn your head to the left'**
  String get liveTurnLeft;

  /// No description provided for @liveTurnRight.
  ///
  /// In en, this message translates to:
  /// **'Turn your head to the right'**
  String get liveTurnRight;

  /// No description provided for @liveLookUp.
  ///
  /// In en, this message translates to:
  /// **'Look up'**
  String get liveLookUp;

  /// No description provided for @liveLookDown.
  ///
  /// In en, this message translates to:
  /// **'Look down'**
  String get liveLookDown;

  /// No description provided for @liveOpenMouth.
  ///
  /// In en, this message translates to:
  /// **'Open your mouth'**
  String get liveOpenMouth;

  /// No description provided for @liveBlink.
  ///
  /// In en, this message translates to:
  /// **'Blink your eyes'**
  String get liveBlink;

  /// No description provided for @liveSmile.
  ///
  /// In en, this message translates to:
  /// **'Smile'**
  String get liveSmile;

  /// No description provided for @liveHintFindFace.
  ///
  /// In en, this message translates to:
  /// **'Put your face inside the oval'**
  String get liveHintFindFace;

  /// No description provided for @liveHintOneFace.
  ///
  /// In en, this message translates to:
  /// **'Only your face, please'**
  String get liveHintOneFace;

  /// No description provided for @liveHintCloser.
  ///
  /// In en, this message translates to:
  /// **'Come a little closer'**
  String get liveHintCloser;

  /// No description provided for @liveHintCenter.
  ///
  /// In en, this message translates to:
  /// **'Move your face to the middle'**
  String get liveHintCenter;

  /// No description provided for @liveHintHoldStill.
  ///
  /// In en, this message translates to:
  /// **'Hold still for a moment'**
  String get liveHintHoldStill;

  /// No description provided for @liveHintStraightFirst.
  ///
  /// In en, this message translates to:
  /// **'Face the camera first'**
  String get liveHintStraightFirst;

  /// No description provided for @liveHintHold.
  ///
  /// In en, this message translates to:
  /// **'Good, hold it…'**
  String get liveHintHold;

  /// No description provided for @liveStruggle.
  ///
  /// In en, this message translates to:
  /// **'Take your time. Good light on your face helps.'**
  String get liveStruggle;

  /// No description provided for @today.
  ///
  /// In en, this message translates to:
  /// **'Today'**
  String get today;

  /// No description provided for @yesterday.
  ///
  /// In en, this message translates to:
  /// **'Yesterday'**
  String get yesterday;

  /// No description provided for @starsOf.
  ///
  /// In en, this message translates to:
  /// **'{stars} out of 5 stars'**
  String starsOf(String stars);

  /// No description provided for @organizerRecord.
  ///
  /// In en, this message translates to:
  /// **'Organizer\'s payment record'**
  String get organizerRecord;

  /// No description provided for @goalReachedLine.
  ///
  /// In en, this message translates to:
  /// **'Goal reached. Well done!'**
  String get goalReachedLine;

  /// No description provided for @goalLeftLine.
  ///
  /// In en, this message translates to:
  /// **'{amount} left to go'**
  String goalLeftLine(String amount);

  /// No description provided for @chatTitle.
  ///
  /// In en, this message translates to:
  /// **'Group chat'**
  String get chatTitle;

  /// No description provided for @chatMembers.
  ///
  /// In en, this message translates to:
  /// **'{count} members'**
  String chatMembers(String count);

  /// No description provided for @chatWrite.
  ///
  /// In en, this message translates to:
  /// **'Write a message'**
  String get chatWrite;

  /// No description provided for @chatSafety.
  ///
  /// In en, this message translates to:
  /// **'Pay only to the account shown in the app. Nobody from Digital Ekub will ask for your PIN or a code here.'**
  String get chatSafety;

  /// No description provided for @chatReadOnly.
  ///
  /// In en, this message translates to:
  /// **'This chat is read-only now.'**
  String get chatReadOnly;

  /// No description provided for @chatNotSent.
  ///
  /// In en, this message translates to:
  /// **'Not sent. Tap to try again.'**
  String get chatNotSent;

  /// No description provided for @chatRemoved.
  ///
  /// In en, this message translates to:
  /// **'Message removed'**
  String get chatRemoved;

  /// No description provided for @chatRemove.
  ///
  /// In en, this message translates to:
  /// **'Remove message'**
  String get chatRemove;

  /// No description provided for @chatRemoveConfirm.
  ///
  /// In en, this message translates to:
  /// **'Remove this message for everyone in the group?'**
  String get chatRemoveConfirm;

  /// No description provided for @chatOrganizer.
  ///
  /// In en, this message translates to:
  /// **'Organizer'**
  String get chatOrganizer;

  /// No description provided for @chatPaid.
  ///
  /// In en, this message translates to:
  /// **'{name} paid for round {round}'**
  String chatPaid(String name, String round);

  /// No description provided for @chatPaidLate.
  ///
  /// In en, this message translates to:
  /// **'{name} paid for round {round} (late)'**
  String chatPaidLate(String name, String round);

  /// No description provided for @chatJoined.
  ///
  /// In en, this message translates to:
  /// **'{name} joined the Ekub'**
  String chatJoined(String name);

  /// No description provided for @chatRoundOpened.
  ///
  /// In en, this message translates to:
  /// **'Round {round} is open'**
  String chatRoundOpened(String round);

  /// No description provided for @chatDueBy.
  ///
  /// In en, this message translates to:
  /// **'Pay by {time}'**
  String chatDueBy(String time);

  /// No description provided for @chatRoundDone.
  ///
  /// In en, this message translates to:
  /// **'Round {round} is complete'**
  String chatRoundDone(String round);

  /// No description provided for @chatPotTo.
  ///
  /// In en, this message translates to:
  /// **'{name} receives the pot of round {round}'**
  String chatPotTo(String name, String round);

  /// No description provided for @chatEkubDone.
  ///
  /// In en, this message translates to:
  /// **'The Ekub is complete. Thank you, everyone!'**
  String get chatEkubDone;

  /// No description provided for @chatAnnouncement.
  ///
  /// In en, this message translates to:
  /// **'Announcement from the organizer'**
  String get chatAnnouncement;

  /// No description provided for @chatDrawn.
  ///
  /// In en, this message translates to:
  /// **'The turn order was drawn'**
  String get chatDrawn;

  /// No description provided for @liveDrawTitle.
  ///
  /// In en, this message translates to:
  /// **'Live draw'**
  String get liveDrawTitle;

  /// No description provided for @liveDrawNone.
  ///
  /// In en, this message translates to:
  /// **'No live draw is planned.'**
  String get liveDrawNone;

  /// No description provided for @liveDrawCancel.
  ///
  /// In en, this message translates to:
  /// **'Cancel the live draw'**
  String get liveDrawCancel;

  /// No description provided for @liveDrawCancelConfirm.
  ///
  /// In en, this message translates to:
  /// **'Members are told it was cancelled. You can plan a new one after.'**
  String get liveDrawCancelConfirm;

  /// No description provided for @liveDrawCancelled.
  ///
  /// In en, this message translates to:
  /// **'The live draw was cancelled'**
  String get liveDrawCancelled;

  /// No description provided for @liveDrawFailed.
  ///
  /// In en, this message translates to:
  /// **'The draw could not be held: {reason}'**
  String liveDrawFailed(String reason);

  /// No description provided for @liveDrawFailedShort.
  ///
  /// In en, this message translates to:
  /// **'The live draw could not be held'**
  String get liveDrawFailedShort;

  /// No description provided for @liveDrawWhyNotFull.
  ///
  /// In en, this message translates to:
  /// **'not every place was taken'**
  String get liveDrawWhyNotFull;

  /// No description provided for @liveDrawWhyNotConfirmed.
  ///
  /// In en, this message translates to:
  /// **'not every member had confirmed'**
  String get liveDrawWhyNotConfirmed;

  /// No description provided for @liveDrawWhyMembersChanged.
  ///
  /// In en, this message translates to:
  /// **'the members changed after it was announced'**
  String get liveDrawWhyMembersChanged;

  /// No description provided for @liveDrawWhyAlreadyDrawn.
  ///
  /// In en, this message translates to:
  /// **'the order was already drawn'**
  String get liveDrawWhyAlreadyDrawn;

  /// No description provided for @liveDrawWhyOther.
  ///
  /// In en, this message translates to:
  /// **'something went wrong'**
  String get liveDrawWhyOther;

  /// No description provided for @liveDrawStarting.
  ///
  /// In en, this message translates to:
  /// **'Starting…'**
  String get liveDrawStarting;

  /// No description provided for @liveDrawAt.
  ///
  /// In en, this message translates to:
  /// **'Live draw at {time}'**
  String liveDrawAt(String time);

  /// No description provided for @liveDrawTogether.
  ///
  /// In en, this message translates to:
  /// **'Everyone watches the order appear at the same moment.'**
  String get liveDrawTogether;

  /// No description provided for @liveDrawInIt.
  ///
  /// In en, this message translates to:
  /// **'{count} members in the draw'**
  String liveDrawInIt(String count);

  /// No description provided for @liveDrawFingerprint.
  ///
  /// In en, this message translates to:
  /// **'Sealed fingerprint'**
  String get liveDrawFingerprint;

  /// No description provided for @liveDrawFingerprintWhy.
  ///
  /// In en, this message translates to:
  /// **'Published {time}, before anyone could know the order. After the draw, your phone checks that the seed matches it.'**
  String liveDrawFingerprintWhy(String time);

  /// No description provided for @liveDrawTurn.
  ///
  /// In en, this message translates to:
  /// **'Turn {n}'**
  String liveDrawTurn(String n);

  /// No description provided for @liveDrawAllDrawn.
  ///
  /// In en, this message translates to:
  /// **'Every turn is drawn'**
  String get liveDrawAllDrawn;

  /// No description provided for @liveDrawChecked.
  ///
  /// In en, this message translates to:
  /// **'Checked on this phone'**
  String get liveDrawChecked;

  /// No description provided for @liveDrawSeedMatches.
  ///
  /// In en, this message translates to:
  /// **'The seed matches the sealed fingerprint'**
  String get liveDrawSeedMatches;

  /// No description provided for @liveDrawOrderMatches.
  ///
  /// In en, this message translates to:
  /// **'The order follows from the seed'**
  String get liveDrawOrderMatches;

  /// No description provided for @liveDrawReplay.
  ///
  /// In en, this message translates to:
  /// **'Watch again'**
  String get liveDrawReplay;

  /// No description provided for @liveDrawYou.
  ///
  /// In en, this message translates to:
  /// **'{name} (you)'**
  String liveDrawYou(String name);

  /// No description provided for @liveDrawYourTurn.
  ///
  /// In en, this message translates to:
  /// **'Your turn'**
  String get liveDrawYourTurn;

  /// No description provided for @liveDrawWatch.
  ///
  /// In en, this message translates to:
  /// **'Watch live'**
  String get liveDrawWatch;

  /// No description provided for @liveDrawHold.
  ///
  /// In en, this message translates to:
  /// **'Hold a live draw'**
  String get liveDrawHold;

  /// No description provided for @liveDrawHoldHint.
  ///
  /// In en, this message translates to:
  /// **'Pick a time: every member gets a notice and watches the order appear together.'**
  String get liveDrawHoldHint;

  /// No description provided for @liveDrawWhen.
  ///
  /// In en, this message translates to:
  /// **'When should the draw start?'**
  String get liveDrawWhen;

  /// No description provided for @liveDrawWhenHint.
  ///
  /// In en, this message translates to:
  /// **'Give members time to open the app.'**
  String get liveDrawWhenHint;

  /// No description provided for @liveDrawIn5.
  ///
  /// In en, this message translates to:
  /// **'In 5 minutes'**
  String get liveDrawIn5;

  /// No description provided for @liveDrawIn15.
  ///
  /// In en, this message translates to:
  /// **'In 15 minutes'**
  String get liveDrawIn15;

  /// No description provided for @liveDrawIn60.
  ///
  /// In en, this message translates to:
  /// **'In 1 hour'**
  String get liveDrawIn60;

  /// No description provided for @liveDrawPick.
  ///
  /// In en, this message translates to:
  /// **'Pick a date and time'**
  String get liveDrawPick;

  /// No description provided for @myGoalsTitle.
  ///
  /// In en, this message translates to:
  /// **'My goals'**
  String get myGoalsTitle;

  /// No description provided for @myGoalsIntro.
  ///
  /// In en, this message translates to:
  /// **'Set a goal in any of your Ekubs, such as a car or school fees, and watch how much is left.'**
  String get myGoalsIntro;

  /// No description provided for @myGoalsNoEkubs.
  ///
  /// In en, this message translates to:
  /// **'No Ekubs yet'**
  String get myGoalsNoEkubs;

  /// No description provided for @myGoalsNoEkubsHint.
  ///
  /// In en, this message translates to:
  /// **'Join or start an Ekub, then set what you are saving for.'**
  String get myGoalsNoEkubsHint;

  /// No description provided for @myGoalsSummary.
  ///
  /// In en, this message translates to:
  /// **'{goals} goals · {reached} reached'**
  String myGoalsSummary(String goals, String reached);

  /// No description provided for @myGoalsOf.
  ///
  /// In en, this message translates to:
  /// **'saved of {target}'**
  String myGoalsOf(String target);

  /// No description provided for @myGoalsSavedOf.
  ///
  /// In en, this message translates to:
  /// **'{saved} of {target}'**
  String myGoalsSavedOf(String saved, String target);

  /// No description provided for @myGoalsOnTrack.
  ///
  /// In en, this message translates to:
  /// **'On track: {count} more payments in this Ekub'**
  String myGoalsOnTrack(String count);

  /// No description provided for @myGoalsBeyond.
  ///
  /// In en, this message translates to:
  /// **'Needs {count} payments; this Ekub has {left} left'**
  String myGoalsBeyond(String count, String left);

  /// No description provided for @myGoalsAddTitle.
  ///
  /// In en, this message translates to:
  /// **'Add a goal'**
  String get myGoalsAddTitle;

  /// No description provided for @myGoalsAddHint.
  ///
  /// In en, this message translates to:
  /// **'What are you saving for here?'**
  String get myGoalsAddHint;

  /// No description provided for @myGoalsNoAutoPay.
  ///
  /// In en, this message translates to:
  /// **'You pay each contribution yourself, as usual. Goals only show your progress.'**
  String get myGoalsNoAutoPay;

  /// No description provided for @tgTitle.
  ///
  /// In en, this message translates to:
  /// **'Telegram bot'**
  String get tgTitle;

  /// No description provided for @tgIntro.
  ///
  /// In en, this message translates to:
  /// **'Reminders and draw results in Telegram'**
  String get tgIntro;

  /// No description provided for @tgLinked.
  ///
  /// In en, this message translates to:
  /// **'Telegram is linked'**
  String get tgLinked;

  /// No description provided for @tgNotLinked.
  ///
  /// In en, this message translates to:
  /// **'Telegram is not linked'**
  String get tgNotLinked;

  /// No description provided for @tgDoesRemind.
  ///
  /// In en, this message translates to:
  /// **'Payment reminders the day before and on the due day'**
  String get tgDoesRemind;

  /// No description provided for @tgDoesDraw.
  ///
  /// In en, this message translates to:
  /// **'Draw results and live draw notices'**
  String get tgDoesDraw;

  /// No description provided for @tgDoesProof.
  ///
  /// In en, this message translates to:
  /// **'Send your payment screenshot in the chat; it goes to the same review as an upload in the app'**
  String get tgDoesProof;

  /// No description provided for @tgConnect.
  ///
  /// In en, this message translates to:
  /// **'Connect Telegram'**
  String get tgConnect;

  /// No description provided for @tgOpenAgain.
  ///
  /// In en, this message translates to:
  /// **'Open Telegram again'**
  String get tgOpenAgain;

  /// No description provided for @tgPending.
  ///
  /// In en, this message translates to:
  /// **'In Telegram, tap Start. The link works once, until {time}.'**
  String tgPending(String time);

  /// No description provided for @tgCheck.
  ///
  /// In en, this message translates to:
  /// **'I tapped Start: check'**
  String get tgCheck;

  /// No description provided for @tgSafe.
  ///
  /// In en, this message translates to:
  /// **'The link carries a one-time code made for your account only. Don\'t forward it to anyone.'**
  String get tgSafe;

  /// No description provided for @tgNotAvailable.
  ///
  /// In en, this message translates to:
  /// **'The Telegram bot is not switched on yet. Check back soon.'**
  String get tgNotAvailable;

  /// No description provided for @tgLinkedSince.
  ///
  /// In en, this message translates to:
  /// **'Linked since {date}'**
  String tgLinkedSince(String date);

  /// No description provided for @tgUnlink.
  ///
  /// In en, this message translates to:
  /// **'Unlink Telegram'**
  String get tgUnlink;

  /// No description provided for @tgUnlinkConfirm.
  ///
  /// In en, this message translates to:
  /// **'The bot stops sending you messages. You can link it again any time.'**
  String get tgUnlinkConfirm;

  /// No description provided for @tgUnlinked.
  ///
  /// In en, this message translates to:
  /// **'Telegram unlinked'**
  String get tgUnlinked;

  /// No description provided for @appearance.
  ///
  /// In en, this message translates to:
  /// **'Appearance'**
  String get appearance;

  /// No description provided for @themeLight.
  ///
  /// In en, this message translates to:
  /// **'Light'**
  String get themeLight;

  /// No description provided for @themeDark.
  ///
  /// In en, this message translates to:
  /// **'Dark'**
  String get themeDark;

  /// No description provided for @howToVideos.
  ///
  /// In en, this message translates to:
  /// **'How-to videos'**
  String get howToVideos;

  /// No description provided for @howToSeeAll.
  ///
  /// In en, this message translates to:
  /// **'See all'**
  String get howToSeeAll;

  /// No description provided for @howToIntro.
  ///
  /// In en, this message translates to:
  /// **'Short videos that show each step on a phone. Stuck somewhere? Watch the one for it.'**
  String get howToIntro;

  /// No description provided for @howToPlayFailed.
  ///
  /// In en, this message translates to:
  /// **'The video could not load. Check your internet and try again.'**
  String get howToPlayFailed;

  /// No description provided for @videoCreateAccount.
  ///
  /// In en, this message translates to:
  /// **'Create an account'**
  String get videoCreateAccount;

  /// No description provided for @videoCompleteProfile.
  ///
  /// In en, this message translates to:
  /// **'Complete your profile'**
  String get videoCompleteProfile;

  /// No description provided for @videoPassKyc.
  ///
  /// In en, this message translates to:
  /// **'Pass the ID check'**
  String get videoPassKyc;

  /// No description provided for @videoFillForm.
  ///
  /// In en, this message translates to:
  /// **'Fill in the join form'**
  String get videoFillForm;

  /// No description provided for @videoCreateEkub.
  ///
  /// In en, this message translates to:
  /// **'Create an Ekub'**
  String get videoCreateEkub;

  /// No description provided for @videoJoinEkub.
  ///
  /// In en, this message translates to:
  /// **'Join someone else\'s Ekub'**
  String get videoJoinEkub;

  /// No description provided for @videoMakePayment.
  ///
  /// In en, this message translates to:
  /// **'Make a payment'**
  String get videoMakePayment;

  /// No description provided for @videoLiveDraw.
  ///
  /// In en, this message translates to:
  /// **'How the live draw works'**
  String get videoLiveDraw;

  /// No description provided for @videoWithdraw.
  ///
  /// In en, this message translates to:
  /// **'Withdraw your pot'**
  String get videoWithdraw;

  /// No description provided for @videoConnectTelegram.
  ///
  /// In en, this message translates to:
  /// **'Connect Telegram'**
  String get videoConnectTelegram;

  /// No description provided for @videoPromo.
  ///
  /// In en, this message translates to:
  /// **'What is Digital Ekub?'**
  String get videoPromo;

  /// No description provided for @videoHussV2.
  ///
  /// In en, this message translates to:
  /// **'Before and after Digital Ekub'**
  String get videoHussV2;

  /// No description provided for @videoHuss.
  ///
  /// In en, this message translates to:
  /// **'Abebe\'s savings story'**
  String get videoHuss;

  /// No description provided for @videoStep.
  ///
  /// In en, this message translates to:
  /// **'Step {n}'**
  String videoStep(String n);

  /// No description provided for @collectCompanyShort.
  ///
  /// In en, this message translates to:
  /// **'Digital Ekub’s account'**
  String get collectCompanyShort;

  /// No description provided for @collectCompanyNoPlan.
  ///
  /// In en, this message translates to:
  /// **'Members pay Digital Ekub, which pays each pot. No subscription needed.'**
  String get collectCompanyNoPlan;

  /// No description provided for @needsPlanTitle.
  ///
  /// In en, this message translates to:
  /// **'This needs a subscription'**
  String get needsPlanTitle;

  /// No description provided for @needsPlanBody.
  ///
  /// In en, this message translates to:
  /// **'When members pay you or each winner directly, you need a paid plan.'**
  String get needsPlanBody;

  /// No description provided for @needsPlanOrCompany.
  ///
  /// In en, this message translates to:
  /// **'Or choose Digital Ekub’s account: no plan needed.'**
  String get needsPlanOrCompany;

  /// No description provided for @seePlans.
  ///
  /// In en, this message translates to:
  /// **'See plans'**
  String get seePlans;

  /// No description provided for @errTermsFirst.
  ///
  /// In en, this message translates to:
  /// **'Read and accept the terms for Digital Ekub’s account first.'**
  String get errTermsFirst;

  /// No description provided for @termsRate.
  ///
  /// In en, this message translates to:
  /// **'Digital Ekub keeps {rate} of each pot.'**
  String termsRate(String rate);

  /// No description provided for @termsNoRate.
  ///
  /// In en, this message translates to:
  /// **'Digital Ekub keeps no commission for now.'**
  String get termsNoRate;

  /// No description provided for @termsAcceptedOn.
  ///
  /// In en, this message translates to:
  /// **'You accepted these terms on {date}.'**
  String termsAcceptedOn(String date);

  /// No description provided for @termsChanged.
  ///
  /// In en, this message translates to:
  /// **'The terms changed since you last accepted them. Read them again.'**
  String get termsChanged;

  /// No description provided for @termsAccept.
  ///
  /// In en, this message translates to:
  /// **'I accept these terms'**
  String get termsAccept;

  /// No description provided for @errorSubscriptionRequired.
  ///
  /// In en, this message translates to:
  /// **'Members paying you or each winner needs a subscription. Choose a plan, or let members pay Digital Ekub’s account.'**
  String get errorSubscriptionRequired;

  /// No description provided for @errorTermsRequired.
  ///
  /// In en, this message translates to:
  /// **'Accept the terms for Digital Ekub’s account before running an Ekub through it.'**
  String get errorTermsRequired;

  /// No description provided for @errorTermsChanged.
  ///
  /// In en, this message translates to:
  /// **'The terms changed while you were reading. Read them again.'**
  String get errorTermsChanged;

  /// No description provided for @potOverTitle.
  ///
  /// In en, this message translates to:
  /// **'More money than your plan allows'**
  String get potOverTitle;

  /// No description provided for @potOverBody.
  ///
  /// In en, this message translates to:
  /// **'Each round’s pot would be {pot}. Your plan allows up to {max}.'**
  String potOverBody(String pot, String max);

  /// No description provided for @potOverFix.
  ///
  /// In en, this message translates to:
  /// **'Lower the amount or the number of members, or choose a bigger plan.'**
  String get potOverFix;

  /// No description provided for @seeBiggerPlans.
  ///
  /// In en, this message translates to:
  /// **'See bigger plans'**
  String get seeBiggerPlans;

  /// No description provided for @errPotOverPlan.
  ///
  /// In en, this message translates to:
  /// **'Each round’s pot is more than your plan allows.'**
  String get errPotOverPlan;

  /// No description provided for @planPotYours.
  ///
  /// In en, this message translates to:
  /// **'Each round’s pot can be up to {pot} when members pay you or each winner.'**
  String planPotYours(String pot);

  /// No description provided for @planUpgrade.
  ///
  /// In en, this message translates to:
  /// **'Upgrade to {name}'**
  String planUpgrade(String name);

  /// No description provided for @planUpgradeCredit.
  ///
  /// In en, this message translates to:
  /// **'The unused days of your plan come off the price.'**
  String get planUpgradeCredit;

  /// No description provided for @planLater.
  ///
  /// In en, this message translates to:
  /// **'You can move to this plan when yours ends.'**
  String get planLater;

  /// No description provided for @planCommissionYours.
  ///
  /// In en, this message translates to:
  /// **'Ekubs paid through Digital Ekub’s account: {rate} commission on each pot.'**
  String planCommissionYours(String rate);

  /// No description provided for @planWaitingChecking.
  ///
  /// In en, this message translates to:
  /// **'We are checking your transfer. {plan} starts when it is confirmed, and its time counts from that day.'**
  String planWaitingChecking(String plan);

  /// No description provided for @planWaitingPay.
  ///
  /// In en, this message translates to:
  /// **'{plan} starts when it is paid, and its time counts from that day.'**
  String planWaitingPay(String plan);

  /// No description provided for @planTagWaiting.
  ///
  /// In en, this message translates to:
  /// **'Waiting for payment'**
  String get planTagWaiting;

  /// No description provided for @planTagNext.
  ///
  /// In en, this message translates to:
  /// **'Next step up'**
  String get planTagNext;

  /// No description provided for @planRowPublic.
  ///
  /// In en, this message translates to:
  /// **'Public Ekubs on Discover'**
  String get planRowPublic;

  /// No description provided for @payFromWhich.
  ///
  /// In en, this message translates to:
  /// **'From which number'**
  String get payFromWhich;

  /// No description provided for @payAnotherNumber.
  ///
  /// In en, this message translates to:
  /// **'Another number'**
  String get payAnotherNumber;

  /// No description provided for @planGivesGroups.
  ///
  /// In en, this message translates to:
  /// **'{n} Ekubs at a time'**
  String planGivesGroups(String n);

  /// No description provided for @planGivesMembers.
  ///
  /// In en, this message translates to:
  /// **'Up to {n} members each'**
  String planGivesMembers(String n);

  /// No description provided for @planGivesCommission.
  ///
  /// In en, this message translates to:
  /// **'{rate} commission on Ekubs paid through Digital Ekub'**
  String planGivesCommission(String rate);

  /// No description provided for @planGivesReports.
  ///
  /// In en, this message translates to:
  /// **'Reports on your Ekubs'**
  String get planGivesReports;

  /// No description provided for @planPotUpTo.
  ///
  /// In en, this message translates to:
  /// **'Up to {pot}'**
  String planPotUpTo(String pot);

  /// No description provided for @planPotAny.
  ///
  /// In en, this message translates to:
  /// **'Any size'**
  String get planPotAny;

  /// No description provided for @planPotEachRound.
  ///
  /// In en, this message translates to:
  /// **'pot each round'**
  String get planPotEachRound;

  /// No description provided for @planNow.
  ///
  /// In en, this message translates to:
  /// **'This is the plan you have now.'**
  String get planNow;

  /// No description provided for @planStartsWhenPaid.
  ///
  /// In en, this message translates to:
  /// **'It starts when it is paid.'**
  String get planStartsWhenPaid;

  /// No description provided for @uploadUnreadable.
  ///
  /// In en, this message translates to:
  /// **'We could not read this picture. Take a new screenshot and send that.'**
  String get uploadUnreadable;

  /// No description provided for @uploadIncomplete.
  ///
  /// In en, this message translates to:
  /// **'The file did not arrive whole. Please try again.'**
  String get uploadIncomplete;

  /// No description provided for @uploadUnsafe.
  ///
  /// In en, this message translates to:
  /// **'This file looks unsafe, so it was deleted. Send a screenshot instead.'**
  String get uploadUnsafe;

  /// No description provided for @signedWithId.
  ///
  /// In en, this message translates to:
  /// **'ID: {id}'**
  String signedWithId(String id);

  /// No description provided for @roundStateSoon.
  ///
  /// In en, this message translates to:
  /// **'Coming up'**
  String get roundStateSoon;

  /// No description provided for @roundStateDue.
  ///
  /// In en, this message translates to:
  /// **'To pay'**
  String get roundStateDue;

  /// No description provided for @roundStateLate.
  ///
  /// In en, this message translates to:
  /// **'Late'**
  String get roundStateLate;

  /// No description provided for @roundStatePaying.
  ///
  /// In en, this message translates to:
  /// **'Paying'**
  String get roundStatePaying;

  /// No description provided for @roundStateChecking.
  ///
  /// In en, this message translates to:
  /// **'Being checked'**
  String get roundStateChecking;

  /// No description provided for @roundStateRefused.
  ///
  /// In en, this message translates to:
  /// **'Not accepted'**
  String get roundStateRefused;

  /// No description provided for @roundStatePaid.
  ///
  /// In en, this message translates to:
  /// **'Paid'**
  String get roundStatePaid;

  /// No description provided for @roundPayFrom.
  ///
  /// In en, this message translates to:
  /// **'You can pay from'**
  String get roundPayFrom;

  /// No description provided for @roundPayBy.
  ///
  /// In en, this message translates to:
  /// **'Pay by'**
  String get roundPayBy;

  /// No description provided for @roundWasDue.
  ///
  /// In en, this message translates to:
  /// **'Was due'**
  String get roundWasDue;

  /// No description provided for @roundLateAfter.
  ///
  /// In en, this message translates to:
  /// **'Late after'**
  String get roundLateAfter;

  /// No description provided for @roundLateFeeIncluded.
  ///
  /// In en, this message translates to:
  /// **'Late fee, included'**
  String get roundLateFeeIncluded;

  /// No description provided for @roundPaidOn.
  ///
  /// In en, this message translates to:
  /// **'Paid on'**
  String get roundPaidOn;

  /// No description provided for @roundOpensNote.
  ///
  /// In en, this message translates to:
  /// **'Paying opens when round {number} starts. We remind you before it is due.'**
  String roundOpensNote(String number);

  /// No description provided for @roundWaitingNote.
  ///
  /// In en, this message translates to:
  /// **'You said you sent it on {date}. {who} checks it, usually within a day, and we send you a message.'**
  String roundWaitingNote(String date, String who);

  /// No description provided for @roundPayingNote.
  ///
  /// In en, this message translates to:
  /// **'Your payment is on its way. This screen updates by itself.'**
  String get roundPayingNote;

  /// No description provided for @roundRefusedWhy.
  ///
  /// In en, this message translates to:
  /// **'Why it was not accepted:'**
  String get roundRefusedWhy;

  /// No description provided for @roundStepSend.
  ///
  /// In en, this message translates to:
  /// **'Send the money'**
  String get roundStepSend;

  /// No description provided for @roundStepTell.
  ///
  /// In en, this message translates to:
  /// **'Tell us you sent it'**
  String get roundStepTell;

  /// No description provided for @roundStepCheck.
  ///
  /// In en, this message translates to:
  /// **'{who} checks it'**
  String roundStepCheck(String who);

  /// No description provided for @checkerRecipient.
  ///
  /// In en, this message translates to:
  /// **'The member who receives this round'**
  String get checkerRecipient;

  /// No description provided for @checkerOrganizer.
  ///
  /// In en, this message translates to:
  /// **'The organizer'**
  String get checkerOrganizer;

  /// No description provided for @checkerCompany.
  ///
  /// In en, this message translates to:
  /// **'Digital Ekub staff'**
  String get checkerCompany;

  /// No description provided for @checkerPlatform.
  ///
  /// In en, this message translates to:
  /// **'Digital Ekub'**
  String get checkerPlatform;

  /// No description provided for @payToRecipient.
  ///
  /// In en, this message translates to:
  /// **'the member who receives this round'**
  String get payToRecipient;

  /// No description provided for @payToOrganizer.
  ///
  /// In en, this message translates to:
  /// **'the organizer'**
  String get payToOrganizer;

  /// No description provided for @roundSendTo.
  ///
  /// In en, this message translates to:
  /// **'Send it to'**
  String get roundSendTo;

  /// No description provided for @roundHowToPay.
  ///
  /// In en, this message translates to:
  /// **'How to pay'**
  String get roundHowToPay;

  /// No description provided for @roundSendExactly.
  ///
  /// In en, this message translates to:
  /// **'Send exactly {amount} to one of these accounts. Copy the number into your bank or wallet app.'**
  String roundSendExactly(String amount);

  /// No description provided for @roundGiveTo.
  ///
  /// In en, this message translates to:
  /// **'Give or send the money to {who}, as your Ekub agreed. Then tell us here.'**
  String roundGiveTo(String who);

  /// No description provided for @roundWhereSent.
  ///
  /// In en, this message translates to:
  /// **'Where did you send it?'**
  String get roundWhereSent;

  /// No description provided for @roundCash.
  ///
  /// In en, this message translates to:
  /// **'Cash, by hand'**
  String get roundCash;

  /// No description provided for @roundWhenGave.
  ///
  /// In en, this message translates to:
  /// **'When you gave it'**
  String get roundWhenGave;

  /// No description provided for @roundSendForCheck.
  ///
  /// In en, this message translates to:
  /// **'Send for checking'**
  String get roundSendForCheck;

  /// No description provided for @roundSentThanks.
  ///
  /// In en, this message translates to:
  /// **'Thank you. {who} checks it and confirms. We send you a message when it is done.'**
  String roundSentThanks(String who);

  /// No description provided for @roundWalletHint.
  ///
  /// In en, this message translates to:
  /// **'Pay from your mobile wallet. It is confirmed at once: no receipt or screenshot needed.'**
  String get roundWalletHint;

  /// No description provided for @roundShowReceipt.
  ///
  /// In en, this message translates to:
  /// **'Show receipt'**
  String get roundShowReceipt;

  /// No description provided for @roundHideReceipt.
  ///
  /// In en, this message translates to:
  /// **'Hide receipt'**
  String get roundHideReceipt;

  /// No description provided for @roundCheckedBy.
  ///
  /// In en, this message translates to:
  /// **'{who} checks it and confirms. Until then it shows as being checked.'**
  String roundCheckedBy(String who);

  /// No description provided for @ruleDeadline.
  ///
  /// In en, this message translates to:
  /// **'Payment deadline'**
  String get ruleDeadline;

  /// No description provided for @ruleDeadlineSameDay.
  ///
  /// In en, this message translates to:
  /// **'The day each round opens, by {time}'**
  String ruleDeadlineSameDay(String time);

  /// No description provided for @ruleDeadlineNextDay.
  ///
  /// In en, this message translates to:
  /// **'The day after each round opens, by {time}'**
  String ruleDeadlineNextDay(String time);

  /// No description provided for @ruleDeadlineDays.
  ///
  /// In en, this message translates to:
  /// **'{days} days after each round opens, by {time}'**
  String ruleDeadlineDays(String days, String time);

  /// No description provided for @ruleGraceNone.
  ///
  /// In en, this message translates to:
  /// **'As soon as the deadline passes'**
  String get ruleGraceNone;

  /// No description provided for @ruleGraceOne.
  ///
  /// In en, this message translates to:
  /// **'1 hour after the deadline'**
  String get ruleGraceOne;

  /// No description provided for @ruleGraceAfter.
  ///
  /// In en, this message translates to:
  /// **'{hours} hours after the deadline'**
  String ruleGraceAfter(String hours);

  /// No description provided for @ruleLateFeeNone.
  ///
  /// In en, this message translates to:
  /// **'None'**
  String get ruleLateFeeNone;

  /// No description provided for @ruleLateFeeFixed.
  ///
  /// In en, this message translates to:
  /// **'{amount} for each late payment'**
  String ruleLateFeeFixed(String amount);

  /// No description provided for @ruleLateFeePercent.
  ///
  /// In en, this message translates to:
  /// **'{percent}% of the late payment'**
  String ruleLateFeePercent(String percent);

  /// No description provided for @comingSoon.
  ///
  /// In en, this message translates to:
  /// **'Coming soon'**
  String get comingSoon;

  /// No description provided for @errAfterMidnight.
  ///
  /// In en, this message translates to:
  /// **'Pick a time after 00:00: the round starts at midnight'**
  String get errAfterMidnight;

  /// No description provided for @errPayoutNextDay.
  ///
  /// In en, this message translates to:
  /// **'Hand over the pot at least 1 day after. It is paid at 09:00, and on the same day that is before payments are late.'**
  String get errPayoutNextDay;

  /// No description provided for @errPayoutTooLate.
  ///
  /// In en, this message translates to:
  /// **'Too late: the next round\'s payment is due before then. Use fewer days.'**
  String get errPayoutTooLate;

  /// No description provided for @errGraceTooLong.
  ///
  /// In en, this message translates to:
  /// **'Too long: the pot would be handed over after the next round\'s payment is due. Use fewer hours.'**
  String get errGraceTooLong;

  /// No description provided for @errorScheduleInvalid.
  ///
  /// In en, this message translates to:
  /// **'The deadline, extra time and hand-over day do not fit together. Check the notes under them, or hand over the pot 1 day later.'**
  String get errorScheduleInvalid;

  /// No description provided for @errorModeNotAvailable.
  ///
  /// In en, this message translates to:
  /// **'Digital Ekub does not collect the money yet. Choose \"Keeps the record\".'**
  String get errorModeNotAvailable;

  /// No description provided for @errorPlanLimit.
  ///
  /// In en, this message translates to:
  /// **'Your plan does not allow another Ekub. Choose a bigger plan or close one first.'**
  String get errorPlanLimit;

  /// No description provided for @errorGroupState.
  ///
  /// In en, this message translates to:
  /// **'This Ekub can no longer be changed this way.'**
  String get errorGroupState;

  /// No description provided for @errorChangedMeanwhile.
  ///
  /// In en, this message translates to:
  /// **'Someone changed this Ekub meanwhile. Open it again and redo your change.'**
  String get errorChangedMeanwhile;

  /// No description provided for @langEnglish.
  ///
  /// In en, this message translates to:
  /// **'English'**
  String get langEnglish;

  /// No description provided for @langAmharic.
  ///
  /// In en, this message translates to:
  /// **'Amharic'**
  String get langAmharic;

  /// No description provided for @langOromo.
  ///
  /// In en, this message translates to:
  /// **'Afaan Oromo'**
  String get langOromo;

  /// No description provided for @agreementTranslated.
  ///
  /// In en, this message translates to:
  /// **'The organiser chose {language}. This is the same agreement in your language.'**
  String agreementTranslated(String language);

  /// No description provided for @agreementWrittenIn.
  ///
  /// In en, this message translates to:
  /// **'Written by the organiser in {language}.'**
  String agreementWrittenIn(String language);

  /// No description provided for @placeMovedConfirm.
  ///
  /// In en, this message translates to:
  /// **'Your place in the payout order changed after you signed. Check it and confirm your place again. You do not need to sign again.'**
  String get placeMovedConfirm;

  /// No description provided for @rulesChangedSignAgain.
  ///
  /// In en, this message translates to:
  /// **'The rules changed after you signed. Read them and sign again.'**
  String get rulesChangedSignAgain;

  /// No description provided for @orderBeforeSigning.
  ///
  /// In en, this message translates to:
  /// **'Best set before members sign. Signatures stay; only a member whose round you move later is asked to confirm their place again.'**
  String get orderBeforeSigning;

  /// No description provided for @checkerMember.
  ///
  /// In en, this message translates to:
  /// **'Another member of the Ekub'**
  String get checkerMember;

  /// No description provided for @checkerOrganizerNamed.
  ///
  /// In en, this message translates to:
  /// **'{name}, the organizer'**
  String checkerOrganizerNamed(String name);

  /// No description provided for @checkerRecipientNamed.
  ///
  /// In en, this message translates to:
  /// **'{name}, who receives this round'**
  String checkerRecipientNamed(String name);

  /// No description provided for @accountOfOrganizer.
  ///
  /// In en, this message translates to:
  /// **'The organizer’s account'**
  String get accountOfOrganizer;

  /// No description provided for @accountOfRecipient.
  ///
  /// In en, this message translates to:
  /// **'The account of this round’s receiver'**
  String get accountOfRecipient;

  /// No description provided for @accountOfCompany.
  ///
  /// In en, this message translates to:
  /// **'Digital Ekub’s account'**
  String get accountOfCompany;

  /// No description provided for @roundApprovedBy.
  ///
  /// In en, this message translates to:
  /// **'{who} checks that the money arrived and approves your payment.'**
  String roundApprovedBy(String who);

  /// No description provided for @ownShareTitle.
  ///
  /// In en, this message translates to:
  /// **'Your own share'**
  String get ownShareTitle;

  /// No description provided for @ownShareOrganizer.
  ///
  /// In en, this message translates to:
  /// **'You collect this Ekub’s money, so your share stays with you. There is nothing to send.'**
  String get ownShareOrganizer;

  /// No description provided for @ownShareRecipient.
  ///
  /// In en, this message translates to:
  /// **'This round’s pot comes to you, so your share stays with you. There is nothing to send.'**
  String get ownShareRecipient;

  /// No description provided for @ownShareMark.
  ///
  /// In en, this message translates to:
  /// **'Mark my share as paid'**
  String get ownShareMark;

  /// No description provided for @ownShareNobody.
  ///
  /// In en, this message translates to:
  /// **'Nobody needs to confirm it. It shows as paid to everyone in the Ekub.'**
  String get ownShareNobody;

  /// No description provided for @ownShareDone.
  ///
  /// In en, this message translates to:
  /// **'Your share is marked as paid. The other members see it as paid.'**
  String get ownShareDone;

  /// No description provided for @confirmTitle.
  ///
  /// In en, this message translates to:
  /// **'Did this money reach you?'**
  String get confirmTitle;

  /// No description provided for @confirmSaysPaid.
  ///
  /// In en, this message translates to:
  /// **'{name} says they paid you'**
  String confirmSaysPaid(String name);

  /// No description provided for @confirmReference.
  ///
  /// In en, this message translates to:
  /// **'Transaction ID'**
  String get confirmReference;

  /// No description provided for @confirmNoneGiven.
  ///
  /// In en, this message translates to:
  /// **'None given'**
  String get confirmNoneGiven;

  /// No description provided for @confirmAmount.
  ///
  /// In en, this message translates to:
  /// **'Amount'**
  String get confirmAmount;

  /// No description provided for @confirmHow.
  ///
  /// In en, this message translates to:
  /// **'How'**
  String get confirmHow;

  /// No description provided for @confirmSentTo.
  ///
  /// In en, this message translates to:
  /// **'Sent to your account'**
  String get confirmSentTo;

  /// No description provided for @confirmRisk.
  ///
  /// In en, this message translates to:
  /// **'Look at this one carefully: something about it is unusual.'**
  String get confirmRisk;

  /// No description provided for @confirmCheckFirst.
  ///
  /// In en, this message translates to:
  /// **'Open your bank or wallet and check that this money arrived before you answer.'**
  String get confirmCheckFirst;

  /// No description provided for @confirmNo.
  ///
  /// In en, this message translates to:
  /// **'No'**
  String get confirmNo;

  /// No description provided for @confirmYes.
  ///
  /// In en, this message translates to:
  /// **'Yes, I received it'**
  String get confirmYes;

  /// No description provided for @confirmWhyTitle.
  ///
  /// In en, this message translates to:
  /// **'What is wrong? {name} will see this.'**
  String confirmWhyTitle(String name);

  /// No description provided for @confirmWhyHint.
  ///
  /// In en, this message translates to:
  /// **'For example: no money arrived, or a different amount'**
  String get confirmWhyHint;

  /// No description provided for @confirmNoSend.
  ///
  /// In en, this message translates to:
  /// **'No, I did not receive it'**
  String get confirmNoSend;

  /// No description provided for @confirmDoneYes.
  ///
  /// In en, this message translates to:
  /// **'Thank you. {name}’s payment is confirmed.'**
  String confirmDoneYes(String name);

  /// No description provided for @confirmDoneNo.
  ///
  /// In en, this message translates to:
  /// **'Sent. {name} sees your reason and can send it again.'**
  String confirmDoneNo(String name);

  /// No description provided for @confirmOpenProof.
  ///
  /// In en, this message translates to:
  /// **'Open the proof they sent'**
  String get confirmOpenProof;

  /// No description provided for @confirmShot.
  ///
  /// In en, this message translates to:
  /// **'Screenshot of the transfer'**
  String get confirmShot;

  /// No description provided for @confirmShotTap.
  ///
  /// In en, this message translates to:
  /// **'Tap to see it full size'**
  String get confirmShotTap;

  /// No description provided for @potPaidOf.
  ///
  /// In en, this message translates to:
  /// **'{n} of {total} paid'**
  String potPaidOf(String n, String total);

  /// No description provided for @potPaidWord.
  ///
  /// In en, this message translates to:
  /// **'paid'**
  String get potPaidWord;

  /// No description provided for @potRound.
  ///
  /// In en, this message translates to:
  /// **'Round {n} pot'**
  String potRound(String n);

  /// No description provided for @potOfCollected.
  ///
  /// In en, this message translates to:
  /// **'of {total} collected'**
  String potOfCollected(String total);

  /// No description provided for @potAllPaid.
  ///
  /// In en, this message translates to:
  /// **'Everyone has paid.'**
  String get potAllPaid;

  /// No description provided for @potAllPaidGoesTo.
  ///
  /// In en, this message translates to:
  /// **'Everyone has paid. The pot goes to {name} now.'**
  String potAllPaidGoesTo(String name);

  /// No description provided for @potNoReceiver.
  ///
  /// In en, this message translates to:
  /// **'Receiver not set yet'**
  String get potNoReceiver;

  /// No description provided for @potReceives.
  ///
  /// In en, this message translates to:
  /// **'{name} receives this round.'**
  String potReceives(String name);

  /// No description provided for @potWhoPaid.
  ///
  /// In en, this message translates to:
  /// **'Who has paid'**
  String get potWhoPaid;

  /// No description provided for @potHandOverBy.
  ///
  /// In en, this message translates to:
  /// **'Pot handed over as soon as everyone has paid, by {date} at the latest'**
  String potHandOverBy(String date);

  /// No description provided for @potFullToday.
  ///
  /// In en, this message translates to:
  /// **'Today’s pot is full'**
  String get potFullToday;

  /// No description provided for @potFullWeek.
  ///
  /// In en, this message translates to:
  /// **'This week’s pot is full'**
  String get potFullWeek;

  /// No description provided for @potFullMonth.
  ///
  /// In en, this message translates to:
  /// **'This month’s pot is full'**
  String get potFullMonth;

  /// No description provided for @potFullRound.
  ///
  /// In en, this message translates to:
  /// **'This round’s pot is full'**
  String get potFullRound;

  /// No description provided for @potHearAgain.
  ///
  /// In en, this message translates to:
  /// **'Hear it again'**
  String get potHearAgain;

  /// No description provided for @dayMonday.
  ///
  /// In en, this message translates to:
  /// **'Monday'**
  String get dayMonday;

  /// No description provided for @dayTuesday.
  ///
  /// In en, this message translates to:
  /// **'Tuesday'**
  String get dayTuesday;

  /// No description provided for @dayWednesday.
  ///
  /// In en, this message translates to:
  /// **'Wednesday'**
  String get dayWednesday;

  /// No description provided for @dayThursday.
  ///
  /// In en, this message translates to:
  /// **'Thursday'**
  String get dayThursday;

  /// No description provided for @dayFriday.
  ///
  /// In en, this message translates to:
  /// **'Friday'**
  String get dayFriday;

  /// No description provided for @daySaturday.
  ///
  /// In en, this message translates to:
  /// **'Saturday'**
  String get daySaturday;

  /// No description provided for @daySunday.
  ///
  /// In en, this message translates to:
  /// **'Sunday'**
  String get daySunday;

  /// No description provided for @moneyEveryone.
  ///
  /// In en, this message translates to:
  /// **'Everyone\'s payments'**
  String get moneyEveryone;

  /// No description provided for @moneyPotsTitle.
  ///
  /// In en, this message translates to:
  /// **'Pots handed over'**
  String get moneyPotsTitle;

  /// No description provided for @moneyConfirmedStaff.
  ///
  /// In en, this message translates to:
  /// **'Confirmed by Digital Ekub staff'**
  String get moneyConfirmedStaff;

  /// No description provided for @moneyConfirmedProvider.
  ///
  /// In en, this message translates to:
  /// **'Confirmed by the payment provider'**
  String get moneyConfirmedProvider;

  /// No description provided for @moneyConfirmedOwn.
  ///
  /// In en, this message translates to:
  /// **'Own share: nobody else needed to confirm'**
  String get moneyConfirmedOwn;

  /// No description provided for @moneyConfirmedRecipient.
  ///
  /// In en, this message translates to:
  /// **'Confirmed by {name}, who received this round'**
  String moneyConfirmedRecipient(String name);

  /// No description provided for @moneyConfirmedOrganizer.
  ///
  /// In en, this message translates to:
  /// **'Confirmed by {name}, the organizer'**
  String moneyConfirmedOrganizer(String name);

  /// No description provided for @moneyNotReceived.
  ///
  /// In en, this message translates to:
  /// **'Not received: {reason}'**
  String moneyNotReceived(String reason);

  /// No description provided for @moneyStatusConfirmed.
  ///
  /// In en, this message translates to:
  /// **'Confirmed'**
  String get moneyStatusConfirmed;

  /// No description provided for @moneyStatusPending.
  ///
  /// In en, this message translates to:
  /// **'Being checked'**
  String get moneyStatusPending;

  /// No description provided for @moneyStatusRejected.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get moneyStatusRejected;

  /// No description provided for @moneyStatusReversed.
  ///
  /// In en, this message translates to:
  /// **'Reversed'**
  String get moneyStatusReversed;

  /// No description provided for @moneyRoundConfirmed.
  ///
  /// In en, this message translates to:
  /// **'{amount} confirmed'**
  String moneyRoundConfirmed(String amount);

  /// No description provided for @moneyScreenshot.
  ///
  /// In en, this message translates to:
  /// **'Screenshot'**
  String get moneyScreenshot;

  /// No description provided for @moneyMethodInApp.
  ///
  /// In en, this message translates to:
  /// **'In the app'**
  String get moneyMethodInApp;

  /// No description provided for @potStatusWaiting.
  ///
  /// In en, this message translates to:
  /// **'Not sent yet'**
  String get potStatusWaiting;

  /// No description provided for @potStatusSent.
  ///
  /// In en, this message translates to:
  /// **'Sent, waiting for the receiver'**
  String get potStatusSent;

  /// No description provided for @potStatusReceived.
  ///
  /// In en, this message translates to:
  /// **'Received'**
  String get potStatusReceived;

  /// No description provided for @potStatusRefused.
  ///
  /// In en, this message translates to:
  /// **'Refused'**
  String get potStatusRefused;

  /// No description provided for @potStatusFailed.
  ///
  /// In en, this message translates to:
  /// **'Did not go through'**
  String get potStatusFailed;

  /// No description provided for @potDirect.
  ///
  /// In en, this message translates to:
  /// **'Members paid the receiver directly'**
  String get potDirect;

  /// No description provided for @potSentOn.
  ///
  /// In en, this message translates to:
  /// **'Sent {date}'**
  String potSentOn(String date);

  /// No description provided for @potAskedOn.
  ///
  /// In en, this message translates to:
  /// **'Asked {date}'**
  String potAskedOn(String date);

  /// No description provided for @potReceiverConfirmed.
  ///
  /// In en, this message translates to:
  /// **'The receiver confirmed on {date}'**
  String potReceiverConfirmed(String date);

  /// No description provided for @sheetTitle.
  ///
  /// In en, this message translates to:
  /// **'Payment table'**
  String get sheetTitle;

  /// No description provided for @sheetEntryBody.
  ///
  /// In en, this message translates to:
  /// **'Every member and every round on one sheet. Download it for Excel.'**
  String get sheetEntryBody;

  /// No description provided for @sheetStatePaid.
  ///
  /// In en, this message translates to:
  /// **'Paid'**
  String get sheetStatePaid;

  /// No description provided for @sheetStateChecking.
  ///
  /// In en, this message translates to:
  /// **'Being checked'**
  String get sheetStateChecking;

  /// No description provided for @sheetStateLate.
  ///
  /// In en, this message translates to:
  /// **'Late'**
  String get sheetStateLate;

  /// No description provided for @sheetStateDue.
  ///
  /// In en, this message translates to:
  /// **'Not paid'**
  String get sheetStateDue;

  /// No description provided for @sheetStateUpcoming.
  ///
  /// In en, this message translates to:
  /// **'Not due yet'**
  String get sheetStateUpcoming;

  /// No description provided for @sheetStateExcused.
  ///
  /// In en, this message translates to:
  /// **'Excused'**
  String get sheetStateExcused;

  /// No description provided for @sheetStateRejected.
  ///
  /// In en, this message translates to:
  /// **'Not received'**
  String get sheetStateRejected;

  /// No description provided for @sheetFilterAll.
  ///
  /// In en, this message translates to:
  /// **'Every status'**
  String get sheetFilterAll;

  /// No description provided for @sheetNowToday.
  ///
  /// In en, this message translates to:
  /// **'Today'**
  String get sheetNowToday;

  /// No description provided for @sheetNowWeek.
  ///
  /// In en, this message translates to:
  /// **'This week'**
  String get sheetNowWeek;

  /// No description provided for @sheetNowTwoWeeks.
  ///
  /// In en, this message translates to:
  /// **'These two weeks'**
  String get sheetNowTwoWeeks;

  /// No description provided for @sheetNowMonth.
  ///
  /// In en, this message translates to:
  /// **'This month'**
  String get sheetNowMonth;

  /// No description provided for @sheetNow.
  ///
  /// In en, this message translates to:
  /// **'Now'**
  String get sheetNow;

  /// No description provided for @sheetRoundOf.
  ///
  /// In en, this message translates to:
  /// **'round {n} of {total}'**
  String sheetRoundOf(String n, String total);

  /// No description provided for @sheetPayBy.
  ///
  /// In en, this message translates to:
  /// **'Pay by {date}'**
  String sheetPayBy(String date);

  /// No description provided for @sheetPotTo.
  ///
  /// In en, this message translates to:
  /// **'The pot goes to {name}'**
  String sheetPotTo(String name);

  /// No description provided for @sheetCountPaid.
  ///
  /// In en, this message translates to:
  /// **'paid'**
  String get sheetCountPaid;

  /// No description provided for @sheetCountChecking.
  ///
  /// In en, this message translates to:
  /// **'being checked'**
  String get sheetCountChecking;

  /// No description provided for @sheetCountLate.
  ///
  /// In en, this message translates to:
  /// **'late'**
  String get sheetCountLate;

  /// No description provided for @sheetCountDue.
  ///
  /// In en, this message translates to:
  /// **'not paid yet'**
  String get sheetCountDue;

  /// No description provided for @sheetEveryRound.
  ///
  /// In en, this message translates to:
  /// **'Every round'**
  String get sheetEveryRound;

  /// No description provided for @sheetMemberHint.
  ///
  /// In en, this message translates to:
  /// **'Member name'**
  String get sheetMemberHint;

  /// No description provided for @sheetTicksOnly.
  ///
  /// In en, this message translates to:
  /// **'Ticks only'**
  String get sheetTicksOnly;

  /// No description provided for @sheetDownload.
  ///
  /// In en, this message translates to:
  /// **'Download for Excel'**
  String get sheetDownload;

  /// No description provided for @sheetNobody.
  ///
  /// In en, this message translates to:
  /// **'Nobody matches these filters.'**
  String get sheetNobody;

  /// No description provided for @sheetConfirmedRow.
  ///
  /// In en, this message translates to:
  /// **'Confirmed'**
  String get sheetConfirmedRow;

  /// No description provided for @sheetMember.
  ///
  /// In en, this message translates to:
  /// **'Member'**
  String get sheetMember;

  /// No description provided for @sheetTurn.
  ///
  /// In en, this message translates to:
  /// **'Turn'**
  String get sheetTurn;

  /// No description provided for @sheetCsvRound.
  ///
  /// In en, this message translates to:
  /// **'Round {n}, pay by {date}'**
  String sheetCsvRound(String n, String date);

  /// No description provided for @sheetCsvId.
  ///
  /// In en, this message translates to:
  /// **'ID'**
  String get sheetCsvId;

  /// No description provided for @sheetCsvBy.
  ///
  /// In en, this message translates to:
  /// **'checked by {name}'**
  String sheetCsvBy(String name);

  /// No description provided for @sheetHint.
  ///
  /// In en, this message translates to:
  /// **'Amounts are in ETB. A box turns green by itself when you answer Yes to “Did this money reach you?”.'**
  String get sheetHint;

  /// No description provided for @sheetToPay.
  ///
  /// In en, this message translates to:
  /// **'To pay'**
  String get sheetToPay;

  /// No description provided for @sheetPaidAmount.
  ///
  /// In en, this message translates to:
  /// **'Paid'**
  String get sheetPaidAmount;

  /// No description provided for @sheetSentOn.
  ///
  /// In en, this message translates to:
  /// **'Sent on'**
  String get sheetSentOn;

  /// No description provided for @sheetChecked.
  ///
  /// In en, this message translates to:
  /// **'Checked'**
  String get sheetChecked;

  /// No description provided for @sheetReason.
  ///
  /// In en, this message translates to:
  /// **'Reason'**
  String get sheetReason;

  /// No description provided for @sheetOwnShare.
  ///
  /// In en, this message translates to:
  /// **'Own share'**
  String get sheetOwnShare;

  /// No description provided for @sheetStaff.
  ///
  /// In en, this message translates to:
  /// **'Staff'**
  String get sheetStaff;

  /// No description provided for @sheetNoRounds.
  ///
  /// In en, this message translates to:
  /// **'No rounds yet'**
  String get sheetNoRounds;

  /// No description provided for @sheetNoRoundsBody.
  ///
  /// In en, this message translates to:
  /// **'The table fills in once the Ekub starts.'**
  String get sheetNoRoundsBody;

  /// No description provided for @sheetShareFailed.
  ///
  /// In en, this message translates to:
  /// **'The file could not be shared. Try again.'**
  String get sheetShareFailed;

  /// No description provided for @sheetLegendPaid.
  ///
  /// In en, this message translates to:
  /// **'Paid and confirmed'**
  String get sheetLegendPaid;

  /// No description provided for @sheetLegendChecking.
  ///
  /// In en, this message translates to:
  /// **'Sent, being checked'**
  String get sheetLegendChecking;

  /// No description provided for @sheetLegendLate.
  ///
  /// In en, this message translates to:
  /// **'Late or not received'**
  String get sheetLegendLate;

  /// No description provided for @payOfRoundDay.
  ///
  /// In en, this message translates to:
  /// **'Day {n} of {total}'**
  String payOfRoundDay(String n, String total);

  /// No description provided for @payOfRoundWeek.
  ///
  /// In en, this message translates to:
  /// **'Week {n} of {total}'**
  String payOfRoundWeek(String n, String total);

  /// No description provided for @payOfRoundMonth.
  ///
  /// In en, this message translates to:
  /// **'Month {n} of {total}'**
  String payOfRoundMonth(String n, String total);

  /// No description provided for @payOfRoundPayment.
  ///
  /// In en, this message translates to:
  /// **'Payment {n} of {total}'**
  String payOfRoundPayment(String n, String total);

  /// No description provided for @potCycleEach.
  ///
  /// In en, this message translates to:
  /// **'The pot goes out after every payment.'**
  String get potCycleEach;

  /// No description provided for @potCycleDays.
  ///
  /// In en, this message translates to:
  /// **'Members pay every day; the pot goes out every {n} days.'**
  String potCycleDays(String n);

  /// No description provided for @potCycleWeeks.
  ///
  /// In en, this message translates to:
  /// **'Members pay every week; the pot goes out every {n} weeks.'**
  String potCycleWeeks(String n);

  /// No description provided for @potCycleBiweekly.
  ///
  /// In en, this message translates to:
  /// **'Members pay every two weeks; the pot goes out every {n} weeks.'**
  String potCycleBiweekly(String n);

  /// No description provided for @potCycleMonths.
  ///
  /// In en, this message translates to:
  /// **'Members pay every month; the pot goes out every {n} months.'**
  String potCycleMonths(String n);

  /// No description provided for @potEveryEach.
  ///
  /// In en, this message translates to:
  /// **'With each payment'**
  String get potEveryEach;

  /// No description provided for @potEveryDays.
  ///
  /// In en, this message translates to:
  /// **'Every {n} days'**
  String potEveryDays(String n);

  /// No description provided for @potEveryWeeks.
  ///
  /// In en, this message translates to:
  /// **'Every {n} weeks'**
  String potEveryWeeks(String n);

  /// No description provided for @potEveryMonths.
  ///
  /// In en, this message translates to:
  /// **'Every {n} months'**
  String potEveryMonths(String n);

  /// No description provided for @potFullYear.
  ///
  /// In en, this message translates to:
  /// **'This year’s pot is full'**
  String get potFullYear;

  /// No description provided for @potGoesOut.
  ///
  /// In en, this message translates to:
  /// **'The pot goes out'**
  String get potGoesOut;

  /// No description provided for @errPaymentsPerRound.
  ///
  /// In en, this message translates to:
  /// **'Choose from 1 to 12 payments'**
  String get errPaymentsPerRound;

  /// No description provided for @errPublicCompany.
  ///
  /// In en, this message translates to:
  /// **'In a public Ekub members pay Digital Ekub’s account'**
  String get errPublicCompany;

  /// No description provided for @visPublicCompanyBody.
  ///
  /// In en, this message translates to:
  /// **'Listed in Discover after a review. Members pay Digital Ekub’s account.'**
  String get visPublicCompanyBody;

  /// No description provided for @visPublicLocked.
  ///
  /// In en, this message translates to:
  /// **'Opens once Digital Ekub’s account takes payments.'**
  String get visPublicLocked;

  /// No description provided for @publicPaysCompany.
  ///
  /// In en, this message translates to:
  /// **'Public Ekubs always pay Digital Ekub, never the organizer. Digital Ekub’s finance team checks each payment and pays each pot.'**
  String get publicPaysCompany;

  /// No description provided for @payOpensOn.
  ///
  /// In en, this message translates to:
  /// **'Paying opens on {date}. We remind you before it is due.'**
  String payOpensOn(String date);

  /// No description provided for @whenPotGoesOut.
  ///
  /// In en, this message translates to:
  /// **'When the pot goes out'**
  String get whenPotGoesOut;

  /// No description provided for @runByDigitalEkub.
  ///
  /// In en, this message translates to:
  /// **'Run by Digital Ekub'**
  String get runByDigitalEkub;

  /// No description provided for @csvPaymentColumn.
  ///
  /// In en, this message translates to:
  /// **'Round {round}, {payment}'**
  String csvPaymentColumn(String round, String payment);
}

class _AppLocalizationsDelegate extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) => <String>['am', 'en', 'om'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'am':
      return AppLocalizationsAm();
    case 'en':
      return AppLocalizationsEn();
    case 'om':
      return AppLocalizationsOm();
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
