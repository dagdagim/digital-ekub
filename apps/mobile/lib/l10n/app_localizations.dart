import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:material_ui/material_ui.dart' show GlobalMaterialLocalizations;
import 'package:intl/intl.dart' as intl;

import 'app_localizations_am.dart';
import 'app_localizations_en.dart';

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
  static const List<Locale> supportedLocales = <Locale>[Locale('am'), Locale('en')];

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

  /// No description provided for @myPosition.
  ///
  /// In en, this message translates to:
  /// **'My turn'**
  String get myPosition;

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

  /// No description provided for @moreOnWeb.
  ///
  /// In en, this message translates to:
  /// **'Rules, positions and other settings are managed in the web app.'**
  String get moreOnWeb;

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

  /// No description provided for @invitationCreated.
  ///
  /// In en, this message translates to:
  /// **'Share this invitation: {code}'**
  String invitationCreated(String code);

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

  /// No description provided for @receivedAmount.
  ///
  /// In en, this message translates to:
  /// **'Amount received'**
  String get receivedAmount;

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

  /// No description provided for @capacityLeft.
  ///
  /// In en, this message translates to:
  /// **'Places left'**
  String get capacityLeft;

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

  /// No description provided for @reportsOnWeb.
  ///
  /// In en, this message translates to:
  /// **'Reports and detailed organiser tools are in the web app.'**
  String get reportsOnWeb;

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
  /// **'One member each round, in the order the group agreed. No draws and no surprises.'**
  String get onboardPotBody;
}

class _AppLocalizationsDelegate extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) => <String>['am', 'en'].contains(locale.languageCode);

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
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
