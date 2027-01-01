// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for Amharic (`am`).
class AppLocalizationsAm extends AppLocalizations {
  AppLocalizationsAm([String locale = 'am']) : super(locale);

  @override
  String get appTitle => 'ዲጂታል ዕቁብ';

  @override
  String get signIn => 'ግባ';

  @override
  String get createAccount => 'መለያ ፍጠር';

  @override
  String get resetPin => 'ፒንዎን ይቀይሩ';

  @override
  String get forgotPin => 'ፒንዎን ረሱት?';

  @override
  String get phoneLabel => 'ስልክ ቁጥር';

  @override
  String get phoneHint => '09xx xxx xxx';

  @override
  String get pinLabel => 'ፒን';

  @override
  String get newPinLabel => 'ባለ 6 አሃዝ ፒን ይምረጡ';

  @override
  String get confirmPinLabel => 'ፒኑን ይድገሙ';

  @override
  String get otpLabel => 'የኤስኤምኤስ ኮድ';

  @override
  String get otpSent => 'ባለ 6 አሃዝ ኮድ በኤስኤምኤስ ልከናል።';

  @override
  String get newDeviceOtp => 'ይህ ስልክ ለመለያዎ አዲስ ነው። በኤስኤምኤስ የላክነውን ኮድ ያስገቡ።';

  @override
  String get verify => 'አረጋግጥ';

  @override
  String get continueLabel => 'ቀጥል';

  @override
  String get savePin => 'ፒን አስቀምጥ';

  @override
  String get acceptTerms => 'የአገልግሎት ውሉንና የግላዊነት መግለጫውን እቀበላለሁ';

  @override
  String get language => 'ቋንቋ';

  @override
  String get pinChanged => 'ፒንዎ ተቀይሯል። በአዲሱ ፒን ይግቡ።';

  @override
  String get sessionEnded => 'ከመለያዎ ወጥተዋል። እባክዎ እንደገና ይግቡ።';

  @override
  String get invalidPhone => 'የኢትዮጵያ ሞባይል ቁጥር ያስገቡ፤ ለምሳሌ 0911 234 567።';

  @override
  String get invalidPin => '6 አሃዞች ያስገቡ።';

  @override
  String get pinsDiffer => 'ሁለቱ ፒኖች አይመሳሰሉም።';

  @override
  String get invalidOtp => 'ባለ 6 አሃዙን ኮድ ያስገቡ።';

  @override
  String get mustAcceptTerms => 'ለመቀጠል ውሉን ይቀበሉ።';

  @override
  String get navHome => 'መነሻ';

  @override
  String get navEkubs => 'ዕቁቦች';

  @override
  String get navInbox => 'መልእክቶች';

  @override
  String get navProfile => 'መገለጫ';

  @override
  String get retry => 'እንደገና ሞክር';

  @override
  String get cancel => 'ሰርዝ';

  @override
  String get confirm => 'አረጋግጥ';

  @override
  String get save => 'አስቀምጥ';

  @override
  String get close => 'ዝጋ';

  @override
  String get send => 'ላክ';

  @override
  String get seeAll => 'ሁሉንም እይ';

  @override
  String get emptyList => 'እስካሁን ምንም የለም።';

  @override
  String get offlineBanner => 'ከበይነመረብ ውጪ ነዎት። የተቀመጠ መረጃ እያሳየን ነው።';

  @override
  String get signOut => 'ውጣ';

  @override
  String get signOutEverywhere => 'ከሁሉም መሳሪያዎች ውጣ';

  @override
  String get noteLabel => 'ማስታወሻ (አማራጭ)';

  @override
  String get dateLabel => 'ቀን';

  @override
  String get statusLabel => 'ሁኔታ';

  @override
  String homeGreeting(String name) {
    return 'ሰላም፣ $name';
  }

  @override
  String get homeGreetingNoName => 'ሰላም';

  @override
  String get overdue => 'ጊዜው ያለፈ';

  @override
  String get dueNow => 'አሁን የሚከፈል';

  @override
  String get toConfirm => 'የሚረጋገጡ ክፍያዎች';

  @override
  String get toConfirmHint => 'አንድ አባል ከመተግበሪያው ውጪ የተከፈለ ክፍያ መዝግቧል። ገንዘቡ ከደረሰዎ ብቻ ያረጋግጡ።';

  @override
  String get myEkubs => 'የእኔ ዕቁቦች';

  @override
  String get ekubsTitle => 'የእኔ ዕቁቦች';

  @override
  String get joinWithCode => 'በግብዣ ይቀላቀሉ';

  @override
  String organizedBy(String name) {
    return 'አዘጋጅ፦ $name';
  }

  @override
  String membersCount(num count) {
    String _temp0 = intl.Intl.pluralLogic(count, locale: localeName, other: '$count አባላት', one: '1 አባል');
    return '$_temp0';
  }

  @override
  String roundNumber(String number) {
    return 'ዙር $number';
  }

  @override
  String get payNow => 'ይክፈሉ';

  @override
  String get nothingToPay => 'አሁን የሚከፈል ነገር የለም';

  @override
  String trackNow(String number, String total) {
    return 'ዙር $number ከ$total';
  }

  @override
  String trackRounds(String total) {
    return '$total ዙሮች';
  }

  @override
  String trackMine(String number) {
    return 'የእርስዎ ተራ ዙር $number ነው';
  }

  @override
  String get payoutPerRound => 'በየዙሩ የሚከፈለው';

  @override
  String get rounds => 'ዙሮች';

  @override
  String get members => 'አባላት';

  @override
  String get payments => 'ክፍያዎች';

  @override
  String get announcements => 'ማስታወቂያዎች';

  @override
  String get rules => 'ደንቦች';

  @override
  String get recipient => 'ተቀባይ';

  @override
  String get collected => 'የተሰበሰበ';

  @override
  String get actionConfirm => 'አባልነትን አረጋግጥ';

  @override
  String get actionExit => 'ከዚህ ዕቁብ ውጣ';

  @override
  String get actionInvite => 'አባላትን ጋብዝ';

  @override
  String get actionSubmit => 'ለግምገማ አስገባ';

  @override
  String get actionActivate => 'ዕቁቡን ጀምር';

  @override
  String get actionPostAnnouncement => 'ማስታወቂያ ለጥፍ';

  @override
  String get actionCancel => 'ዕቁቡን ሰርዝ';

  @override
  String get confirmMembershipHint => 'በማረጋገጥዎ በተገለጹት የዚህ ዕቁብ ደንቦች ይስማማሉ።';

  @override
  String get exitHint => 'መውጣት የሚቻለው ዕቁቡ ከመጀመሩ በፊት ብቻ ነው።';

  @override
  String get announcementTitle => 'ርዕስ';

  @override
  String get announcementBody => 'መልእክት';

  @override
  String contributionTitle(String number) {
    return 'የዙር $number መዋጮ';
  }

  @override
  String get contributionsTitle => 'መዋጮዎች';

  @override
  String get amountDue => 'የሚከፈል መጠን';

  @override
  String get lateFee => 'የዘገየ ክፍያ ቅጣት';

  @override
  String get totalDue => 'ጠቅላላ የሚከፈል';

  @override
  String get dueAt => 'የመክፈያ ቀን';

  @override
  String get graceEndsAt => 'የእፎይታ ጊዜ የሚያበቃው';

  @override
  String payWith(String provider) {
    return 'በ$provider ክፈል';
  }

  @override
  String get payerAccount => 'የሚከፍለው መለያ (ስልክ ቁጥር)';

  @override
  String get recordOffPlatform => 'ከመተግበሪያው ውጪ ከፍያለሁ';

  @override
  String get offPlatformHint =>
      'ይህ ዕቁብ ገንዘብ የሚሰበስበው ከመተግበሪያው ውጪ ነው። በስምምነቱ መሰረት ለሰብሳቢው ይክፈሉ፣ ከዚያ እዚህ ይመዝግቡ፤ ተቀባዩ ወይም አዘጋጁ ያረጋግጣል።';

  @override
  String get paidAt => 'የተከፈለበት ቀን';

  @override
  String get methodLabel => 'የከፈሉበት መንገድ';

  @override
  String get methodCash => 'በጥሬ ገንዘብ';

  @override
  String get methodBank => 'በባንክ ዝውውር';

  @override
  String get methodMobileMoney => 'በሞባይል ገንዘብ';

  @override
  String get referenceLabel => 'የማጣቀሻ ቁጥር (አማራጭ)';

  @override
  String get paymentStarted => 'ክፍያው ተጀምሯል። በክፍያ መተግበሪያው ይጨርሱት፤ ሲጠናቀቅ ይህ ገጽ ይዘምናል።';

  @override
  String get paymentRecorded => 'ተመዝግቧል። የሚቆጠረው ሲረጋገጥ ነው።';

  @override
  String get receipt => 'ደረሰኝ';

  @override
  String get receiptNumber => 'የደረሰኝ ቁጥር';

  @override
  String get confirmReceived => 'ደርሶኛል';

  @override
  String get denyReceived => 'አልደረሰኝም';

  @override
  String payoutTitle(String number) {
    return 'የዙር $number ክፍያ';
  }

  @override
  String get confirmPayout => 'ክፍያው ደርሶኛል';

  @override
  String get reportPayoutMissing => 'አልደረሰኝም';

  @override
  String get inboxTitle => 'መልእክቶች';

  @override
  String get markAllRead => 'ሁሉንም እንደተነበቡ ምልክት አድርግ';

  @override
  String get joinTitle => 'በግብዣ ይቀላቀሉ';

  @override
  String get invitationCode => 'የግብዣ ኮድ ወይም ሊንክ';

  @override
  String get preview => 'ቅድመ እይታ';

  @override
  String get acceptAndJoin => 'ተቀብለህ ተቀላቀል';

  @override
  String get agreementTitle => 'ስምምነቱ';

  @override
  String get profileTitle => 'መገለጫ';

  @override
  String kycLevel(String level) {
    return 'የማረጋገጫ ደረጃ $level';
  }

  @override
  String get sessions => 'የገቡባቸው ክፍለ ጊዜዎች';

  @override
  String get devices => 'የታመኑ መሳሪያዎች';

  @override
  String get thisDevice => 'ይህ መሳሪያ';

  @override
  String get endSession => 'አቁም';

  @override
  String get forgetDevice => 'እርሳ';

  @override
  String get payoutAccounts => 'የክፍያ መቀበያ መለያዎች';

  @override
  String get organizerDashboard => 'የአዘጋጅ ዳሽቦርድ';

  @override
  String get outstanding => 'ያልተከፈሉ ክፍያዎች';

  @override
  String get stepUpTitle => 'እርስዎ መሆንዎን ያረጋግጡ';

  @override
  String get stepUpHint => 'ለመቀጠል ፒንዎን ያስገቡ።';

  @override
  String get errorOffline => 'ዲጂታል ዕቁብን ማግኘት አልተቻለም። ግንኙነትዎን ያረጋግጡ። እንደገና መሞከር ችግር የለውም፤ ምንም ነገር ሁለት ጊዜ አይፈጸምም።';

  @override
  String get errorTimeout => 'ዲጂታል ዕቁብ ምላሽ ለመስጠት ዘገየ። እንደገና መሞከር ችግር የለውም፤ ምንም ነገር ሁለት ጊዜ አይፈጸምም።';

  @override
  String get errorUnknown => 'የሆነ ችግር ተፈጥሯል። እባክዎ እንደገና ይሞክሩ።';

  @override
  String get errorInvalidCredentials => 'የተሳሳተ ስልክ ቁጥር ወይም ፒን።';

  @override
  String get errorAccountLocked => 'ብዙ የተሳሳቱ ሙከራዎች ተደርገዋል። መለያዎ ለተወሰነ ጊዜ ተቆልፏል።';

  @override
  String get errorAccountSuspended => 'ይህ መለያ ታግዷል። ድጋፍ ሰጪውን ያነጋግሩ።';

  @override
  String get errorOtpInvalid => 'ኮዱ ትክክል አይደለም።';

  @override
  String get errorOtpExpired => 'ኮዱ ጊዜው አልፎበታል። አዲስ ይጠይቁ።';

  @override
  String get errorOtpAttempts => 'ብዙ የተሳሳቱ ኮዶች ገብተዋል። አዲስ ይጠይቁ።';

  @override
  String get errorOtpResend => 'ሌላ ኮድ ከመጠየቅዎ በፊት ትንሽ ይጠብቁ።';

  @override
  String get errorPhoneRegistered => 'ይህ ስልክ ቁጥር መለያ አለው። በምትኩ ይግቡ።';

  @override
  String get errorWeakPin => 'ይህ ፒን በቀላሉ የሚገመት ነው። የተደጋገሙ ወይም ተከታታይ አሃዞችን ያስወግዱ።';

  @override
  String get errorInvalidPhone => 'ስልክ ቁጥሩ ትክክል አይደለም።';

  @override
  String get errorRateLimited => 'በጣም ብዙ ሙከራዎች። ጥቂት ደቂቃዎች ጠብቀው እንደገና ይሞክሩ።';

  @override
  String get errorStepExpired => 'ይህ ደረጃ ጊዜው አልፎበታል። እባክዎ እንደገና ይጀምሩ።';

  @override
  String get errorSessionRevoked => 'ከመለያዎ ወጥተዋል። እባክዎ እንደገና ይግቡ።';

  @override
  String get errorKycLevel => 'መጀመሪያ ማንነትዎን ወደ ከፍተኛ ደረጃ ያረጋግጡ።';

  @override
  String get errorGroupFull => 'ይህ ዕቁብ ሞልቷል።';

  @override
  String get errorAlreadyMember => 'የዚህ ዕቁብ አባል ነዎት።';

  @override
  String get errorInvitationNotFound => 'ግብዣው አልተገኘም።';

  @override
  String get errorInvitationExpired => 'ግብዣው ጊዜው አልፎበታል። አዘጋጁን አዲስ ይጠይቁ።';

  @override
  String get errorAgreementChanged => 'ከከፈቷቸው በኋላ ደንቦቹ ተቀይረዋል። እንደገና ይመልከቷቸው።';

  @override
  String get errorAlreadySettled => 'ይህ መዋጮ አስቀድሞ ተከፍሏል።';

  @override
  String get errorPaymentInProgress => 'ለዚህ ክፍያ አስቀድሞ በሂደት ላይ ነው።';

  @override
  String get errorProviderUnavailable => 'ያ የክፍያ አገልግሎት አሁን አይገኝም። ቆይተው ይሞክሩ።';

  @override
  String get errorExitNotAllowed => 'የዚህ ዕቁብ ደንቦች አሁን መውጣትን አይፈቅዱም።';

  @override
  String get errorUnavailable => 'ዲጂታል ዕቁብ ስራ በዝቶበታል። ትንሽ ቆይተው ይሞክሩ።';

  @override
  String get errorValidation => 'ምልክት የተደረገባቸውን መስኮች ያረጋግጡ።';

  @override
  String get errorNotFound => 'ይህ አልተገኘም። ተወግዶ ሊሆን ይችላል።';

  @override
  String get errorForbidden => 'ይህንን ማድረግ አይችሉም።';

  @override
  String get errorInProgress => 'ይህ አስቀድሞ በሂደት ላይ ነው። ትንሽ ቆይተው ያረጋግጡ።';

  @override
  String get errorPayoutsPaused => 'ክፍያዎች ለጊዜው ቆመዋል። ገንዘብዎ ደህንነቱ የተጠበቀ ነው።';

  @override
  String get errorAttestationClosed => 'ይህ ክፍያ ከአሁን በኋላ እዚህ ሊረጋገጥ አይችልም።';

  @override
  String get ruleFrequency => 'በምን ያህል ጊዜ';

  @override
  String get ruleMaxMembers => 'አባላት';

  @override
  String get ruleStart => 'የሚጀምርበት';

  @override
  String get ruleGrace => 'የእፎይታ ጊዜ';

  @override
  String ruleGraceHours(String hours) {
    return '$hours ሰዓታት';
  }

  @override
  String get rulePayoutOrder => 'የክፍያ ቅደም ተከተል';

  @override
  String get ruleCollector => 'ሰብሳቢ';

  @override
  String get ruleShortfall => 'ዙሩ ጉድለት ሲኖረው';

  @override
  String get ruleMinKyc => 'ዝቅተኛ የማረጋገጫ ደረጃ';

  @override
  String get onboardSkip => 'ዝለል';

  @override
  String get onboardNext => 'ቀጣይ';

  @override
  String get onboardHaveAccount => 'መለያ አለኝ';

  @override
  String onboardStep(String number, String total) {
    return 'ገጽ $number ከ $total';
  }

  @override
  String get onboardCircleTitle => 'ከሚያምኗቸው ሰዎች ጋር አብረው ይቆጥቡ';

  @override
  String get onboardCircleBody => 'ዕቁብ አባላት በየዙሩ እኩል መጠን የሚያዋጡበት ክብ ነው። ደንቦቹ አንድ ጊዜ ይስማማሉ፤ ሁሉም ያያቸዋል።';

  @override
  String get onboardRecordTitle => 'እያንዳንዱ ክፍያ በመዝገብ';

  @override
  String get onboardRecordBody => 'ይክፈሉ፣ ከዚያ ደረሰኝዎን ያያይዙ። ሰብሳቢው ያረጋግጣል፤ ቡድኑም በዚህ ዙር ማን እንደከፈለ ያያል።';

  @override
  String get onboardPotTitle => 'ሁሉም የዕቁቡን ገንዘብ አንድ ጊዜ ይወስዳል';

  @override
  String get onboardPotBody => 'በእያንዳንዱ ዙር አንድ አባል፣ ቡድኑ በተስማማው ቅደም ተከተል ወይም ማንም ሊያረጋግጠው በሚችል ግልጽ ዕጣ።';

  @override
  String get guideLoginTitle => 'በስልክዎ ይግቡ';

  @override
  String get guideLoginBody => 'የተመዘገቡበትን ስልክ ቁጥርና ባለ 6 አሃዝ ፒንዎን ያስገቡ።';

  @override
  String get guideLoginNewPhoneTitle => 'አዲስ ስልክ ኮድ ይደርሰዋል';

  @override
  String get guideLoginNewPhoneBody => 'በአንድ ስልክ ለመጀመሪያ ጊዜ ሲገቡ እርስዎ መሆንዎን ለማረጋገጥ ኮድ በኤስኤምኤስ እንልካለን።';

  @override
  String get guideLoginForgotTitle => 'ፒንዎን ረሱት?';

  @override
  String get guideLoginForgotBody => 'ከቁልፉ በታች ያለውን ማስፈንጠሪያ ይጫኑ። ኮድ በኤስኤምኤስ እንልካለን፤ አዲስ ፒን ይመርጣሉ።';

  @override
  String get guideRegisterTitle => 'በስልክ ቁጥርዎ ይጀምሩ';

  @override
  String get guideRegisterBody => 'ቁጥሩ የእርስዎ መሆኑን ለማረጋገጥ ኮድ በኤስኤምኤስ እንልካለን። ሦስት አጭር ደረጃዎች ብቻ ናቸው።';

  @override
  String get guideRegisterPinTitle => 'ከዚያ ፒን ይምረጡ';

  @override
  String get guideRegisterPinBody => 'እርስዎ ብቻ የሚያውቁት ስድስት አሃዝ። ለመግባትና ክፍያዎችን ለማረጋገጥ ይጠቀሙበታል።';

  @override
  String get guideResetTitle => 'አዲስ ፒን ይምረጡ';

  @override
  String get guideResetBody => 'ስልክ ቁጥርዎን ያስገቡ። ከኤስኤምኤስ ኮዱ በኋላ አዲስ ፒን ይመርጣሉ፤ ዕቁቦችዎና ገንዘብዎ እንዳሉ ይቆያሉ።';

  @override
  String get guidePayTitle => 'የሚከፍሉት';

  @override
  String get guidePayBody => 'የዚህ ዙር መጠንና የሚከፈልበት ቀን። የመዘግየት ቅጣት የሚጨመረው ተጨማሪው ጊዜ ካለቀ በኋላ ብቻ ነው።';

  @override
  String get guidePayHowTitle => 'በመረጡት መንገድ ይክፈሉ';

  @override
  String get guidePayHowBody => 'የኪስ ቦርሳዎን በአርማው ይምረጡና ስልክ ቁጥሩን ያስገቡ። ከዚያ ክፍያውን በዚያ መተግበሪያ ያጽድቁ።';

  @override
  String get guidePayReceiptTitle => 'ደረሰኝዎ';

  @override
  String get guidePayReceiptBody => 'ክፍያው ሲረጋገጥ ደረሰኝ እዚህ ይታያል። ዳግም መሞከር አስተማማኝ ነው፤ ምንም ሁለት ጊዜ አይከፈልም።';

  @override
  String get reportProblem => 'ችግር ያሳውቁ';

  @override
  String get payWithWhich => 'በምን ይከፍላሉ';

  @override
  String feeNote(String fee) {
    return 'የ$fee የአገልግሎት ክፍያ ይጨመራል።';
  }

  @override
  String get openPaymentPage => 'የክፍያ ገጹን ይክፈቱ';

  @override
  String get guidePaymentsTitle => 'ሁሉም ክፍያዎችዎ';

  @override
  String get guidePaymentsBody => 'ማየት የሚፈልጉትን ይምረጡ፦ አሁን የሚከፈል፣ የዘገየ፣ በሂደት ላይ ያለ ወይም የተከፈለ።';

  @override
  String get guidePaymentsRowTitle => 'ለመክፈል አንዱን ይክፈቱ';

  @override
  String get guidePaymentsRowBody => 'እያንዳንዱ ረድፍ የአንድ ዕቁብ አንድ ዙር ነው። ለመክፈል ወይም ደረሰኙን ለማየት ይጫኑት።';

  @override
  String get processing => 'በሂደት ላይ';

  @override
  String get paidWord => 'ተከፍሏል';

  @override
  String get all => 'ሁሉም';

  @override
  String get paymentsNone => 'እዚህ ምንም የለም።';

  @override
  String get guideDiscoverTitle => 'ዕቁብ ይፈልጉ';

  @override
  String get guideDiscoverBody => 'በስም ይፈልጉ ወይም በምን ያህል ጊዜ መክፈል እንደሚፈልጉ ይምረጡ። የተረጋገጡ አደራጆች ሰማያዊ ምልክት አላቸው።';

  @override
  String get guideDiscoverCardTitle => 'በአንድ እይታ ያወዳድሩ';

  @override
  String get guideDiscoverCardBody => 'የሚከፍሉት፣ ገንዘቡ በቢጫ፣ የቀሩ ቦታዎችና የሚጀምርበት ቀን። ሙሉ ደንቡን ለማየት አንዱን ይጫኑ።';

  @override
  String get discoverTitle => 'ዕቁብ ይፈልጉ';

  @override
  String get discoverSearch => 'በስም ይፈልጉ';

  @override
  String get discoverVerified => 'የተረጋገጠ አደራጅ';

  @override
  String get myRequests => 'ጥያቄዎችዎ';

  @override
  String get requestWaiting => 'አደራጁን በመጠበቅ ላይ';

  @override
  String requestWaitlist(String number) {
    return 'በተጠባባቂ ዝርዝር ላይ፣ ቁጥር $number';
  }

  @override
  String get requestWithdrawn => 'ጥያቄው ተነስቷል።';

  @override
  String get requestWithdraw => 'አንሳ';

  @override
  String get discoverOpen => 'ለመቀላቀል ክፍት';

  @override
  String get discoverNone => 'የሚመሳሰል ዕቁብ የለም';

  @override
  String get discoverNoneBody => 'ሌላ ስም ይሞክሩ ወይም ማጣሪያ ያስወግዱ።';

  @override
  String get youPay => 'የሚከፍሉት';

  @override
  String get potLabel => 'የዕቁብ ገንዘብ';

  @override
  String placesLeft(String left, String total) {
    return 'ከ$total ቦታዎች $left ቀርተዋል';
  }

  @override
  String startsOn(String date) {
    return '$date ይጀምራል';
  }

  @override
  String get guideJoinPotTitle => 'የሚያገኙት';

  @override
  String get guideJoinPotBody => 'በተራዎ የሚወስዱት ገንዘብና በየዙሩ የሚከፍሉት።';

  @override
  String get guideJoinRulesTitle => 'ደንቦቹ';

  @override
  String get guideJoinRulesBody => 'ደንቦቹንና ስምምነቱን ያንብቡ። ለመቀላቀል መጠየቅ እነሱን መቀበል ማለት ነው።';

  @override
  String get guideJoinCheckTitle => 'መቀላቀል ይችላሉ?';

  @override
  String get guideJoinCheckBody => 'እያንዳንዱን መስፈርት እናረጋግጥልዎታለን። ሁሉም ምልክት ካላቸው መጠየቅ ይችላሉ፤ አደራጁ ይመልሳል።';

  @override
  String get canIJoin => 'መቀላቀል ይችላሉ?';

  @override
  String get askToJoin => 'ለመቀላቀል ይጠይቁ';

  @override
  String get verifyId => 'መታወቂያዬን አረጋግጥ';

  @override
  String get applyHint => 'አደራጁ ስምዎን፣ የመታወቂያ ደረጃዎንና ስንት ዕቁብ እንደጨረሱ ያያል።';

  @override
  String get applyMessage => 'ለአደራጁ ማስታወሻ';

  @override
  String get optional => 'አማራጭ';

  @override
  String get applySent => 'ጥያቄው ተልኳል። አደራጁ ይመልሳል።';

  @override
  String get orderJoin => 'አባላት በተቀላቀሉበት ቅደም ተከተል';

  @override
  String get orderMine => 'አደራጁ ቅደም ተከተሉን ይወስናል';

  @override
  String get orderAgreed => 'በአባላቱ ስምምነት';

  @override
  String get collectTurn => 'በቀጥታ ተራው ለደረሰው ይከፈላል';

  @override
  String get collectOrganizer => 'በአደራጁ ይሰበሰባል';

  @override
  String get shortWait => 'ሁሉም እስኪከፍል ድረስ ገንዘቡ ይጠብቃል';

  @override
  String get shortPart => 'አባላት ከተስማሙ የተሰበሰበው ይከፈላል';

  @override
  String get shortCover => 'ጉድለቱን አደራጁ ይሸፍናል';

  @override
  String get guideDisputesTitle => 'ችግሮች በፍትሐዊነት ይታያሉ';

  @override
  String get guideDisputesBody => 'ክፍያ፣ ገንዘብ ወይም ዕቁብ ላይ ችግር ከተፈጠረ እዚህ ያሳውቁ። ቡድናችን እያንዳንዱን ጉዳይ ይመረምራል።';

  @override
  String get guideDisputesNewTitle => 'ችግር ያሳውቁ';

  @override
  String get guideDisputesNewBody => 'የሆነውን ይግለጹና እንደ ኤስኤምኤስ ወይም ደረሰኝ ያለ ፎቶ ያያይዙ። እዚህ እንመልሳለን።';

  @override
  String get disputesTitle => 'ችግሮች';

  @override
  String get disputeNew => 'ችግር ያሳውቁ';

  @override
  String get disputesIntro => 'በክፍያ፣ በገንዘብ ወይም በዕቁብ ላይ ችግር አለ? ይንገሩን፤ እንመረምራለን።';

  @override
  String get disputesNone => 'ምንም ችግር አልተገለጸም';

  @override
  String get disputesNoneBody => 'ችግር ከተፈጠረ እዚህ ያሳውቁ።';

  @override
  String get disputeByYou => 'በእርስዎ የተገለጸ';

  @override
  String get disputeAboutYou => 'ስለ እርስዎ';

  @override
  String atLeastChars(int count) {
    return 'ቢያንስ $count ፊደላት ይጻፉ።';
  }

  @override
  String get disputeSent => 'ተልኳል። እዚህ እንመልሳለን።';

  @override
  String get disputeWhat => 'ስለ ምንድን ነው?';

  @override
  String get disputeWhichEkub => 'የትኛው ዕቁብ?';

  @override
  String get disputeNoEkub => 'ስለ አንድ ዕቁብ አይደለም';

  @override
  String get disputeTell => 'ምን ሆነ?';

  @override
  String get disputeTellHint => 'ቀኖች፣ መጠኖችና ስሞች በጣም ይረዱናል።';

  @override
  String get disputePhoto => 'ፎቶ';

  @override
  String get disputePhotoHint => 'እንደ የክፍያ ኤስኤምኤስ ወይም ደረሰኝ።';

  @override
  String get saving => 'በማስቀመጥ ላይ…';

  @override
  String get guideDisputeTalkTitle => 'ውይይቱ';

  @override
  String get guideDisputeTalkBody => 'የእርስዎ መልእክቶች በቀኝ፣ የእኛ በግራ ናቸው። ውሳኔያችን ከላይ በአረንጓዴ ይታያል።';

  @override
  String get guideDisputeActTitle => 'ይጨምሩበት';

  @override
  String get guideDisputeActBody => 'ጉዳዩ እስኪዘጋ ድረስ በማንኛውም ጊዜ መልእክት ይጻፉ ወይም ፋይል ያያይዙ።';

  @override
  String disputeAnswerBy(String date) {
    return 'እስከ $date ለመመለስ እንሞክራለን';
  }

  @override
  String get disputeDecision => 'ውሳኔያችን';

  @override
  String get you => 'እርስዎ';

  @override
  String get otherSide => 'ዲጂታል ዕቁብ';

  @override
  String get disputeFiles => 'ፋይሎች';

  @override
  String get fileYours => 'በእርስዎ የታከለ';

  @override
  String get fileTheirs => 'በሌሎች የታከለ';

  @override
  String get disputeWrite => 'ይጻፉ';

  @override
  String get disputeAddFile => 'ፋይል ያያይዙ';

  @override
  String get disputeWithdraw => 'አንሳ';

  @override
  String get message => 'መልእክት';

  @override
  String get sent => 'ተልኳል።';

  @override
  String get disputeWithdrawHint => 'ጉዳዩን እንዘጋለን፤ መመርመርም እናቆማለን። በኋላ ዳግም ማሳወቅ ይችላሉ።';

  @override
  String get fileWhat => 'ይህ ፋይል ምንድን ነው?';

  @override
  String get disputeAddToCase => 'ወደ ጉዳዩ ጨምር';

  @override
  String get confirmedPlace => 'ቦታዎ ተረጋግጧል።';

  @override
  String get activateHint => 'የመጀመሪያው ዙር ይጀምራል፤ አባላት መክፈል ይችላሉ። ደንቦቹ ያለ ድምጽ መቀየር አይችሉም።';

  @override
  String get activated => 'ዕቁቡ ተጀምሯል።';

  @override
  String get actionOpen => 'ለመቀላቀል ክፈት';

  @override
  String get openHint => 'የሚጋብዟቸው አባላት ከዚያ መቀላቀል ይችላሉ። እስኪጀመር ድረስ ደንቦቹን መቀየር ይችላሉ።';

  @override
  String get submitHint => 'ሌሎች እንዲያገኙትና ለመቀላቀል እንዲጠይቁ ይዘረዘራል።';

  @override
  String get submitted => 'ተጠናቋል። አባላት አሁን መቀላቀል ይችላሉ።';

  @override
  String get left => 'ከዕቁቡ ወጥተዋል።';

  @override
  String get cancelHint => 'ዕቁቡ ለሁሉም ያበቃል። አባላት ምክንያቱ ይነገራቸዋል።';

  @override
  String get reason => 'ምክንያት';

  @override
  String get cancelled => 'ዕቁቡ ተሰርዟል።';

  @override
  String get announceHint => 'እያንዳንዱ አባል በመልእክቶቹ ይደርሰዋል።';

  @override
  String get invitationReady => 'ግብዣው ዝግጁ ነው';

  @override
  String get invitationShare => 'ይህን ኮድ ወይም ማስፈንጠሪያ ለሚጋብዟቸው ሰዎች ይላኩ።';

  @override
  String get copied => 'ተቀድቷል።';

  @override
  String get copy => 'ቅዳ';

  @override
  String get inviteCode => 'የሚጋራ ኮድ';

  @override
  String get inviteCodeBody => 'ኮዱ ያለው ማንኛውም ሰው እስከመረጡት ቁጥር ድረስ መቀላቀል ይችላል።';

  @override
  String get invitePhone => 'አንድ ሰው በስልክ';

  @override
  String get invitePhoneBody => 'ይህ ቁጥር ያለው ሰው ብቻ ሊጠቀምበት ይችላል። ኤስኤምኤስ ይደርሰዋል።';

  @override
  String get inviteCreate => 'ግብዣ ፍጠር';

  @override
  String get actionPositions => 'የክፍያ ቅደም ተከተል ያስቀምጡ';

  @override
  String get positionsJoinHint => 'አባላት በተቀላቀሉበት ቅደም ተከተል ተራ ይሰጣቸዋል።';

  @override
  String get positionsJoin => 'የመቀላቀል ቅደም ተከተሉን ተጠቀም';

  @override
  String get positionsSet => 'የክፍያ ቅደም ተከተል ተቀምጧል።';

  @override
  String get choose => 'ይምረጡ';

  @override
  String get positionsTwice => 'እያንዳንዱ ተራ ለአንድ አባል ብቻ ሊሰጥ ይችላል።';

  @override
  String get positionsSave => 'ቅደም ተከተሉን አስቀምጥ';

  @override
  String get proposeNothing => 'ቢያንስ አንድ እሴት ይቀይሩ።';

  @override
  String get proposeSent => 'ሐሳቡ ተልኳል። አባላት አሁን ድምጽ መስጠት ይችላሉ።';

  @override
  String get actionProposeRule => 'የደንብ ለውጥ ያቅርቡ';

  @override
  String get proposeHint => 'ለውጡ የሚተገበረው በቂ አባላት ሲቀበሉት ብቻ ነው።';

  @override
  String get eachPays => 'እያንዳንዱ አባል የሚከፍለው';

  @override
  String get birr => 'ብር';

  @override
  String get extraTime => 'ተጨማሪ ጊዜ';

  @override
  String get hoursUnit => 'ሰዓት';

  @override
  String get potAfter => 'ገንዘቡ የሚከፈለው ከ';

  @override
  String get daysUnit => 'ቀናት';

  @override
  String get whoMustAgree => 'መስማማት ያለባቸው';

  @override
  String get consentAll => 'ሁሉም አባላት';

  @override
  String get consentMost => 'ከአባላት ሁለት ሦስተኛ';

  @override
  String get proposeSend => 'ለድምጽ ላክ';

  @override
  String roleChanged(String name, String role) {
    return '$name አሁን $role ነው።';
  }

  @override
  String removeMemberTitle(String name) {
    return '$name ይወገድ?';
  }

  @override
  String get removeMemberHint => 'ከዕቁቡ ይወጣሉ፤ በመልእክት ይነገራቸዋል።';

  @override
  String get removeMember => 'አስወግድ';

  @override
  String get memberRemoved => 'አባሉ ተወግዷል።';

  @override
  String requestAccepted(String name) {
    return '$name አሁን መቀላቀል ይችላል።';
  }

  @override
  String get declineRequest => 'ይህ ጥያቄ ውድቅ ይደረግ?';

  @override
  String get decline => 'ውድቅ አድርግ';

  @override
  String get requestDeclined => 'ጥያቄው ውድቅ ተደርጓል።';

  @override
  String get guideFormPotTitle => 'ሲደመር ይመልከቱ';

  @override
  String get guideFormPotBody => 'ሲመልሱ፣ ይህ በየዙሩ ያለውን ገንዘብና የመጀመሪያውና የመጨረሻው ዙር መቼ እንደሆኑ ያሳያል።';

  @override
  String get guideFormBasicsTitle => 'ዋና ጥያቄዎቹ';

  @override
  String get guideFormBasicsBody => 'ስም፣ እያንዳንዱ አባል የሚከፍለው፣ የአባላት ብዛትና በምን ያህል ጊዜ። ዋናው ይህ ነው።';

  @override
  String get guideFormMoreTitle => 'ተጨማሪ ማስተካከያዎች';

  @override
  String get guideFormMoreBody => 'የጊዜ ገደቦች፣ የመዘግየት ቅጣትና የክፍያ ቅደም ተከተል ለብዙ ዕቁቦች የሚስማሙ መልሶች አሏቸው። ለመቀየር ይህን ይክፈቱ።';

  @override
  String get guideFormAgreementTitle => 'ስምምነቱ';

  @override
  String get guideFormAgreementBody => 'ከመልሶችዎ ተጽፏል። እያንዳንዱ አባል ይህንኑ ጽሑፍ አንብቦ ይቀበላል። መቀየር ይችላሉ።';

  @override
  String get ekubEditTitle => 'ዕቁብ አስተካክል';

  @override
  String get ekubNewTitle => 'አዲስ ዕቁብ';

  @override
  String get errName => 'ቢያንስ 3 ፊደላት ያለው ስም ይስጡት።';

  @override
  String get errAmount => 'መጠኑን በብር ያስገቡ፤ ለምሳሌ 500።';

  @override
  String get errMembers => 'ከ2 እስከ 500 ያለ ቁጥር ያስገቡ።';

  @override
  String get errStartDate => 'ከነገ ጀምሮ ያለ ቀን ይምረጡ።';

  @override
  String get errTime => 'ሰዓት ይምረጡ።';

  @override
  String get errDailySameDay => 'ለዕለታዊ ዕቁብ ክፍያው በዚያው ቀን ነው።';

  @override
  String errDaysRange(String max) {
    return 'ከ0 እስከ $max ቀናት።';
  }

  @override
  String errRange(String min, String max) {
    return 'ከ$min እስከ $max።';
  }

  @override
  String get errPercent => 'ከ0 እስከ 100 ያለ መቶኛ።';

  @override
  String get errMinAge => 'ከ18 እስከ 100 ያለ ዕድሜ።';

  @override
  String get errAgreement => 'ሁሉም በአንድ ነገር እንዲስማሙ ቢያንስ 50 ፊደላት ይጻፉ።';

  @override
  String get errCheckFields => 'እባክዎ በቀይ የተመለከቱትን ይፈትሹ።';

  @override
  String get saved => 'ተቀምጧል።';

  @override
  String get ekubCreated => 'ዕቁብዎ ዝግጁ ነው። አሁን አባላትን ይጋብዙ።';

  @override
  String get errPlanLimit => 'ዕቅድዎ ይህን አይፈቅድም። በመገለጫዎ ትልቅ ዕቅድ ይምረጡ።';

  @override
  String get errOutOfRange => 'ይህ እሴት ከተፈቀደው ውጪ ነው።';

  @override
  String get errCheckThis => 'እባክዎ ይህን ይፈትሹ።';

  @override
  String get firstPaymentDue => 'የመጀመሪያ ክፍያ';

  @override
  String get lastRoundStarts => 'የመጨረሻው ዙር የሚጀምርበት';

  @override
  String get formBasics => 'መሠረታዊ';

  @override
  String get ekubName => 'ስም';

  @override
  String get ekubNameHint => 'ለምሳሌ «የመርካቶ ነጋዴዎች» ወይም «የቤተሰብ ዕቁብ»';

  @override
  String get ekubPurpose => 'ለምን እንደሆነ';

  @override
  String get whoCanFind => 'ማን መቀላቀል ይችላል';

  @override
  String get visPrivate => 'የምጋብዛቸው ብቻ';

  @override
  String get visPrivateBody => 'አባላት በግብዣ ኮድዎ ይቀላቀላሉ።';

  @override
  String get visPublic => 'ማንም መጠየቅ ይችላል';

  @override
  String get visPublicBody => 'በ«ዕቁብ ይፈልጉ» ይዘረዘራል። እያንዳንዱን ጥያቄ ይቀበላሉ። ሙሉ የመታወቂያ ማረጋገጫ ያስፈልጋል።';

  @override
  String get formMoney => 'ገንዘብና ጊዜ';

  @override
  String get memberCount => 'አባላት';

  @override
  String get memberCountHint => 'የዙሮቹም ብዛት ነው';

  @override
  String get firstRoundStarts => 'የመጀመሪያው ዙር የሚጀምርበት';

  @override
  String get payBefore => 'ከዚህ ሰዓት በፊት ይክፈሉ';

  @override
  String get whoCollects => 'ገንዘቡ የሚሄድበት';

  @override
  String get collectTurnBody => 'አባላት ተራው ለደረሰው ሰው ይከፍላሉ። ገንዘቡን ማንም አይይዝም።';

  @override
  String get collectOrganizerBody => 'አባላት ለእርስዎ ይከፍላሉ፤ እርስዎ ገንዘቡን ያስረክባሉ።';

  @override
  String get formMore => 'ተጨማሪ ማስተካከያዎች';

  @override
  String get formMoreHint => 'የጊዜ ገደቦች፣ የመዘግየት ቅጣት፣ የክፍያ ቅደም ተከተል';

  @override
  String get daysToPay => 'ለመክፈል ቀናት';

  @override
  String get unpaidAfter => 'እንዳልተከፈለ የሚቆጠረው ከ';

  @override
  String get orderJoinBody => 'ቀድሞ የተቀላቀለ ቀድሞ ይወስዳል።';

  @override
  String get orderMineBody => 'በየትኛው ዙር ማን እንደሚወስድ ይመርጣሉ።';

  @override
  String get orderAgreedBody => 'አባላት ቅደም ተከተሉን በጋራ ይስማማሉ።';

  @override
  String get ifUnpaid => 'አንድ ሰው ካልከፈለ';

  @override
  String get shortWaitBody => 'ገንዘቡ የሚከፈለው ሁሉም ሲከፍል ብቻ ነው። በጣም አስተማማኝ።';

  @override
  String get shortPartBody => 'አባላት ከተስማሙ ተቀባዩ የተሰበሰበውን ይወስዳል።';

  @override
  String get shortCoverBody => 'የጎደለውን ይከፍላሉ፤ በኋላ ይሰበስባሉ።';

  @override
  String get feeNone => 'የለም';

  @override
  String get feeFixed => 'ቋሚ';

  @override
  String get feePercent => 'መቶኛ';

  @override
  String get feeAmount => 'የመዘግየት ቅጣት';

  @override
  String get levelBasic => 'መሠረታዊ ማረጋገጫ';

  @override
  String get levelFull => 'ሙሉ ማረጋገጫ';

  @override
  String get minAge => 'ዝቅተኛ ዕድሜ';

  @override
  String get yearsUnit => 'ዓመት';

  @override
  String get approveEach => 'እያንዳንዱን አባል ከመቀላቀሉ በፊት አጸድቃለሁ';

  @override
  String get whatAppDoes => 'መተግበሪያው የሚሠራው';

  @override
  String get modeTracking => 'መዝገብ ይይዛል';

  @override
  String get modeTrackingBody => 'ገንዘቡ እንደተለመደው በመካከላችሁ ይንቀሳቀሳል። መተግበሪያው ማን እንደከፈለና ማን እንደወሰደ ይመዘግባል።';

  @override
  String get modeCollect => 'ይሰበስባል ይከፍላልም';

  @override
  String get modeCollectBody => 'አባላት በመተግበሪያው ይከፍላሉ፤ ገንዘቡ ወደ ተቀባዩ ሂሳብ ይላካል።';

  @override
  String get agreementEmpty => 'መጠኑንና አባላቱን ይሙሉ፤ ስምምነቱ ይጻፍልዎታል።';

  @override
  String get agreementOwn => 'ይህን እርስዎ ራስዎ ጽፈውታል።';

  @override
  String get agreementAuto => 'ከመልሶችዎ ተጽፏል። ሲቀይሯቸው ይታደሳል።';

  @override
  String get agreementRewrite => 'ከመልሶቼ እንደገና ጻፈው';

  @override
  String get rulesLocked => 'ዕቁቡ ስለተጀመረ እነዚህ ደንቦች የሚቀየሩት በአባላት ድምጽ ብቻ ነው።';

  @override
  String get couldNotSave => 'ማስቀመጥ አልተቻለም';

  @override
  String get ekubCreateHint => 'ዕቁቡ እስኪጀመር ድረስ ሁሉንም መቀየር ይችላሉ።';

  @override
  String get guideEkubPotTitle => 'የዕቁብ ገንዘቡ';

  @override
  String get guideEkubPotBody =>
      'አንድ አባል በየዙሩ የሚወስደው ገንዘብ። ሳጥኖቹ ዙሮቹ ናቸው፤ ምልክት ያላቸው ተከፍለዋል፣ ነጩ የአሁኑ ነው፣ የተከበበው የእርስዎ ተራ ነው።';

  @override
  String get guideEkubActionsTitle => 'ቀጣዩ እርምጃዎ';

  @override
  String get guideEkubActionsBody => 'የሚጠብቅዎ ነገር ሲኖር፣ ለምሳሌ ቦታዎን ማረጋገጥ ወይም አባላትን መጋበዝ፣ ቁልፉ እዚህ ይታያል።';

  @override
  String get guideEkubTabsTitle => 'ስለዚህ ዕቁብ ሁሉም ነገር';

  @override
  String get guideEkubTabsBody => 'በዙሮች፣ በክፍያዎችዎ፣ በአባላት፣ በማስታወቂያዎችና ሁሉም በተስማሙበት ደንብ መካከል ያንሸራቱ።';

  @override
  String get guideEkubMoreTitle => 'ተጨማሪ';

  @override
  String get guideEkubMoreBody => 'ማስተካከል፣ የክፍያ ቅደም ተከተል፣ ማስታወቂያዎች፣ መውጣትና ችግር ማሳወቅ በዚህ ዝርዝር ውስጥ ናቸው።';

  @override
  String get actionEdit => 'ዝርዝር አስተካክል';

  @override
  String get organizerTools => 'ሪፖርቶችና ያልከፈሉ';

  @override
  String get more => 'ተጨማሪ';

  @override
  String get confirmNeeded => 'ስምምነቱን ያንብቡና ቦታዎን ያረጋግጡ።';

  @override
  String get roundsNone => 'እስካሁን ዙር የለም';

  @override
  String get roundsNoneBody => 'ዕቁቡ ሲጀመር ዙሮች ይታያሉ።';

  @override
  String get myPayments => 'ክፍያዎቼ';

  @override
  String get payoutsTitle => 'የተከፈሉ ገንዘቦች';

  @override
  String get memberNotConfirmed => 'ገና አላረጋገጠም';

  @override
  String get makeMember => 'አባል አድርግ';

  @override
  String get makeAdmin => 'ረዳት አድርግ';

  @override
  String get joinRequests => 'የመቀላቀል ጥያቄዎች';

  @override
  String get joinRequestsNone => 'የሚጠብቅ ጥያቄ የለም።';

  @override
  String ekubsFinished(int count) {
    return '$count ዕቁቦች ጨርሷል';
  }

  @override
  String get accept => 'ተቀበል';

  @override
  String get invitationsOpen => 'ክፍት ግብዣዎች';

  @override
  String get invitationCodeLabel => 'ኮድ';

  @override
  String invitationUses(String used, String max) {
    return 'ከ$max $used ጥቅም ላይ ውሏል';
  }

  @override
  String expiresOn(String date) {
    return '$date ያበቃል';
  }

  @override
  String get invitationRevoked => 'ግብዣው ተነስቷል።';

  @override
  String get withdraw => 'አንሳ';

  @override
  String get announcementsNone => 'እስካሁን ማስታወቂያ የለም።';

  @override
  String get ruleChanges => 'የቀረቡ ለውጦች';

  @override
  String get ruleChanged => 'ለውጥ';

  @override
  String get votes => 'ድምጾች';

  @override
  String votesTally(String accepted, String rejected, String eligible) {
    return '$accepted አዎ · $rejected አይ · ከ$eligible';
  }

  @override
  String get expiresAt => 'ድምጽ የሚያበቃው';

  @override
  String get yourVote => 'ድምጽዎ';

  @override
  String get voteSaved => 'ድምጽዎ ተቀምጧል።';

  @override
  String get guideEkubsStartTitle => 'ለመጀመር ሦስት መንገዶች';

  @override
  String get guideEkubsStartBody => 'የራስዎን ዕቁብ ይፍጠሩ፣ በግብዣ ኮድ ይቀላቀሉ፣ ወይም ለመቀላቀል የሚጠይቁት ክፍት ዕቁብ ይፈልጉ።';

  @override
  String get guideEkubsListTitle => 'ዕቁቦችዎ';

  @override
  String get guideEkubsListBody => 'እያንዳንዱ ሁኔታውን፣ አባላቱንና እያንዳንዱ አባል የሚከፍለውን ያሳያል።';

  @override
  String get ekubCreate => 'ፍጠር';

  @override
  String get joinShort => 'ተቀላቀል';

  @override
  String get organizeLockedBody => 'ዕቁብ ለመፍጠር መጀመሪያ መታወቂያዎን ያረጋግጡ። ጥቂት ደቂቃዎች ብቻ ይወስዳል።';

  @override
  String get ekubsNone => 'እስካሁን ዕቁብ የለም';

  @override
  String get ekubsNoneBody => 'አንድ ይፍጠሩ፣ በኮድ ይቀላቀሉ ወይም ለመቀላቀል የሚጠይቁት ይፈልጉ።';

  @override
  String get guideRoundTitle => 'ይህ ዙር';

  @override
  String get guideRoundBody => 'ገንዘቡን ማን እንደሚወስድ፣ ምን ያህል እንደተሰበሰበና የመጨረሻው ቀን።';

  @override
  String get guideRoundPaidTitle => 'ማን ከፍሏል';

  @override
  String get guideRoundPaidBody => 'ምልክት ማለት ተከፍሏል፤ ቀይ ማለት ዘግይቷል።';

  @override
  String potGoesTo(String name) {
    return 'ገንዘቡ ለ$name ይሰጣል';
  }

  @override
  String collectedOf(String amount) {
    return 'ከ$amount ተሰብስቧል';
  }

  @override
  String paidCount(String paid, String total) {
    return 'ከ$total $paid ከፍለዋል';
  }

  @override
  String get payoutRequest => 'ገንዘቡን ክፈል';

  @override
  String get whoPaid => 'ማን ከፍሏል';

  @override
  String paidOn(String date) {
    return '$date ተከፍሏል';
  }

  @override
  String get lateWord => 'ዘግይቷል';

  @override
  String get notYet => 'ገና';

  @override
  String get handedOverHow => 'እንዴት ተሰጠ?';

  @override
  String get handedOverHint => 'ተቀባዩ እንደደረሰው እንዲያረጋግጥ ይጠየቃል።';

  @override
  String get payoutRequestSend => 'ክፍያውን መዝግብ';

  @override
  String get guideHomeWelcomeTitle => 'እንኳን ወደ ዲጂታል ዕቁብ በደህና መጡ';

  @override
  String get guideHomeWelcomeBody => 'ይህ አጭር ጉብኝት ዙሪያውን ያሳይዎታል። መዝለል ይችላሉ፤ በፈለጉ ጊዜ በ ? ቁልፍ ዳግም ይክፈቱት።';

  @override
  String get guideHomePayTitle => 'አሁን የሚከፈለው';

  @override
  String get guideHomePayBody => 'ቀጣዩ ክፍያዎ ከመጠኑና ከማብቂያ ቀኑ ጋር በቢጫ እዚህ ይታያል። ለመክፈል \"ክፈል\"ን ይጫኑ።';

  @override
  String get guideHomeEkubsTitle => 'ዕቁቦችዎ';

  @override
  String get guideHomeEkubsBody => 'የሚሳተፉባቸው ዕቁቦች ሁሉ። ዙሮቹን፣ አባላቱንና ተራው የማን እንደሆነ ለማየት አንዱን ይጫኑ።';

  @override
  String get guideHomeNavTitle => 'በመተግበሪያው ይንቀሳቀሱ';

  @override
  String get guideHomeNavBody => 'ከታች ያለውን አሞሌ ይጠቀሙ፦ መነሻ፣ ዕቁቦችዎ፣ መልእክቶችዎና መገለጫዎ።';

  @override
  String get guideInboxTitle => 'መልእክቶችዎ';

  @override
  String get guideInboxBody => 'ማስታወሻዎች፣ ደረሰኞችና ከዕቁቦችዎ የሚመጡ ዜናዎች እዚህ ይደርሳሉ።';

  @override
  String get guideInboxReadTitle => 'ዝርዝሩን ያጽዱ';

  @override
  String get guideInboxReadBody => 'ካዩት በኋላ ሁሉንም እንደተነበበ ምልክት ያድርጉ።';

  @override
  String get guideJoinCodeTitle => 'ግብዣዎ';

  @override
  String get guideJoinCodeBody => 'አደራጁ የላከልዎትን ኮድ ይጻፉ ወይም ማስፈንጠሪያውን ይለጥፉ። ከዚያ \"ቅድመ እይታ\"ን ይጫኑ።';

  @override
  String get guideJoinReadTitle => 'ከመቀላቀልዎ በፊት ያንብቡ';

  @override
  String get guideJoinReadBody => 'መጠኑን፣ ገንዘቡንና ስምምነቱን ያያሉ። መቀላቀል እንደሚታየው መቀበል ማለት ነው።';

  @override
  String get joinAgreeHint => 'በመቀላቀልዎ ከላይ ያሉትን ደንቦችና ስምምነት ይቀበላሉ።';

  @override
  String get guideOrgTitle => 'የሚያደራጁት እያንዳንዱ ዕቁብ';

  @override
  String get guideOrgBody => 'በዚህ ዙር ምን ያህል እንደገባና የሚጠብቅዎ ነገር፦ የዘገዩ ክፍያዎች፣ የመቀላቀል ጥያቄዎች፣ ክፍያዎች።';

  @override
  String get guideOrgNewTitle => 'ሌላ ይጀምሩ';

  @override
  String get guideOrgNewBody => 'አዲስ ዕቁብ እዚህ ይፍጠሩ። በአንድ ጊዜ ስንት ማካሄድ እንደሚችሉ ዕቅድዎ ይወስናል።';

  @override
  String get orgNone => 'እስካሁን የሚያደራጁት ዕቁብ የለም';

  @override
  String get orgNoneBody => 'አንድ ይፍጠሩና አብረዋቸው የሚቆጥቡትን ይጋብዙ።';

  @override
  String needsLate(int count) {
    return '$count የዘገዩ ክፍያዎች';
  }

  @override
  String needsRequests(int count) {
    return '$count የመቀላቀል ጥያቄዎች';
  }

  @override
  String needsPayouts(int count) {
    return '$count የሚጸድቁ ክፍያዎች';
  }

  @override
  String needsDisputes(int count) {
    return '$count ክፍት ችግሮች';
  }

  @override
  String get noRoundRunning => 'የሚካሄድ ዙር የለም';

  @override
  String get nothingNeedsYou => 'የሚጠብቅዎ ነገር የለም';

  @override
  String get guideOwesTitle => 'ገና ያልከፈሉ';

  @override
  String get guideOwesBody => 'ገና የሚከፍሉ አባላት፣ የዘገዩት ቀድመው።';

  @override
  String get guideReportsTitle => 'ሪፖርቶች';

  @override
  String get guideReportsBody => 'የክፍያዎች፣ የዙሮች ወይም የአባላት ሰንጠረዥ በጥቂት ሰከንዶች ይዘጋጃል።';

  @override
  String get whoOwes => 'ገና ያልከፈሉ';

  @override
  String get nobodyOwes => 'ሁሉም ከፍለዋል።';

  @override
  String daysLate(int count) {
    return '$count ቀን ዘግይቷል';
  }

  @override
  String get saysPaid => 'ከፍያለሁ ብሏል';

  @override
  String get reportsTitle => 'ሪፖርቶች';

  @override
  String get whatHappened => 'የሆነው';

  @override
  String get evApplicationApproved => 'የመቀላቀል ጥያቄ ተቀባይነት አገኘ';

  @override
  String get evApplicationRejected => 'የመቀላቀል ጥያቄ ውድቅ ተደረገ';

  @override
  String get evApplicationSubmitted => 'አዲስ የመቀላቀል ጥያቄ';

  @override
  String get evContributionConfirmed => 'ክፍያ ተረጋገጠ';

  @override
  String get evPaymentStarted => 'ክፍያ ተጀመረ';

  @override
  String get evRecordedOffPlatform => 'ክፍያ በእጅ ተመዘገበ';

  @override
  String get evActivated => 'ዕቁቡ ተጀመረ';

  @override
  String get evAnnouncement => 'ማስታወቂያ ተለጠፈ';

  @override
  String get evCreated => 'ዕቁቡ ተፈጠረ';

  @override
  String get evPositions => 'የክፍያ ቅደም ተከተል ተቀመጠ';

  @override
  String get evRuleApplied => 'የደንብ ለውጥ ተተገበረ';

  @override
  String get evRuleProposed => 'የደንብ ለውጥ ቀረበ';

  @override
  String get evSubmitted => 'ለመቀላቀል ተከፈተ';

  @override
  String get evUpdated => 'ዝርዝሮች ተቀየሩ';

  @override
  String get evInvitationAccepted => 'ግብዣ ጥቅም ላይ ዋለ';

  @override
  String get evInvitationCreated => 'ግብዣ ተፈጠረ';

  @override
  String get evInvitationRevoked => 'ግብዣ ተነሳ';

  @override
  String get evMemberConfirmed => 'አባል አረጋገጠ';

  @override
  String get evMemberLeft => 'አባል ወጣ';

  @override
  String get evMemberRemoved => 'አባል ተወገደ';

  @override
  String get evRoleChanged => 'ሚና ተቀየረ';

  @override
  String get evDefaulted => 'አባል ሳይከፍል ቀረ';

  @override
  String get reportsHint => 'በኤክሴል ወይም በጉግል ሺትስ የሚከፈት የሰንጠረዥ ፋይል።';

  @override
  String get reportPayments => 'ክፍያዎች';

  @override
  String get reportRounds => 'ዙሮች';

  @override
  String get reportMembers => 'አባላት';

  @override
  String get reportCreate => 'ሪፖርት አዘጋጅ';

  @override
  String get reportReady => 'ሪፖርቱ ዝግጁ ነው';

  @override
  String get reportReadyHint => 'የማውረጃ ማስፈንጠሪያው ለአጭር ጊዜ ይሠራል።';

  @override
  String get reportFailed => 'ሪፖርቱ ሊዘጋጅ አልቻለም። ዳግም ይሞክሩ።';

  @override
  String get reportMaking => 'ሪፖርቱን በማዘጋጀት ላይ…';

  @override
  String get reportDownload => 'አውርድ';

  @override
  String get guidePayoutTitle => 'የዚህ ዙር ገንዘብ';

  @override
  String get guidePayoutBody => 'ምን ያህል እንደሚከፈልና ለማን።';

  @override
  String get guidePayoutConfirmTitle => 'ደርሷል?';

  @override
  String get guidePayoutConfirmBody => 'ገንዘቡ የእርስዎ ከሆነ ሲደርስዎ ወይም እንዳልደረሰ ይንገሩን። ሁለቱም መልስ ይጠብቅዎታል።';

  @override
  String get approvals => 'ማጽደቂያዎች';

  @override
  String payoutAttemptFailed(String number) {
    return 'የመላክ ሙከራ $number አልተሳካም።';
  }

  @override
  String get payoutCancel => 'ይህን ክፍያ ሰርዝ';

  @override
  String get payoutCancelHint => 'ጥያቄው ይነሳል። በኋላ ዳግም ማቅረብ ይችላሉ።';

  @override
  String get guideDetailsNameTitle => 'ስምዎ በመታወቂያዎ እንዳለው';

  @override
  String get guideDetailsNameBody => 'የመታወቂያ ማረጋገጫው እነዚህን ዝርዝሮች ከሰነድዎ ጋር ያነጻጽራል፤ በትክክል ይጻፏቸው።';

  @override
  String get guideDetailsPhoneTitle => 'ስልክ ቁጥርዎ';

  @override
  String get guideDetailsPhoneBody => 'እዚህ ይቀይሩት። አዲሱ ቁጥር መጀመሪያ ኮድ በኤስኤምኤስ ይደርሰዋል።';

  @override
  String get guideDetailsCloseTitle => 'መለያዎን መዝጋት';

  @override
  String get guideDetailsCloseBody => 'መለያዎ ከተወሰነ የጥበቃ ጊዜ በኋላ ይሰረዛል። እስከዚያ ድረስ ማቆየት ይችላሉ።';

  @override
  String get detailsTitle => 'ዝርዝሮችዎ';

  @override
  String get detailsNameTitle => 'ስምዎ';

  @override
  String get detailsNameHint => 'በመታወቂያዎ ላይ እንዳለው ይጻፉት።';

  @override
  String get givenName => 'ስም';

  @override
  String get nameNeeded => 'እባክዎ ይህን ያስገቡ።';

  @override
  String get fatherName => 'የአባት ስም';

  @override
  String get grandfatherName => 'የአያት ስም';

  @override
  String get displayName => 'ሌሎች የሚያዩት ስም';

  @override
  String get displayNameHint => 'ለምሳሌ «አበበ ከ.»። ስምዎን ለመጠቀም ባዶ ይተዉት።';

  @override
  String get birthDate => 'የትውልድ ቀን';

  @override
  String get notSet => 'አልተሞላም';

  @override
  String get addressTitle => 'አድራሻ';

  @override
  String get addrRegion => 'ክልል';

  @override
  String get addrCity => 'ከተማ';

  @override
  String get addrSubCity => 'ክፍለ ከተማ';

  @override
  String get addrWoreda => 'ወረዳ';

  @override
  String get addrKebele => 'ቀበሌ';

  @override
  String get change => 'ቀይር';

  @override
  String get phoneChanged => 'ስልክ ቁጥርዎ ተቀይሯል።';

  @override
  String get phoneChangeTitle => 'ስልክ ቁጥር ይቀይሩ';

  @override
  String get phoneChangeHint => 'ወደ አዲሱ ቁጥር ኮድ እንልካለን። ከዚያ በኋላ በእሱ ይገባሉ።';

  @override
  String get newPhone => 'አዲስ ስልክ ቁጥር';

  @override
  String closeScheduled(String date) {
    return 'መለያዎ $date ይዘጋል።';
  }

  @override
  String get closeKeepHint => 'ሐሳብዎን ቀይረዋል? መለያዎን ያቆዩ፤ ምንም አይጠፋም።';

  @override
  String get closeKept => 'መለያዎ ክፍት ይቆያል።';

  @override
  String get closeKeep => 'መለያዬን አቆይ';

  @override
  String get closeAccount => 'መለያዬን ዝጋ';

  @override
  String get closeAccountHint => 'መጀመሪያ ከሁሉም ዕቁቦችዎ መውጣት አለብዎት።';

  @override
  String get closeAccountConfirm => 'መለያዎ ከጥበቃ ጊዜ በኋላ ይዘጋል። እስከዚያ ድረስ ማቆየት ይችላሉ።';

  @override
  String get guidePrefsTitle => 'እንዴት እንደምናገኝዎ ይምረጡ';

  @override
  String get guidePrefsBody => 'ለእያንዳንዱ የመልእክት ዓይነት የመተግበሪያ ማሳወቂያና ኤስኤምኤስ ያብሩ ወይም ያጥፉ።';

  @override
  String get guidePrefsLockedTitle => 'አንዳንዶቹ ሁልጊዜ ይደርሳሉ';

  @override
  String get guidePrefsLockedBody => 'መቆለፊያ ያላቸው መልእክቶች መለያዎንና ገንዘብዎን ይጠብቃሉ፤ ስለዚህ ሊጠፉ አይችሉም።';

  @override
  String get prefsTitle => 'ማሳወቂያዎች';

  @override
  String get prefsLockedNote => 'መቆለፊያ ያላቸው መልእክቶች መለያዎንና ገንዘብዎን ስለሚጠብቁ ሁልጊዜ ይደርሳሉ።';

  @override
  String get channelPush => 'መተግበሪያ';

  @override
  String get channelSms => 'ኤስኤምኤስ';

  @override
  String get channelInbox => 'መልእክቶች';

  @override
  String get catSecurity => 'ደህንነት';

  @override
  String get catSecurityBody => 'መግቢያዎች፣ የፒንና የስልክ ለውጦች';

  @override
  String get catPayment => 'ክፍያዎች';

  @override
  String get catPaymentBody => 'ደረሰኞችና ለእርስዎ የተከፈሉ ገንዘቦች';

  @override
  String get catRound => 'ማስታወሻዎች';

  @override
  String get catRoundBody => 'ክፍያ ሲደርስ ወይም ሲዘገይ';

  @override
  String get catGroup => 'ዕቁቦችዎ';

  @override
  String get catGroupBody => 'ማስታወቂያዎች፣ አባላትና ድምጾች';

  @override
  String get catNews => 'ዜናና ቅናሾች';

  @override
  String get catNewsBody => 'አልፎ አልፎ፣ ከዲጂታል ዕቁብ';

  @override
  String get guideAccountsListTitle => 'ገንዘብዎ የሚላክበት';

  @override
  String get guideAccountsListBody => 'የኪስ ቦርሳዎችዎና የባንክ ሂሳቦችዎ፣ እያንዳንዱ ከአርማው ጋር። ኮከብ ያለው ገንዘብዎን ይቀበላል።';

  @override
  String get guideAccountsAddTitle => 'አንድ ይጨምሩ';

  @override
  String get guideAccountsAddBody => 'ቴሌብር፣ ሲቢኢ ብር፣ ኤም-ፔሳ ወይም ባንክዎን በአርማው ይምረጡ፤ ከዚያ ቁጥሩን ያስገቡ።';

  @override
  String get guideAccountsNameTitle => 'ስሙ መመሳሰል አለበት';

  @override
  String get guideAccountsNameBody => 'ገንዘቡ ለእርስዎ ብቻ እንዲደርስ በሂሳቡ ላይ ያለው ስም ከመታወቂያዎ ጋር መመሳሰሉን እናረጋግጣለን።';

  @override
  String get accountAdd => 'ሂሳብ ያክሉ';

  @override
  String get accountsIntro => 'ተራዎ ሲደርስ ገንዘብዎን የምንልክበት።';

  @override
  String get accountsEmpty => 'እስካሁን ሂሳብ የለም';

  @override
  String get accountsEmptyBody => 'ገንዘብዎን ለመቀበል ቴሌብር፣ ሲቢኢ ብር፣ ኤም-ፔሳ ወይም የባንክ ሂሳብ ያክሉ።';

  @override
  String get accountDefault => 'ገንዘብዎን ይቀበላል';

  @override
  String get accountCooling => 'በቅርቡ ይሠራል';

  @override
  String get accountRemove => 'ሂሳቡን አስወግድ';

  @override
  String get accountNameMatched => 'ስሙ ተረጋግጧል';

  @override
  String get accountNameMismatch => 'ስሙ ከመታወቂያዎ ጋር አይመሳሰልም';

  @override
  String get accountNameChecking => 'ስሙን በማረጋገጥ ላይ';

  @override
  String get accountRemoveHint => 'ከዚህ በኋላ ገንዘብ ወደዚህ አይላክም።';

  @override
  String get accountRemoved => 'ሂሳቡ ተወግዷል።';

  @override
  String get accountPickProvider => 'ገንዘቡ የሚሄድበትን ይምረጡ።';

  @override
  String get accountCbeForWallet => 'ይህ የንግድ ባንክ ሂሳብ ቁጥር ይመስላል። ሲቢኢ ብር ስልክ ቁጥርዎን ይጠቀማል፤ ለባንክ ሂሳብ የኢትዮጵያ ንግድ ባንክን ይምረጡ።';

  @override
  String get accountPhoneForBank => 'ይህ ስልክ ቁጥር ይመስላል። የባንክ ሂሳብ ቁጥሩን ያስገቡ ወይም የኪስ ቦርሳ ይምረጡ።';

  @override
  String get accountBankNumber => 'የሂሳብ ቁጥሩን ያስገቡ፤ ከ8 እስከ 20 አሃዝ።';

  @override
  String get accountWalletPhone => 'የኪስ ቦርሳውን ስልክ ቁጥር ያስገቡ፤ ለምሳሌ 0911 234 567።';

  @override
  String get accountHolderInvalid => 'በሂሳቡ ላይ ያለውን ስም ያስገቡ።';

  @override
  String get accountDuplicate => 'ይህን ሂሳብ አስቀድመው አክለዋል።';

  @override
  String get accountWallets => 'የሞባይል ኪስ ቦርሳዎች';

  @override
  String get accountBanks => 'ባንኮች';

  @override
  String get accountNumberLabel => 'የሂሳብ ቁጥር';

  @override
  String get accountWalletLabel => 'የኪስ ቦርሳ ስልክ ቁጥር';

  @override
  String get accountHolderLabel => 'በሂሳቡ ላይ ያለው ስም';

  @override
  String get accountHolderHint => 'የኪስ ቦርሳው ወይም ባንኩ እንደሚያሳየው';

  @override
  String get accountMakeDefault => 'ገንዘቤን ወደዚህ ላክ';

  @override
  String get accountSave => 'ሂሳብ አክል';

  @override
  String get guideProfileIdTitle => 'እርስዎና የመታወቂያ ማረጋገጫዎ';

  @override
  String get guideProfileIdBody => 'ከስምዎ በታች ያለው መለያ የመታወቂያ ማረጋገጫዎን ያሳያል። መታወቂያዎን ለመላክ ይጫኑት።';

  @override
  String get guideProfileMoneyTitle => 'መለያዎ';

  @override
  String get guideProfileMoneyBody => 'ዝርዝሮችዎ፣ ገንዘብዎ የሚላክበት፣ ክፍያዎችዎ፣ መልእክቶችና ደህንነት።';

  @override
  String get guideProfileHelpTitle => 'እገዛና ምክሮች';

  @override
  String get guideProfileHelpBody => 'ችግር ያሳውቁ፣ እነዚህን ምክሮች ያብሩ ወይም ያጥፉ፣ ቋንቋ ይቀይሩ።';

  @override
  String get addYourName => 'ስምዎን ያክሉ';

  @override
  String get verifyFullCta => 'ማንኛውንም ዕቁብ ለመቀላቀል ሙሉ ማረጋገጫ ያግኙ';

  @override
  String get verifyCta => 'ዕቁብ ለመቀላቀልና ለመፍጠር መታወቂያዎን ያረጋግጡ';

  @override
  String get groupAccount => 'መለያ';

  @override
  String get kycTitle => 'የመታወቂያ ማረጋገጫ';

  @override
  String get groupOrganise => 'ያደራጁ';

  @override
  String get planTitle => 'ዕቅድዎ';

  @override
  String get organizeLocked => 'ዕቁብ ለማደራጀት መታወቂያዎን ያረጋግጡ';

  @override
  String get groupHelp => 'እገዛ';

  @override
  String get tipsOn => 'ምክሮችን አሳይ';

  @override
  String get tipsOnBody => 'እያንዳንዱን ገጽ ለመጀመሪያ ጊዜ ሲከፍቱ አጭር ጉብኝት';

  @override
  String get liteMode => 'ቀላል ሁነታ';

  @override
  String get liteModeBody => 'ያነሰ ዳታ ይጠቀማል፦ አጭር ዝርዝሮች፣ ቀላል ፎቶዎች፣ እንቅስቃሴና አርማ የለም';

  @override
  String get tipsReset => 'ሁሉንም ምክሮች ዳግም አሳይ';

  @override
  String get tipsResetDone => 'ምክሮቹ በእያንዳንዱ ገጽ ዳግም ይታያሉ።';

  @override
  String get signOutEverywhereHint => 'ይህንን ጨምሮ ከሁሉም ስልኮችና አሳሾች ይወጣሉ።';

  @override
  String get guideSecurityTitle => 'የገቡባቸው ቦታዎች';

  @override
  String get guideSecurityBody => 'ወደ መለያዎ የገቡ ስልኮችና አሳሾች ሁሉ። የማያውቁትን ያቋርጡ።';

  @override
  String get guideSecurityDevicesTitle => 'የታመኑ መሣሪያዎች';

  @override
  String get guideSecurityDevicesBody => 'ለመግባት የኤስኤምኤስ ኮድ የማያስፈልጋቸው ስልኮች። የማይጠቀሙበትን ይርሱት።';

  @override
  String get guidePlanTitle => 'ዕቅድዎ';

  @override
  String get guidePlanBody => 'በአንድ ጊዜ ስንት ዕቁብ ማካሄድ እንደሚችሉና እያንዳንዱ ስንት አባል ሊኖረው እንደሚችል።';

  @override
  String get guidePlansTitle => 'ተጨማሪ ይፈልጋሉ?';

  @override
  String get guidePlansBody => 'ትልቅ ዕቅድ ይምረጡና በኪስ ቦርሳዎ ይክፈሉ።';

  @override
  String get planYours => 'ዕቅድዎ';

  @override
  String planAllows(String groups, String members) {
    return 'በአንድ ጊዜ እስከ $groups ዕቁቦች፣ እያንዳንዳቸው $members አባላት';
  }

  @override
  String planEnds(String date) {
    return '$date ያበቃል';
  }

  @override
  String planRenews(String date) {
    return '$date ይታደሳል';
  }

  @override
  String get planCancel => 'ዕቅዱን ሰርዝ';

  @override
  String get plansTitle => 'ዕቅዶች';

  @override
  String get plansNone => 'አሁን የሚገኝ ዕቅድ የለም።';

  @override
  String get invoicesTitle => 'ደረሰኞች';

  @override
  String invoicePaid(String date) {
    return '$date ተከፍሏል';
  }

  @override
  String invoiceDue(String date) {
    return 'እስከ $date';
  }

  @override
  String get planCancelHint => 'ዕቅድዎ እስከከፈሉበት ጊዜ መጨረሻ ይቆያል።';

  @override
  String get perMonth => 'በወር';

  @override
  String get perQuarter => 'በየ3 ወሩ';

  @override
  String get perYear => 'በዓመት';

  @override
  String get planCurrent => 'የአሁኑ ዕቅድ';

  @override
  String planChoose(String name) {
    return '$name ምረጥ';
  }

  @override
  String get paymentStartedTitle => 'ክፍያው ተጀምሯል';

  @override
  String get guideKycLevelTitle => 'ደረጃዎ';

  @override
  String get guideKycLevelBody => 'መሠረታዊው ማረጋገጫ የግል ዕቁቦችን ለመቀላቀልና ለማደራጀት ያስችላል፤ ሙሉው ማረጋገጫ ሁሉንም ዓይነት ዕቁብ ይከፍታል።';

  @override
  String get guideKycPhotoTitle => 'የመታወቂያዎን ፎቶ ይላኩ';

  @override
  String get guideKycPhotoBody => 'በጥሩ ብርሃን፣ ተዘርግቶ፣ አራቱም ጠርዞች እንዲታዩ ያንሱት። ለሙሉ ማረጋገጫ የፊትዎን ፎቶ ይጨምሩ።';

  @override
  String get guideKycWaitTitle => 'ከዚያ እናረጋግጣለን';

  @override
  String get guideKycWaitBody => 'አብዛኛውን ጊዜ በአንድ ቀን ውስጥ። ሲጠናቀቅ መልእክት እንልክልዎታለን።';

  @override
  String get kycYourLevel => 'ደረጃዎ';

  @override
  String get kycFullAllows => 'ሁሉንም ዓይነት ዕቁብ መቀላቀልና ማደራጀት ይችላሉ።';

  @override
  String get kycBasicAllows => 'የግል ዕቁቦችን መቀላቀልና ማደራጀት ይችላሉ። ሙሉ ማረጋገጫው ክፍት ዕቁቦችንም ይከፍታል።';

  @override
  String get kycPhoneAllows => 'የተረጋገጠው ስልክዎ ብቻ ነው። ዕቁብ ለመቀላቀል መታወቂያዎን ይላኩ።';

  @override
  String get kycWaitingTitle => 'መታወቂያዎን እያረጋገጥን ነው';

  @override
  String get kycWaitingBody => 'አብዛኛውን ጊዜ በአንድ ቀን ውስጥ። ሲጠናቀቅ መልእክት እንልክልዎታለን።';

  @override
  String get kycRejectedTitle => 'መታወቂያዎን መቀበል አልቻልንም';

  @override
  String get kycInfoTitle => 'ትንሽ ተጨማሪ ያስፈልገናል';

  @override
  String get kycRejectedBody => 'ከታች ያለውን ማስታወሻ ያንብቡና ዳግም ይላኩ።';

  @override
  String get kycHistory => 'የቀደሙ ማረጋገጫዎች';

  @override
  String get kycSent => 'ተልኳል። እናሳውቅዎታለን።';

  @override
  String get kycSendTitle => 'መታወቂያዎን ይላኩ';

  @override
  String get kycWhichDoc => 'የትኛው ሰነድ?';

  @override
  String get kycDocNumber => 'የሰነድ ቁጥር';

  @override
  String get kycIdPhoto => 'የመታወቂያዎ ፎቶ';

  @override
  String get kycIdPhotoHint => 'ተዘርግቶ፣ በጥሩ ብርሃን፣ አራቱም ጠርዞች እየታዩ።';

  @override
  String get kycSelfie => 'የፊትዎ ፎቶ';

  @override
  String get kycSelfieHint => 'ካሜራውን ይመልከቱ፤ ኮፍያ ወይም የፀሐይ መነጽር አይጠቀሙ።';

  @override
  String get kycSubmit => 'ለማረጋገጫ ላክ';

  @override
  String get kycMissingBoth => 'የመታወቂያዎንና የፊትዎን ፎቶ ያክሉ።';

  @override
  String get kycMissing => 'የመታወቂያዎን ፎቶ ያክሉ።';

  @override
  String get photoUnavailable => 'ካሜራው ወይም ፎቶዎቹ ሊከፈቱ አልቻሉም። የመተግበሪያውን ፈቃዶች ይፈትሹ።';

  @override
  String get uploadPreparing => 'በማዘጋጀት ላይ…';

  @override
  String get uploadSending => 'በመላክ ላይ…';

  @override
  String get uploadChecking => 'ፋይሉን በማረጋገጥ ላይ…';

  @override
  String get uploadReady => 'ዝግጁ';

  @override
  String get photoTake => 'ፎቶ አንሳ';

  @override
  String get photoRetake => 'ዳግም አንሳ';

  @override
  String get photoChoose => 'ከማዕከለ ስዕላት';

  @override
  String guideStep(String number, String total) {
    return '$number ከ $total';
  }

  @override
  String get guideClose => 'ዝጋ';

  @override
  String get guideSkip => 'ዝለል';

  @override
  String get guideBack => 'ተመለስ';

  @override
  String get guideDone => 'ገባኝ';

  @override
  String get guideNext => 'ቀጣይ';

  @override
  String get guideTurnOff => 'ምክሮችን ዳግም አታሳይ';

  @override
  String get guideHelp => 'ይህ ገጽ እንዴት ይሠራል';

  @override
  String get linkFailed => 'ማስፈንጠሪያው ሊከፈት አልቻለም።';

  @override
  String get uploadType => 'ፎቶ (JPG ወይም PNG) ወይም PDF ይጠቀሙ።';

  @override
  String get uploadSize => 'ፋይሉ በጣም ትልቅ ነው። ገደቡ 10 ሜባ ነው።';

  @override
  String get uploadTransfer => 'መላክ አልተሳካም። ግንኙነትዎን ይፈትሹና ዳግም ይሞክሩ።';

  @override
  String get uploadSlow => 'ማረጋገጫው ረጅም ጊዜ እየወሰደ ነው። ከአንድ ደቂቃ በኋላ ዳግም ይሞክሩ።';

  @override
  String get uploadRejected => 'ይህ ፋይል ተቀባይነት አላገኘም። ሌላ ይሞክሩ።';

  @override
  String get levelPhone => 'ስልክ ተረጋግጧል';

  @override
  String get docFayda => 'ፋይዳ ብሔራዊ መታወቂያ';

  @override
  String get docKebele => 'የቀበሌ መታወቂያ';

  @override
  String get docPassport => 'ፓስፖርት';

  @override
  String get docDriving => 'መንጃ ፈቃድ';

  @override
  String get docSelfie => 'የፊት ፎቶ';

  @override
  String get freqDaily => 'ዕለታዊ';

  @override
  String get freqWeekly => 'ሳምንታዊ';

  @override
  String get freqBiweekly => 'በየ2 ሳምንቱ';

  @override
  String get freqMonthly => 'ወርሃዊ';

  @override
  String get roleOrganizer => 'አደራጅ';

  @override
  String get roleAdmin => 'ረዳት';

  @override
  String get roleMember => 'አባል';

  @override
  String get topicNotRecorded => 'ክፍያዬ አይታይም';

  @override
  String get topicAmount => 'የተሳሳተ መጠን';

  @override
  String get topicPayout => 'ገንዘቤ አልደረሰኝም';

  @override
  String get topicUnauthorised => 'ያልፈጸምኩት ክፍያ';

  @override
  String get topicOrganizer => 'ከአደራጁ ጋር ችግር';

  @override
  String get topicMemberDefault => 'አንድ አባል አይከፍልም';

  @override
  String get topicRefund => 'ገንዘቤ እንዲመለስ እፈልጋለሁ';

  @override
  String get topicAccess => 'ወደ መለያዬ መግባት አልችልም';

  @override
  String get topicOther => 'ሌላ ነገር';

  @override
  String get methodOther => 'በሌላ መንገድ';

  @override
  String deckPosition(String n, String total) {
    return '$total ውስጥ $nኛ';
  }

  @override
  String get deckPrevious => 'ያለፈው ዕቁብ';

  @override
  String get deckNext => 'ቀጣዩ ዕቁብ';

  @override
  String get deckMore => 'ተጨማሪ ለማየት ይንኩ';

  @override
  String get deckLess => 'ያነሰ አሳይ';

  @override
  String get deckSwipe => 'ሌሎች ዕቁቦችን ለማየት ያንሸራትቱ';

  @override
  String get deckFeatured => 'ተመራጭ';

  @override
  String get deckOpen => 'ዝርዝሩን ይመልከቱ';

  @override
  String deckOrganizerDone(String count) {
    return 'የጨረሳቸው ዕቁቦች፦ $count';
  }

  @override
  String deckGoal(String name) {
    return 'የሚቆጠብለት፦ $name';
  }

  @override
  String get deckMembers => 'እስካሁን ያሉ አባላት';

  @override
  String get denyWhyTitle => 'ለምን አልደረሰዎትም?';

  @override
  String get denyWhyHint => 'ከፋዩ ይህን ያያል፤ ዝውውሩን እንዲያረጋግጥ ወይም ቅሬታ እንዲያቀርብ።';

  @override
  String get payToTitle => 'አባላት የሚከፍሉዎት የት ነው';

  @override
  String get payToHint => 'አባላት ሲከፍሉ ይህን ሂሳብ ያያሉ። ከተቀባይ ሂሳቦችዎ አንዱን ይምረጡ።';

  @override
  String get payToNone => 'ዝግጁ ተቀባይ ሂሳብ የለዎትም። መጀመሪያ ይጨምሩ፤ ከአጭር የጥበቃ ጊዜ በኋላ መጠቀም ይቻላል።';

  @override
  String get payToAdd => 'ተቀባይ ሂሳብ ይጨምሩ';

  @override
  String payToNow(String account) {
    return 'አሁን፦ $account። ለመቀየር ሌላ ይምረጡ።';
  }

  @override
  String get errPayTo => 'አባላት የሚከፍሉበትን ሂሳብ ይምረጡ።';

  @override
  String get kycIdFront => 'የመታወቂያው ፊት';

  @override
  String get kycIdBack => 'የመታወቂያው ጀርባ';

  @override
  String get kycIdBackHint => 'ካርዱን ይገልብጡ። ሙሉው በፎቶው ውስጥ ይሁን፣ ምንም አይሸፈን።';

  @override
  String get kycFaceStraight => 'ፊትዎ፣ ቀጥ ብለው ሲመለከቱ';

  @override
  String get kycFaceLeft => 'ፊትዎ፣ ወደ ግራ ዞሮ';

  @override
  String get kycFaceRight => 'ፊትዎ፣ ወደ ቀኝ ዞሮ';

  @override
  String get kycFaceTurnHint => 'ሦስት ፎቶዎች አሁን እርስዎ መሆንዎን ያሳያሉ። ጥሩ ብርሃን፣ ኮፍያ ወይም ጥቁር መነጽር አይኑር።';

  @override
  String get kycFanLabel => 'የፋይዳ ቁጥር (FAN)';

  @override
  String get kycFanHint => 'በፋይዳ ካርድዎ ላይ የታተሙት 16 አሃዞች።';

  @override
  String get errFan => 'FAN 16 አሃዞች አሉት።';

  @override
  String get kycMissingFull => 'ለመላክ ሁሉንም ፎቶዎች እና ቁጥሩን ያስገቡ።';

  @override
  String get signTitle => 'ስምምነቱን ይፈርሙ';

  @override
  String get signHint => 'በወረቀት ላይ እንደሚፈርሙት በጣትዎ ይፈርሙ። ከዚያ እርስዎ መሆንዎን ለማረጋገጥ ወደ ስልክዎ ኮድ እንልካለን።';

  @override
  String get signCodeHint => 'ወደ ስልክዎ የላክነውን ባለ 6 አሃዝ ኮድ ያስገቡ። መፈረም በዚህ እቁብ ውስጥ ያለዎትን ቦታ ያረጋግጣል።';

  @override
  String get signPadEmpty => 'ባዶ የፊርማ ሳጥን';

  @override
  String get signPadDone => 'ፊርማዎ';

  @override
  String get signLine => 'በሳጥኑ ውስጥ ይፈርሙ';

  @override
  String get clear => 'አጥፋ';

  @override
  String get signSendCode => 'ኮዱን ላክልኝ';

  @override
  String get signCodeLabel => 'ከአጭር መልእክቱ የመጣ ኮድ';

  @override
  String get signSubmit => 'ፈርመህ ቦታዬን አረጋግጥ';

  @override
  String get signResend => 'ኮዱን እንደገና ላክ';

  @override
  String signResendIn(String seconds) {
    return 'በ$seconds ሰከንድ ውስጥ እንደገና ላክ';
  }

  @override
  String get signDone => 'ተፈርሟል። ቦታዎ ተረጋግጧል።';

  @override
  String get signRequired => 'ይህ እቁብ ቦታዎን ለማረጋገጥ ፊርማዎን ይጠይቃል።';

  @override
  String get signInstead => 'በምትኩ ስምምነቱን ይፈርሙ';

  @override
  String get signedCopies => 'የተፈረሙ ስምምነቶች';

  @override
  String signedOn(String date) {
    return 'በ$date ተፈርሟል · ለPDF ይንኩ';
  }

  @override
  String get signedCopyPending => 'የተፈረመው ቅጂ እየተዘጋጀ ነው';

  @override
  String get certTitle => 'የቁጠባ ሰርተፊኬት';

  @override
  String get certIntro =>
      'የእቁብ ታሪክዎ PDF፣ ማንም ሰው እውነተኛ መሆኑን ለማረጋገጥ የሚቃኘው QR ኮድ ያለው። ባንኮችና የአነስተኛ ፋይናንስ ተቋማት ሊጠቀሙበት ይችላሉ።';

  @override
  String get certNone => 'እስካሁን ሰርተፊኬት የለም';

  @override
  String get certMake => 'ሰርተፊኬቴን አዘጋጅ';

  @override
  String get certMakeNew => 'በዛሬው ታሪክ አዲስ አዘጋጅ';

  @override
  String get certMade => 'ሰርተፊኬትዎ ዝግጁ ነው።';

  @override
  String certTotals(String ekubs, String paid, String received) {
    return '$ekubs እቁቦች · የተከፈለ $paid · የተቀበሉት $received';
  }

  @override
  String certWithdrawnOn(String date) {
    return '$date ተሰርዟል';
  }

  @override
  String get certPdf => 'PDF';

  @override
  String get certCopyLink => 'የማረጋገጫ ማስፈንጠሪያውን ቅዳ';

  @override
  String get certLinkCopied => 'ማስፈንጠሪያው ተቀድቷል';

  @override
  String get certWithdraw => 'ሰርዝ';

  @override
  String get certWithdrawTitle => 'ይህን ሰርተፊኬት ይሰርዙ?';

  @override
  String get certWithdrawBody => 'የሚቃኘው ሁሉ መሰረዙን ያያል። በማንኛውም ጊዜ አዲስ ማዘጋጀት ይችላሉ።';

  @override
  String get certWithdrawn => 'ሰርተፊኬቱ ተሰርዟል።';

  @override
  String get helpTitle => 'ዘመድን ያግዙ';

  @override
  String get helpIntro => 'የራሳቸው መለያ ላላቸው ወላጅ ወይም ዘመድ እቁብ ይክፈሉ እና ይከታተሉ። ወደ ስልካቸው በምንልከው ኮድ ይስማማሉ።';

  @override
  String get helpBackFirst => 'የሚያግዙትን ለመቀየር ወደ ራስዎ መለያ ይመለሱ።';

  @override
  String get helpPeopleIHelp => 'የማግዛቸው ሰዎች';

  @override
  String get helpNobody => 'እስካሁን ማንም የለም';

  @override
  String get helpAdd => 'አዲስ ሰው ያግዙ';

  @override
  String get helpHelpedBy => 'የሚያግዙኝ ሰዎች';

  @override
  String get helpWaiting => 'ኮዳቸውን በመጠበቅ ላይ';

  @override
  String get helpStop => 'ማገዝ አቁም';

  @override
  String helpStopBody(String name) {
    return 'ከዚህ በኋላ የ$nameን እቁቦች ማየትም ሆነ መክፈል አይችሉም።';
  }

  @override
  String helpActFor(String name) {
    return 'ለ$name ይስሩ';
  }

  @override
  String get helpRemove => 'አስወግድ';

  @override
  String get helpTheirCode => 'የእነሱ ኮድ';

  @override
  String get helpPhone => 'የስልክ ቁጥራቸው';

  @override
  String get helpPhoneHint => 'አስቀድመው የዲጂታል እቁብ መለያ ሊኖራቸው ይገባል።';

  @override
  String get helpTheyAre => 'እነሱ';

  @override
  String get helpSendCode => 'ኮድ ላክላቸው';

  @override
  String get helpCodeHint => 'ወደ ስልካቸው ባለ 6 አሃዝ ኮድ ልከናል። እንዲያግዟቸው ከተስማሙ ብቻ ኮዱን ይጠይቋቸው።';

  @override
  String get helpConfirmed => 'ተጠናቋል። አሁን ለእነሱ መስራት ይችላሉ።';

  @override
  String helpActing(String name) {
    return '$nameን እያገዙ ነው';
  }

  @override
  String get helpBack => 'የእኔ መለያ';

  @override
  String get relParent => 'እናቴ ወይም አባቴ';

  @override
  String get relChild => 'ልጄ';

  @override
  String get relSpouse => 'ባለቤቴ';

  @override
  String get relSibling => 'ወንድሜ ወይም እህቴ';

  @override
  String get relRelative => 'ሌላ ዘመድ';

  @override
  String get relOther => 'የማግዘው ሌላ ሰው';

  @override
  String get shareTelegram => 'ቴሌግራም';

  @override
  String get shareEkub => 'ይህን እቁብ ያጋሩ';

  @override
  String shareEkubText(String name) {
    return 'በዲጂታል እቁብ ላይ \"$name\" እቁብን ይቀላቀሉ';
  }

  @override
  String get shareEkubHint => 'እቁባቸው ሲጀምር ለሪፈራል ሽልማትዎ ይቆጠራል።';

  @override
  String get qrLabel => 'ማስፈንጠሪያው በQR ኮድ';

  @override
  String get inviteLink => 'ማስፈንጠሪያ';

  @override
  String get inviteLinkBody => 'በቴሌግራም ይላኩት ወይም የQR ኮዱን ያሳዩ። ያለው ማንኛውም ሰው ለመቀላቀል መጠየቅ ይችላል።';

  @override
  String get refTitle => 'ጓደኞችን ይጋብዙ';

  @override
  String get refIntro => 'ዲጂታል እቁብን ወይም የህዝብ እቁብን ያጋሩ። ያመጧቸው ሰዎች መቆጠብ ሲጀምሩ ለአደራጅ እቅድዎ ክሬዲት ያገኛሉ።';

  @override
  String get refShareText => 'በዲጂታል እቁብ በእቁብ አብረው ይቆጥቡ';

  @override
  String get refQrLabel => 'የግብዣ ማስፈንጠሪያዎ በQR ኮድ';

  @override
  String refCode(String code) {
    return 'የእርስዎ ኮድ፦ $code';
  }

  @override
  String get refJoined => 'በእርስዎ በኩል የተቀላቀሉ';

  @override
  String get refStarted => 'እቁባቸው የጀመረ';

  @override
  String get refCredit => 'የሚጠቀሙበት ክሬዲት';

  @override
  String get refPaused => 'ሽልማቶች ለጊዜው ቆመዋል። የሚያመጧቸው ሰዎች አሁንም ይቆጠራሉ።';

  @override
  String refRule(String count, String amount) {
    return 'እቁባቸው ለሚጀምር ለእያንዳንዱ $count ሰው ከአደራጅ እቅድዎ $amount ቅናሽ ያገኛሉ።';
  }

  @override
  String refToNext(String count) {
    return 'እስከሚቀጥለው $count ተጨማሪ።';
  }

  @override
  String get refCredits => 'የተገኘ ክሬዲት';

  @override
  String refLeft(String amount) {
    return '$amount ቀርቷል';
  }

  @override
  String get goalAsk => 'ለአንድ ነገር እየቆጠቡ ነው?';

  @override
  String get goalAskHint => 'ግብ ያክሉ፦ አባላት ምን ያህል እንደቆጠቡና ምን ያህል እንደቀረ ያያሉ።';

  @override
  String get goalWhat => 'ለምን';

  @override
  String get goalWhatHint => 'የመስከረም ትምህርት ቤት ክፍያ';

  @override
  String get goalTarget => 'ግብ መጠን';

  @override
  String get errGoalName => 'ለምን እንደሆነ ቢያንስ በ3 ፊደላት ይግለጹ';

  @override
  String goalSavingFor(String name) {
    return 'ለ$name እየቆጠቡ';
  }

  @override
  String goalPercent(String percent) {
    return 'ከግቡ $percent% ተቆጥቧል';
  }

  @override
  String get goalSaved => 'የተቆጠበ';

  @override
  String get goalLeft => 'የቀረ';

  @override
  String get goalReached => 'ደርሷል';

  @override
  String get goalMine => 'የራስዎ ግብ።';

  @override
  String get goalGroup => 'አደራጁ ለሁሉም ያስቀመጠው ግብ።';

  @override
  String get goalPotShort => 'አንድ ዙር ከግቡ ያነሰ ነው፦ ለመድረስ ከዚህ እቁብ በላይ ያስፈልጋል።';

  @override
  String get goalSetMine => 'የራሴን ግብ አስቀምጥ';

  @override
  String get goalChange => 'ግቤን ቀይር';

  @override
  String get goalSave => 'ግቤን አስቀምጥ';

  @override
  String get goalRemove => 'ግቤን አስወግድ';

  @override
  String stateLinePaid(String n) {
    return '$n ከፍለዋል';
  }

  @override
  String stateLineChecking(String n) {
    return '$n በማረጋገጥ ላይ';
  }

  @override
  String stateLineLate(String n) {
    return '$n ዘግይተዋል';
  }

  @override
  String stateLineDue(String n) {
    return '$n ይቀራሉ';
  }

  @override
  String get stateChecking => 'በማረጋገጥ ላይ';

  @override
  String get stateExcused => 'ነፃ ተደርጓል';

  @override
  String get trustedPayer => 'ታማኝ ከፋይ';

  @override
  String get trustNew => 'አዲስ';

  @override
  String get trustExcellent => 'በሰዓቱ ይከፍላል';

  @override
  String get trustGood => 'ብዙ ጊዜ በሰዓቱ';

  @override
  String get trustFair => 'አንዳንዴ ይዘገያል';

  @override
  String get trustLow => 'ብዙ ጊዜ ይዘገያል';

  @override
  String trustRecord(String onTime, String late, String missed) {
    return '$onTime በሰዓቱ፣ $late ዘግይቶ፣ $missed ያልተከፈለ';
  }

  @override
  String get payingRecord => 'የክፍያ ታሪክ';

  @override
  String get drawTitle => 'ዕጣው';

  @override
  String get drawIntro => 'ማን በየትኛው ዙር ዕቁቡን እንደሚወስድ በግልጽ በዕጣ ይወሰናል።';

  @override
  String drawHeld(String date) {
    return 'ዕጣው የወጣው $date።';
  }

  @override
  String get drawCheck => 'ራስዎ ያረጋግጡ';

  @override
  String get drawSeed => 'መነሻ ቁጥር';

  @override
  String get drawReady => 'ሁሉም ገብተው አረጋግጠዋል። አሁን ዕጣውን ያውጡ፤ ከወጣ በኋላ ቅደም ተከተሉ አይቀየርም።';

  @override
  String get drawHold => 'ዕጣውን አውጣ';

  @override
  String get drawHoldConfirm => 'ዕጣውን አሁን ያውጡ? ከዚያ በኋላ ቅደም ተከተሉ አይቀየርም።';

  @override
  String get drawWaiting => 'ሁሉም ቦታ ሲሞላና ሁሉም አባል ሲያረጋግጥ አደራጁ ዕጣውን ያወጣል።';

  @override
  String get swapsTitle => 'ተራ መለዋወጥ';

  @override
  String get swapsIntro => 'ዕቁቡን ቀድመው ይፈልጋሉ? ቀደም ያለ ተራ ያለውን አባል ይጠይቁ። ከተስማሙ አደራጁ ያጸድቃል።';

  @override
  String get swapAsk => 'ቀደም ያለ ተራ ጠይቅ';

  @override
  String swapAsks(String requester, String rPos, String counterpart, String cPos) {
    return '$requester (ተራ $rPos) $counterpartን (ተራ $cPos) ይጠይቃል';
  }

  @override
  String get swapAwaitingMember => 'መልስ በመጠበቅ ላይ';

  @override
  String get swapAwaitingApproval => 'ማጽደቅ በመጠበቅ ላይ';

  @override
  String get swapApproved => 'ተራዎች ተለዋውጠዋል';

  @override
  String get swapDeclined => 'ተቀባይነት አላገኘም';

  @override
  String get swapRejected => 'አልጸደቀም';

  @override
  String get swapCancelled => 'ተሰርዟል';

  @override
  String get swapExpired => 'ጊዜው አልፏል';

  @override
  String swapUntil(String date) {
    return 'እስከ $date';
  }

  @override
  String get swapAgree => 'ለመለዋወጥ እስማማለሁ';

  @override
  String get swapKeep => 'አይ፣ ተራዬን አቆያለሁ';

  @override
  String get swapWithdraw => 'ጥያቄዬን አንሳ';

  @override
  String get swapApprove => 'አጽድቅ';

  @override
  String get swapReject => 'አታጽድቅ';

  @override
  String get swapRejectWhy => 'ለምን? ሁለቱም አባላት ይህን ያያሉ።';

  @override
  String get swapWho => 'የማንን ተራ ይፈልጋሉ';

  @override
  String swapTurnOf(String n, String name) {
    return 'ተራ $n፦ $name';
  }

  @override
  String get swapNote => 'ለእነሱ መልእክት (አማራጭ)';

  @override
  String get swapSend => 'ጠይቃቸው';

  @override
  String get swapEarlier => 'ቀደም ያሉ ጥያቄዎች';

  @override
  String get swapFirst => 'የመጀመሪያው ተራ የእርስዎ ነው።';

  @override
  String get swapNoGroupState => 'ተራ መለዋወጥ የሚቻለው ዕቁቡ ከመጀመሩ በፊት ወይም እየሄደ እያለ ብቻ ነው።';

  @override
  String get swapNoTurnYet => 'መጀመሪያ ሁለታችሁም ተራ ሊኖራችሁ ይገባል።';

  @override
  String get swapOnlyEarlier => 'መጠየቅ የሚችሉት ከእርስዎ ቀደም ያለ ተራ ብቻ ነው።';

  @override
  String get swapTurnsChanged => 'ይህ ከተጠየቀ በኋላ ተራዎቹ ተቀይረዋል። እንደገና ይጠይቁ።';

  @override
  String get swapPayoutStarted => 'ከእነዚህ ዕቁቦች አንዱ ቀድሞ እየተከፈለ ነው።';

  @override
  String get swapSameMember => 'ሌላ አባል ይምረጡ።';

  @override
  String transferSendExactly(String amount) {
    return 'በትክክል $amount ከእነዚህ ሂሳቦች ወደ አንዱ ይላኩ፦';
  }

  @override
  String get transferWhen => 'የላኩበት ጊዜ';

  @override
  String get transferReference => 'የግብይት መለያ ቁጥር';

  @override
  String get transferReferenceHint => 'ከኤስኤምኤሱ ወይም ከደረሰኙ';

  @override
  String get transferScreenshot => 'ወይም የዝውውሩን ስክሪንሾት ያያይዙ';

  @override
  String get transferScreenshotAdded => 'ስክሪንሾቱ ተያይዟል';

  @override
  String get transferOneIsEnough => 'የግብይት መለያው ወይም ስክሪንሾቱ፤ አንዱ ይበቃል።';

  @override
  String get transferSentIt => 'ልኬዋለሁ';

  @override
  String get transferThanks =>
      'እናመሰግናለን። ዝውውሮችን ከሂሳብ መግለጫችን ጋር እናረጋግጣለን፤ ብዙ ጊዜ በአንድ የሥራ ቀን ውስጥ። ሲረጋገጥ መልእክት እንልክልዎታለን።';

  @override
  String get transferNotOpen => 'በዝውውር መክፈል ገና አልተከፈተም። ቆይተው ይሞክሩ።';

  @override
  String get transferTitle => 'በባንክ ዝውውር ይክፈሉ';

  @override
  String get transferInstead => 'በምትኩ በባንክ ዝውውር ይክፈሉ';

  @override
  String get transferPaidBy => 'በዝውውር ከፍያለሁ';

  @override
  String get transferMine => 'የእርስዎ ዝውውሮች';

  @override
  String get transferChecking => 'በማረጋገጥ ላይ';

  @override
  String get transferReceived => 'ደርሷል';

  @override
  String get transferNotAccepted => 'ተቀባይነት አላገኘም';

  @override
  String transferSentOn(String date) {
    return 'የተላከው $date';
  }

  @override
  String get transferForPlan => 'ዕቅድ';

  @override
  String get transferForFeatured => 'ተለይቶ የሚታይ';

  @override
  String get transferProofRequired => 'ከኤስኤምኤሱ ወይም ከደረሰኙ የግብይት መለያውን፣ ወይም የዝውውሩን ስክሪንሾት ያክሉ።';

  @override
  String get transferAmountMismatch => 'መጠኑ ልክ የሚከፈለው መሆን አለበት።';

  @override
  String get transferIdUsed => 'ይህ የግብይት መለያ ለሌላ ክፍያ ተጠቅሞበታል።';

  @override
  String get transferShotUsed => 'ይህ ስክሪንሾት ለሌላ ክፍያ ተጠቅሞበታል።';

  @override
  String get transferAlreadyChecking => 'ለዚህ የተላከ ዝውውር አሁን እያረጋገጥን ነው። መልሳችንን ይጠብቁ።';

  @override
  String get transferChooseAccount => 'የላኩበት ሂሳብ';

  @override
  String get featuredTitle => 'በ«ዕቁብ ይፈልጉ» ውስጥ መጀመሪያ ይታይ';

  @override
  String featuredIntro(String perDay) {
    return 'ብዙ ሰዎች መጀመሪያ ያዩታል። በቀን $perDay፣ በባንክ ወይም በዋሌት ዝውውር ይከፈላል።';
  }

  @override
  String get featuredDays => 'ለስንት ቀናት';

  @override
  String featuredTotal(String amount) {
    return 'ጠቅላላ፦ $amount';
  }

  @override
  String get featuredContinue => 'ወደ ክፍያ ይቀጥሉ';

  @override
  String featuredActive(String date) {
    return 'እስከ $date በ«ዕቁብ ይፈልጉ» ውስጥ መጀመሪያ ይታያል።';
  }

  @override
  String featuredWaiting(String days, String amount) {
    return '$days ቀናት በ$amount፣ ዝውውርዎን በመጠበቅ ላይ።';
  }

  @override
  String featuredChecking(String days, String amount) {
    return 'ለ$days ቀናት የላኩትን $amount እያረጋገጥን ነው። ሲረጋገጥ ይጀምራል።';
  }

  @override
  String featuredRefused(String reason) {
    return 'የመጨረሻው ዝውውርዎ ተቀባይነት አላገኘም፦ $reason';
  }

  @override
  String get featuredMenu => 'መጀመሪያ እንዲታይ';

  @override
  String get orderDraw => 'በግልጽ በዕጣ';

  @override
  String get collectCompany => 'በዲጂታል ዕቁብ የሚመራ፦ አባላት ለዲጂታል ዕቁብ ይከፍላሉ፣ እሱም በየዙሩ ይከፍላል';

  @override
  String get feesTitle => 'ዲጂታል ዕቁብ የሚያስከፍለው';

  @override
  String get feeService => 'የአገልግሎት ክፍያ፣ ከእያንዳንዱ ክፍያ';

  @override
  String get feeGuarantee => 'የዋስትና ፈንድ፣ መክፈል ያቆሙ አባላትን ይሸፍናል';

  @override
  String get feeLateShare => 'ከመዘግየት ቅጣት ድርሻ';

  @override
  String feeOnRound(String amount) {
    return 'በአንድ ሙሉ ዙር $amount';
  }

  @override
  String feeExample(String pot, String receive) {
    return 'አንድ ሙሉ ዙር፦ $pot ዕቁብ፤ ተራው የደረሰው አባል $receive ይቀበላል።';
  }

  @override
  String get orderDrawBody => 'ሁሉም ካረጋገጡ በኋላ ግልጽ ዕጣ። ማንም ሊያረጋግጠው ይችላል።';

  @override
  String get permAskTitle => 'ስልክዎን ያዘጋጁ';

  @override
  String get permAskBody => 'ዲጂታል ዕቁብ በእነዚህ በተሻለ ይሰራል። ማንኛውንም በኋላ በመገለጫ፣ ይህ ስልክ ውስጥ መቀየር ይችላሉ።';

  @override
  String get permNotifications => 'ማሳወቂያዎች';

  @override
  String get permNotificationsWhy => 'ከእያንዳንዱ የመክፈያ ቀን በፊት፣ በዕለቱ፣ እና እቁብ ሊያበቃ ሲል ማስታወሻ።';

  @override
  String get permCamera => 'ካሜራ';

  @override
  String get permCameraWhy => 'ለመታወቂያ ማረጋገጫ መታወቂያዎንና ፊትዎን ፎቶ ለማንሳት።';

  @override
  String get permPhotos => 'ፎቶዎችና ፋይሎች';

  @override
  String get permPhotosWhy => 'የመታወቂያዎን ወይም የክፍያ ደረሰኝ ፎቶ ከስልክዎ ለመምረጥ።';

  @override
  String get permAllow => 'ፍቀድ';

  @override
  String get permLater => 'አሁን አይደለም';

  @override
  String get permPanelTitle => 'ይህ ስልክ';

  @override
  String get permOn => 'በርቷል';

  @override
  String get permOff => 'ጠፍቷል';

  @override
  String get permTurnOn => 'አብራ';

  @override
  String permBlockedTitle(String what) {
    return '$what ለዲጂታል ዕቁብ ጠፍቷል';
  }

  @override
  String get permBlockedBody => 'በስልክዎ ቅንብሮች ውስጥ ያብሩት፣ ከዚያ ይመለሱ። የቀረው መተግበሪያ ሁሉ ይሰራል።';

  @override
  String get permOpenSettings => 'ቅንብሮችን ክፈት';

  @override
  String get onboardCircleTag => 'ክበቡ';

  @override
  String get onboardRecordTag => 'መዝገቡ';

  @override
  String get onboardPotTag => 'ዕጣው';

  @override
  String get splashTagline => 'በአንድ ይቆጥቡ። በተራ ይቀበሉ።';

  @override
  String get homeEachRound => 'በየዙሩ';

  @override
  String get homeDueToday => 'ዛሬ ይከፈላል';

  @override
  String get homeDueTomorrow => 'ነገ ይከፈላል';

  @override
  String homeDueInDays(String days) {
    return 'በ$days ቀናት ውስጥ';
  }

  @override
  String homeMembersOf(String count, String max) {
    return '$count/$max አባላት';
  }

  @override
  String get homeAllClear => 'ሁሉም ተከፍሏል';

  @override
  String get photoCheckingSharp => 'ፎቶው ግልጽ መሆኑን እያረጋገጥን ነው…';

  @override
  String get photoBlurry => 'ፎቶው ደብዝዟል። ስልኩን ሳያንቀሳቅሱ፣ በቂ ብርሃን ባለበት እንደገና ያንሱ።';

  @override
  String get photoBlurryAccepted => 'አሁንም ትንሽ ደብዝዟል፣ ግን ይህንኑ እንጠቀማለን። ቡድናችን ያየዋል።';

  @override
  String get kycLiveTitle => 'የቀጥታ የፊት ማረጋገጫ';

  @override
  String get kycLiveBody => 'ጥቂት ቀላል እንቅስቃሴዎችን ሲያደርጉ ካሜራው ፊትዎን ይከተላል። ፎቶ ወይም ቪዲዮ ሳይሆን በእርግጥ እርስዎ መሆንዎን ያሳየናል።';

  @override
  String get kycLiveStart => 'የፊት ማረጋገጫውን ይጀምሩ';

  @override
  String get kycLiveDone => 'የፊት ማረጋገጫው ተጠናቋል';

  @override
  String get kycLiveAgain => 'እንደገና ያድርጉ';

  @override
  String get kycLiveExpired => 'የፊት ማረጋገጫው ጊዜው አልፏል። እባክዎ እንደገና ያድርጉት።';

  @override
  String get liveTitle => 'የቀጥታ የፊት ማረጋገጫ';

  @override
  String liveStep(String step, String total) {
    return '$step ከ $total';
  }

  @override
  String get liveStarting => 'ካሜራውን በማስጀመር ላይ…';

  @override
  String get liveSending => 'የፊት ማረጋገጫዎን በጥንቃቄ በመላክ ላይ…';

  @override
  String get liveStartFailed => 'የፊት ማረጋገጫው መጀመር አልቻለም። ኢንተርኔትዎን አረጋግጠው እንደገና ይሞክሩ።';

  @override
  String get liveCameraFailed => 'ካሜራው መጀመር አልቻለም። የሚጠቀሙበትን ሌሎች መተግበሪያዎች ዘግተው እንደገና ይሞክሩ።';

  @override
  String get liveSendFailed => 'የፊት ማረጋገጫዎ መላክ አልተቻለም። እንደገና ይሞክሩ።';

  @override
  String get livePrivate => 'ካሜራውን እዚህ የሚያዩት እርስዎ ብቻ ነዎት። ፎቶዎቹ ተመስጥረው ለመታወቂያ ቡድናችን ይላካሉ።';

  @override
  String get liveStraight => 'በቀጥታ ወደ ካሜራው ይመልከቱ';

  @override
  String get liveTurnLeft => 'ራስዎን ወደ ግራ ያዙሩ';

  @override
  String get liveTurnRight => 'ራስዎን ወደ ቀኝ ያዙሩ';

  @override
  String get liveLookUp => 'ወደ ላይ ይመልከቱ';

  @override
  String get liveLookDown => 'ወደ ታች ይመልከቱ';

  @override
  String get liveOpenMouth => 'አፍዎን ይክፈቱ';

  @override
  String get liveBlink => 'ዓይንዎን ያርገብግቡ';

  @override
  String get liveSmile => 'ፈገግ ይበሉ';

  @override
  String get liveHintFindFace => 'ፊትዎን በክቡ ውስጥ ያድርጉ';

  @override
  String get liveHintOneFace => 'እባክዎ የእርስዎ ፊት ብቻ';

  @override
  String get liveHintCloser => 'ትንሽ ይቅረቡ';

  @override
  String get liveHintCenter => 'ፊትዎን ወደ መሃል ያምጡ';

  @override
  String get liveHintHoldStill => 'ለአፍታ ሳይንቀሳቀሱ ይቆዩ';

  @override
  String get liveHintStraightFirst => 'መጀመሪያ ወደ ካሜራው ይዙሩ';

  @override
  String get liveHintHold => 'ጥሩ፣ እንደዚያው ይቆዩ…';

  @override
  String get liveStruggle => 'አይቸኩሉ። ፊትዎ ላይ ጥሩ ብርሃን መኖሩ ይረዳል።';

  @override
  String get today => 'ዛሬ';

  @override
  String get yesterday => 'ትናንት';

  @override
  String starsOf(String stars) {
    return 'ከ5 ኮከቦች $stars';
  }

  @override
  String get organizerRecord => 'የአደራጁ የክፍያ ታሪክ';

  @override
  String get goalReachedLine => 'ግቡ ተሳክቷል። እንኳን ደስ አለዎት!';

  @override
  String goalLeftLine(String amount) {
    return '$amount ቀርቷል';
  }

  @override
  String get chatTitle => 'የቡድን ውይይት';

  @override
  String chatMembers(String count) {
    return '$count አባላት';
  }

  @override
  String get chatWrite => 'መልእክት ይጻፉ';

  @override
  String get chatSafety => 'በመተግበሪያው ላይ ወደሚታየው ሂሳብ ብቻ ይክፈሉ። ከዲጂታል እቁብ ማንም ሰው እዚህ የሚስጥር ቁጥርዎን ወይም ኮድ አይጠይቅም።';

  @override
  String get chatReadOnly => 'ይህ ውይይት አሁን ለንባብ ብቻ ነው።';

  @override
  String get chatNotSent => 'አልተላከም። እንደገና ለመሞከር ይንኩ።';

  @override
  String get chatRemoved => 'መልእክቱ ተሰርዟል';

  @override
  String get chatRemove => 'መልእክቱን አስወግድ';

  @override
  String get chatRemoveConfirm => 'ይህን መልእክት ለቡድኑ አባላት በሙሉ ይሰርዙት?';

  @override
  String get chatOrganizer => 'አደራጅ';

  @override
  String chatPaid(String name, String round) {
    return '$name ለዙር $round ከፍለዋል';
  }

  @override
  String chatPaidLate(String name, String round) {
    return '$name ለዙር $round ከፍለዋል (ዘግይቶ)';
  }

  @override
  String chatJoined(String name) {
    return '$name እቁቡን ተቀላቅለዋል';
  }

  @override
  String chatRoundOpened(String round) {
    return 'ዙር $round ተከፍቷል';
  }

  @override
  String chatDueBy(String time) {
    return 'እስከ $time ይክፈሉ';
  }

  @override
  String chatRoundDone(String round) {
    return 'ዙር $round ተጠናቋል';
  }

  @override
  String chatPotTo(String name, String round) {
    return '$name የዙር $round እጣውን ይቀበላሉ';
  }

  @override
  String get chatEkubDone => 'እቁቡ ተጠናቋል። ሁላችሁንም እናመሰግናለን!';

  @override
  String get chatAnnouncement => 'ከአደራጁ የተሰጠ ማስታወቂያ';

  @override
  String get chatDrawn => 'የተራ ቅደም ተከተሉ በእጣ ተወስኗል';

  @override
  String get liveDrawTitle => 'ቀጥታ እጣ';

  @override
  String get liveDrawNone => 'የታቀደ ቀጥታ እጣ የለም።';

  @override
  String get liveDrawCancel => 'ቀጥታ እጣውን ሰርዝ';

  @override
  String get liveDrawCancelConfirm => 'አባላት እንደተሰረዘ ይነገራቸዋል። ከዚያ በኋላ አዲስ ማቀድ ይችላሉ።';

  @override
  String get liveDrawCancelled => 'ቀጥታ እጣው ተሰርዟል';

  @override
  String liveDrawFailed(String reason) {
    return 'እጣው ሊካሄድ አልቻለም፦ $reason';
  }

  @override
  String get liveDrawFailedShort => 'ቀጥታ እጣው ሊካሄድ አልቻለም';

  @override
  String get liveDrawWhyNotFull => 'ሁሉም ቦታዎች አልተያዙም';

  @override
  String get liveDrawWhyNotConfirmed => 'ሁሉም አባላት አላረጋገጡም';

  @override
  String get liveDrawWhyMembersChanged => 'ከተገለጸ በኋላ አባላት ተቀይረዋል';

  @override
  String get liveDrawWhyAlreadyDrawn => 'ቅደም ተከተሉ ቀድሞ ተወስኗል';

  @override
  String get liveDrawWhyOther => 'አንድ ችግር ተፈጥሯል';

  @override
  String get liveDrawStarting => 'እየጀመረ ነው…';

  @override
  String liveDrawAt(String time) {
    return 'ቀጥታ እጣ በ$time';
  }

  @override
  String get liveDrawTogether => 'ሁሉም ሰው ቅደም ተከተሉ ሲገለጥ በአንድ ጊዜ ይመለከታል።';

  @override
  String liveDrawInIt(String count) {
    return 'በእጣው ውስጥ $count አባላት';
  }

  @override
  String get liveDrawFingerprint => 'የታሸገ አሻራ';

  @override
  String liveDrawFingerprintWhy(String time) {
    return 'በ$time ታትሟል፣ ማንም ቅደም ተከተሉን ከማወቁ በፊት። ከእጣው በኋላ ስልክዎ ዘሩ እንደሚዛመድ ያረጋግጣል።';
  }

  @override
  String liveDrawTurn(String n) {
    return 'ተራ $n';
  }

  @override
  String get liveDrawAllDrawn => 'ሁሉም ተራዎች ተወስነዋል';

  @override
  String get liveDrawChecked => 'በዚህ ስልክ ላይ ተረጋግጧል';

  @override
  String get liveDrawSeedMatches => 'ዘሩ ከታሸገው አሻራ ጋር ይዛመዳል';

  @override
  String get liveDrawOrderMatches => 'ቅደም ተከተሉ ከዘሩ የመጣ ነው';

  @override
  String get liveDrawReplay => 'እንደገና ይመልከቱ';

  @override
  String liveDrawYou(String name) {
    return '$name (እርስዎ)';
  }

  @override
  String get liveDrawYourTurn => 'የእርስዎ ተራ';

  @override
  String get liveDrawWatch => 'በቀጥታ ይመልከቱ';

  @override
  String get liveDrawHold => 'ቀጥታ እጣ ያካሂዱ';

  @override
  String get liveDrawHoldHint => 'ጊዜ ይምረጡ፦ እያንዳንዱ አባል ማሳወቂያ ይደርሰዋል፣ ቅደም ተከተሉም ሲገለጥ አብረው ይመለከታሉ።';

  @override
  String get liveDrawWhen => 'እጣው መቼ ይጀምር?';

  @override
  String get liveDrawWhenHint => 'አባላት መተግበሪያውን እንዲከፍቱ ጊዜ ይስጡ።';

  @override
  String get liveDrawIn5 => 'በ5 ደቂቃ ውስጥ';

  @override
  String get liveDrawIn15 => 'በ15 ደቂቃ ውስጥ';

  @override
  String get liveDrawIn60 => 'በ1 ሰዓት ውስጥ';

  @override
  String get liveDrawPick => 'ቀን እና ሰዓት ይምረጡ';

  @override
  String get myGoalsTitle => 'ግቦቼ';

  @override
  String get myGoalsIntro => 'በማንኛውም እቁብዎ ውስጥ ግብ ያስቀምጡ፣ ለምሳሌ መኪና ወይም የትምህርት ቤት ክፍያ፣ እና ምን ያህል እንደቀረ ይመልከቱ።';

  @override
  String get myGoalsNoEkubs => 'እስካሁን እቁብ የለም';

  @override
  String get myGoalsNoEkubsHint => 'እቁብ ይቀላቀሉ ወይም ይጀምሩ፣ ከዚያ ለምን እንደሚቆጥቡ ያስቀምጡ።';

  @override
  String myGoalsSummary(String goals, String reached) {
    return '$goals ግቦች · $reached ተሳክተዋል';
  }

  @override
  String myGoalsOf(String target) {
    return 'ከ$target ተቆጥቧል';
  }

  @override
  String myGoalsSavedOf(String saved, String target) {
    return '$saved ከ$target';
  }

  @override
  String myGoalsOnTrack(String count) {
    return 'በትክክለኛው መንገድ ላይ፦ በዚህ እቁብ $count ተጨማሪ ክፍያዎች';
  }

  @override
  String myGoalsBeyond(String count, String left) {
    return '$count ክፍያዎች ያስፈልጋሉ፤ ይህ እቁብ $left ቀርቶታል';
  }

  @override
  String get myGoalsAddTitle => 'ግብ ያክሉ';

  @override
  String get myGoalsAddHint => 'እዚህ ለምን እየቆጠቡ ነው?';

  @override
  String get myGoalsNoAutoPay => 'እያንዳንዱን መዋጮ እንደተለመደው ራስዎ ይከፍላሉ። ግቦች እድገትዎን ብቻ ያሳያሉ።';

  @override
  String get tgTitle => 'የቴሌግራም ቦት';

  @override
  String get tgIntro => 'ማስታወሻዎች እና የእጣ ውጤቶች በቴሌግራም';

  @override
  String get tgLinked => 'ቴሌግራም ተገናኝቷል';

  @override
  String get tgNotLinked => 'ቴሌግራም አልተገናኘም';

  @override
  String get tgDoesRemind => 'ከክፍያ ቀን አንድ ቀን በፊት እና በዕለቱ ማስታወሻዎች';

  @override
  String get tgDoesDraw => 'የእጣ ውጤቶች እና የቀጥታ እጣ ማሳወቂያዎች';

  @override
  String get tgDoesProof => 'የክፍያ ቅጽበታዊ ገጽ እይታዎን በውይይቱ ይላኩ፤ በመተግበሪያው እንደሚጫን ተመሳሳይ ግምገማ ያልፋል';

  @override
  String get tgConnect => 'ቴሌግራምን ያገናኙ';

  @override
  String get tgOpenAgain => 'ቴሌግራምን እንደገና ይክፈቱ';

  @override
  String tgPending(String time) {
    return 'በቴሌግራም ውስጥ Start ይንኩ። ሊንኩ አንድ ጊዜ ብቻ፣ እስከ $time ድረስ ይሰራል።';
  }

  @override
  String get tgCheck => 'Start ነክቻለሁ፦ አረጋግጥ';

  @override
  String get tgSafe => 'ሊንኩ ለእርስዎ ሂሳብ ብቻ የተሰራ የአንድ ጊዜ ኮድ ይዟል። ለማንም አያስተላልፉት።';

  @override
  String get tgNotAvailable => 'የቴሌግራም ቦቱ ገና አልበራም። በቅርቡ ይመልከቱ።';

  @override
  String tgLinkedSince(String date) {
    return 'ከ$date ጀምሮ ተገናኝቷል';
  }

  @override
  String get tgUnlink => 'ቴሌግራምን ያላቅቁ';

  @override
  String get tgUnlinkConfirm => 'ቦቱ መልእክቶችን መላክ ያቆማል። በማንኛውም ጊዜ እንደገና ማገናኘት ይችላሉ።';

  @override
  String get tgUnlinked => 'ቴሌግራም ተላቋል';

  @override
  String get appearance => 'ገጽታ';

  @override
  String get themeLight => 'ብሩህ';

  @override
  String get themeDark => 'ጨለማ';

  @override
  String get howToVideos => 'እንዴት እንደሚሰራ ቪዲዮዎች';

  @override
  String get howToSeeAll => 'ሁሉንም ይዩ';

  @override
  String get howToIntro => 'እያንዳንዱን ደረጃ በስልክ ላይ የሚያሳዩ አጫጭር ቪዲዮዎች። የሆነ ቦታ ላይ ቸገረዎት? የሱን ቪዲዮ ይመልከቱ።';

  @override
  String get howToPlayFailed => 'ቪዲዮው መጫን አልቻለም። ኢንተርኔትዎን ያረጋግጡና እንደገና ይሞክሩ።';

  @override
  String get videoCreateAccount => 'መለያ ይክፈቱ';

  @override
  String get videoCompleteProfile => 'መገለጫዎን ያጠናቅቁ';

  @override
  String get videoPassKyc => 'የመታወቂያ ማረጋገጫውን ያልፉ';

  @override
  String get videoFillForm => 'የመቀላቀያ ቅጹን ይሙሉ';

  @override
  String get videoCreateEkub => 'ዕቁብ ይፍጠሩ';

  @override
  String get videoJoinEkub => 'የሌላ ሰው ዕቁብ ይቀላቀሉ';

  @override
  String get videoMakePayment => 'ክፍያ ይፈጽሙ';

  @override
  String get videoLiveDraw => 'ቀጥታ እጣው እንዴት እንደሚሰራ';

  @override
  String get videoWithdraw => 'ድርሻዎን ይቀበሉ';

  @override
  String get videoConnectTelegram => 'ቴሌግራምን ያገናኙ';

  @override
  String get videoPromo => 'ዲጂታል እቁብ ምንድን ነው?';

  @override
  String get videoHussV2 => 'ከዲጂታል እቁብ በፊት እና በኋላ';

  @override
  String get videoHuss => 'የአበበ የቁጠባ ታሪክ';

  @override
  String videoStep(String n) {
    return 'ደረጃ $n';
  }

  @override
  String get collectCompanyShort => 'የዲጂታል እቁብ ሂሳብ';

  @override
  String get collectCompanyNoPlan => 'አባላት ለዲጂታል እቁብ ይከፍላሉ፤ ዲጂታል እቁብ በየዙሩ ዕቁቡን ይከፍላል። ደንበኝነት አያስፈልግም።';

  @override
  String get needsPlanTitle => 'ይህ ደንበኝነት (subscription) ይፈልጋል';

  @override
  String get needsPlanBody => 'አባላት በቀጥታ ለእርስዎ ወይም ለደረሰው አባል ሲከፍሉ የሚከፈልበት እቅድ ያስፈልግዎታል።';

  @override
  String get needsPlanOrCompany => 'ወይም የዲጂታል እቁብ ሂሳብን ይምረጡ፤ እቅድ አያስፈልግም።';

  @override
  String get seePlans => 'እቅዶቹን ይዩ';

  @override
  String get errTermsFirst => 'መጀመሪያ የዲጂታል እቁብ ሂሳብ ውሎችን አንብበው ይቀበሉ።';

  @override
  String termsRate(String rate) {
    return 'ዲጂታል እቁብ ከእያንዳንዱ ዙር ዕቁብ $rate ይይዛል።';
  }

  @override
  String get termsNoRate => 'ዲጂታል እቁብ ለአሁኑ ምንም ኮሚሽን አይወስድም።';

  @override
  String termsAcceptedOn(String date) {
    return 'እነዚህን ውሎች በ$date ተቀብለዋል።';
  }

  @override
  String get termsChanged => 'ውሎቹን ካለፈው ጊዜ ከተቀበሉ በኋላ ተቀይረዋል። እንደገና ያንብቧቸው።';

  @override
  String get termsAccept => 'ውሎቹን እቀበላለሁ';

  @override
  String get errorSubscriptionRequired =>
      'አባላት ለእርስዎ ወይም ለደረሰው አባል እንዲከፍሉ ደንበኝነት ያስፈልጋል። እቅድ ይምረጡ፣ ወይም አባላት ለዲጂታል እቁብ ሂሳብ እንዲከፍሉ ያድርጉ።';

  @override
  String get errorTermsRequired => 'በዲጂታል እቁብ ሂሳብ ዕቁብ ከማስኬድዎ በፊት ውሎቹን ይቀበሉ።';

  @override
  String get errorTermsChanged => 'እያነበቡ ሳሉ ውሎቹ ተቀይረዋል። እንደገና ያንብቧቸው።';

  @override
  String get potOverTitle => 'እቅድዎ ከሚፈቅደው በላይ ገንዘብ';

  @override
  String potOverBody(String pot, String max) {
    return 'የእያንዳንዱ ዙር ዕቁብ $pot ይሆናል። እቅድዎ እስከ $max ይፈቅዳል።';
  }

  @override
  String get potOverFix => 'መጠኑን ወይም የአባላቱን ቁጥር ይቀንሱ፣ ወይም ትልቅ እቅድ ይምረጡ።';

  @override
  String get seeBiggerPlans => 'ትልልቅ እቅዶችን ይዩ';

  @override
  String get errPotOverPlan => 'የእያንዳንዱ ዙር ዕቁብ እቅድዎ ከሚፈቅደው በላይ ነው።';

  @override
  String planPotYours(String pot) {
    return 'አባላት ለእርስዎ ወይም ለደረሰው አባል ሲከፍሉ የእያንዳንዱ ዙር ዕቁብ እስከ $pot ሊሆን ይችላል።';
  }

  @override
  String planUpgrade(String name) {
    return 'ወደ $name ያሳድጉ';
  }

  @override
  String get planUpgradeCredit => 'ያልተጠቀሙባቸው የእቅድዎ ቀናት ከዋጋው ይቀነሳሉ።';

  @override
  String get planLater => 'የአሁኑ እቅድዎ ሲያበቃ ወደዚህ እቅድ መቀየር ይችላሉ።';

  @override
  String planCommissionYours(String rate) {
    return 'በዲጂታል እቁብ ሂሳብ የሚከፈሉ ዕቁቦች፦ በእያንዳንዱ ዕቁብ $rate ኮሚሽን።';
  }

  @override
  String planWaitingChecking(String plan) {
    return 'ዝውውርዎን እያረጋገጥን ነው። $plan ሲረጋገጥ ይጀምራል፤ ጊዜውም ከዚያ ቀን ጀምሮ ይቆጠራል።';
  }

  @override
  String planWaitingPay(String plan) {
    return '$plan ሲከፈል ይጀምራል፤ ጊዜውም ከዚያ ቀን ጀምሮ ይቆጠራል።';
  }

  @override
  String get planTagWaiting => 'ክፍያ በመጠበቅ ላይ';

  @override
  String get planTagNext => 'ቀጣዩ ደረጃ';

  @override
  String get planRowPublic => 'በ\"ያግኙ\" ገጽ ላይ ሕዝባዊ ዕቁቦች';

  @override
  String get payFromWhich => 'ከየትኛው ቁጥር';

  @override
  String get payAnotherNumber => 'ሌላ ቁጥር';

  @override
  String planGivesGroups(String n) {
    return 'በአንድ ጊዜ $n ዕቁቦች';
  }

  @override
  String planGivesMembers(String n) {
    return 'በእያንዳንዱ እስከ $n አባላት';
  }

  @override
  String planGivesCommission(String rate) {
    return 'በዲጂታል እቁብ በሚከፈሉ ዕቁቦች ላይ $rate ኮሚሽን';
  }

  @override
  String get planGivesReports => 'ስለ ዕቁቦችዎ ሪፖርቶች';

  @override
  String planPotUpTo(String pot) {
    return 'እስከ $pot';
  }

  @override
  String get planPotAny => 'ገደብ የለውም';

  @override
  String get planPotEachRound => 'የእያንዳንዱ ዙር ዕቁብ';

  @override
  String get planNow => 'አሁን ያለዎት እቅድ ይህ ነው።';

  @override
  String get planStartsWhenPaid => 'ሲከፈል ይጀምራል።';

  @override
  String get uploadUnreadable => 'ይህን ምስል ማንበብ አልቻልንም። አዲስ የስክሪን ምስል አንስተው ይላኩ።';

  @override
  String get uploadIncomplete => 'ፋይሉ ሙሉ በሙሉ አልደረሰም። እባክዎ እንደገና ይሞክሩ።';

  @override
  String get uploadUnsafe => 'ይህ ፋይል አደገኛ ስለሚመስል ተሰርዟል። በምትኩ የስክሪን ምስል ይላኩ።';

  @override
  String signedWithId(String id) {
    return 'መታወቂያ፦ $id';
  }

  @override
  String get roundStateSoon => 'የሚመጣ';

  @override
  String get roundStateDue => 'የሚከፈል';

  @override
  String get roundStateLate => 'ዘግይቷል';

  @override
  String get roundStatePaying => 'እየተከፈለ ነው';

  @override
  String get roundStateChecking => 'እየተረጋገጠ ነው';

  @override
  String get roundStateRefused => 'አልተቀበለም';

  @override
  String get roundStatePaid => 'ተከፍሏል';

  @override
  String get roundPayFrom => 'መክፈል የሚችሉት ከ';

  @override
  String get roundPayBy => 'እስከ ይክፈሉ';

  @override
  String get roundWasDue => 'የመክፈያው ቀን ነበር';

  @override
  String get roundLateAfter => 'ከዚህ በኋላ ዘግይቷል';

  @override
  String get roundLateFeeIncluded => 'የዘገየ ክፍያ (ተካቷል)';

  @override
  String get roundPaidOn => 'የተከፈለበት ቀን';

  @override
  String roundOpensNote(String number) {
    return 'ዙር $number ሲጀምር መክፈል ይከፈታል። የመክፈያው ቀን ከመድረሱ በፊት እናስታውስዎታለን።';
  }

  @override
  String roundWaitingNote(String date, String who) {
    return 'በ$date እንደላኩት ገልጸዋል። $who ያረጋግጣል፤ ብዙውን ጊዜ በአንድ ቀን ውስጥ። ከዚያ መልእክት እንልክልዎታለን።';
  }

  @override
  String get roundPayingNote => 'ክፍያዎ በመንገድ ላይ ነው። ይህ ገጽ በራሱ ይታደሳል።';

  @override
  String get roundRefusedWhy => 'ያልተቀበለበት ምክንያት፦';

  @override
  String get roundStepSend => 'ገንዘቡን ይላኩ';

  @override
  String get roundStepTell => 'እንደላኩ ይንገሩን';

  @override
  String roundStepCheck(String who) {
    return '$who ያረጋግጣል';
  }

  @override
  String get checkerRecipient => 'የዚህን ዙር ዕጣ የሚቀበለው አባል';

  @override
  String get checkerOrganizer => 'አዘጋጁ';

  @override
  String get checkerCompany => 'የዲጂታል እቁብ ሠራተኞች';

  @override
  String get checkerPlatform => 'ዲጂታል እቁብ';

  @override
  String get payToRecipient => 'የዚህን ዙር ዕጣ ለሚቀበለው አባል';

  @override
  String get payToOrganizer => 'ለአዘጋጁ';

  @override
  String get roundSendTo => 'ወደዚህ ይላኩ';

  @override
  String get roundHowToPay => 'እንዴት እንደሚከፍሉ';

  @override
  String roundSendExactly(String amount) {
    return 'በትክክል $amount ከእነዚህ ሂሳቦች ወደ አንዱ ይላኩ። ቁጥሩን ገልብጠው በባንክ ወይም በዋሌት መተግበሪያዎ ይለጥፉ።';
  }

  @override
  String roundGiveTo(String who) {
    return 'እቁብዎ በተስማማው መሠረት ገንዘቡን $who ይስጡ ወይም ይላኩ። ከዚያ እዚህ ይንገሩን።';
  }

  @override
  String get roundWhereSent => 'የት ላኩት?';

  @override
  String get roundCash => 'በእጅ፣ በጥሬ ገንዘብ';

  @override
  String get roundWhenGave => 'የሰጡበት ጊዜ';

  @override
  String get roundSendForCheck => 'ለማረጋገጫ ይላኩ';

  @override
  String roundSentThanks(String who) {
    return 'እናመሰግናለን። $who አረጋግጦ ያጸድቃል። ሲጠናቀቅ መልእክት እንልክልዎታለን።';
  }

  @override
  String get roundWalletHint => 'ከሞባይል ዋሌትዎ ይክፈሉ። ወዲያውኑ ይረጋገጣል፤ ደረሰኝ ወይም ስክሪንሾት አያስፈልግም።';

  @override
  String get roundShowReceipt => 'ደረሰኙን አሳይ';

  @override
  String get roundHideReceipt => 'ደረሰኙን ደብቅ';

  @override
  String roundCheckedBy(String who) {
    return '$who አረጋግጦ ያጸድቃል። እስከዚያው «እየተረጋገጠ ነው» ይላል።';
  }

  @override
  String get ruleDeadline => 'የክፍያ ቀነ ገደብ';

  @override
  String ruleDeadlineSameDay(String time) {
    return 'ዙሩ በሚከፈትበት ቀን፣ እስከ $time';
  }

  @override
  String ruleDeadlineNextDay(String time) {
    return 'ዙሩ ከተከፈተ በማግስቱ፣ እስከ $time';
  }

  @override
  String ruleDeadlineDays(String days, String time) {
    return 'ዙሩ ከተከፈተ ከ$days ቀን በኋላ፣ እስከ $time';
  }

  @override
  String get ruleGraceNone => 'ቀነ ገደቡ እንዳለፈ ወዲያውኑ';

  @override
  String get ruleGraceOne => 'ከቀነ ገደቡ 1 ሰዓት በኋላ';

  @override
  String ruleGraceAfter(String hours) {
    return 'ከቀነ ገደቡ $hours ሰዓት በኋላ';
  }

  @override
  String get ruleLateFeeNone => 'የለም';

  @override
  String ruleLateFeeFixed(String amount) {
    return 'ለእያንዳንዱ የዘገየ ክፍያ $amount';
  }

  @override
  String ruleLateFeePercent(String percent) {
    return 'ከዘገየው ክፍያ $percent%';
  }

  @override
  String get comingSoon => 'በቅርቡ ይመጣል';

  @override
  String get errAfterMidnight => 'ከ00:00 በኋላ ያለ ሰዓት ይምረጡ፤ ዙሩ የሚጀምረው እኩለ ሌሊት ላይ ነው';

  @override
  String get errPayoutNextDay =>
      'ገንዘቡን ቢያንስ ከ1 ቀን በኋላ ያስረክቡ። የሚከፈለው ከጠዋቱ 09:00 ላይ ነው፤ በዚያው ቀን ደግሞ ያ ሰዓት ክፍያዎች ከመዘግየታቸው በፊት ነው።';

  @override
  String get errPayoutTooLate => 'በጣም ዘግይቷል፦ የሚቀጥለው ዙር ክፍያ ከዚያ በፊት ይደርሳል። ያነሱ ቀናት ያስገቡ።';

  @override
  String get errGraceTooLong => 'በጣም ረጅም ነው፦ ገንዘቡ የሚሰጠው የሚቀጥለው ዙር ክፍያ ከደረሰ በኋላ ይሆናል። ያነሱ ሰዓታት ያስገቡ።';

  @override
  String get errorScheduleInvalid =>
      'የክፍያ ቀነ ገደቡ፣ ተጨማሪ ጊዜው እና የማስረከቢያ ቀኑ አይጣጣሙም። ከሥራቸው ያሉትን ማስታወሻዎች ይመልከቱ፣ ወይም ገንዘቡን ከ1 ቀን በኋላ ያስረክቡ።';

  @override
  String get errorModeNotAvailable => 'ዲጂታል ዕቁብ ገና ገንዘብ አይሰበስብም። «መዝገብ ይይዛል»ን ይምረጡ።';

  @override
  String get errorPlanLimit => 'ዕቅድዎ ሌላ ዕቁብ አይፈቅድም። ትልቅ ዕቅድ ይምረጡ ወይም መጀመሪያ አንዱን ይዝጉ።';

  @override
  String get errorGroupState => 'ይህ ዕቁብ ከዚህ በኋላ በዚህ መንገድ ሊቀየር አይችልም።';

  @override
  String get errorChangedMeanwhile => 'በዚህ መሃል አንድ ሰው ይህን ዕቁብ ቀይሮታል። እንደገና ከፍተው ለውጥዎን ይድገሙት።';

  @override
  String get langEnglish => 'እንግሊዝኛ';

  @override
  String get langAmharic => 'አማርኛ';

  @override
  String get langOromo => 'አፋን ኦሮሞ';

  @override
  String agreementTranslated(String language) {
    return 'አደራጁ $languageን መርጧል። ይህ በቋንቋዎ የተጻፈው ያው ስምምነት ነው።';
  }

  @override
  String agreementWrittenIn(String language) {
    return 'አደራጁ በ$language የጻፈው።';
  }

  @override
  String get placeMovedConfirm => 'ከፈረሙ በኋላ የገንዘብ መቀበያ ተራዎ ተቀይሯል። ይመልከቱትና ቦታዎን እንደገና ያረጋግጡ። እንደገና መፈረም አያስፈልግዎትም።';

  @override
  String get rulesChangedSignAgain => 'ከፈረሙ በኋላ ደንቦቹ ተቀይረዋል። አንብበው እንደገና ይፈርሙ።';

  @override
  String get orderBeforeSigning =>
      'አባላት ከመፈረማቸው በፊት ቢወሰን ይመረጣል። ፊርማዎች ይቆያሉ፤ በኋላ ዙሩን የሚቀይሩት አባል ብቻ ቦታውን እንደገና እንዲያረጋግጥ ይጠየቃል።';

  @override
  String get checkerMember => 'ሌላ የዕቁቡ አባል';

  @override
  String checkerOrganizerNamed(String name) {
    return '$name፣ አደራጁ';
  }

  @override
  String checkerRecipientNamed(String name) {
    return '$name፣ የዚህ ዙር ተቀባይ';
  }

  @override
  String get accountOfOrganizer => 'የአደራጁ ሂሳብ';

  @override
  String get accountOfRecipient => 'የዚህ ዙር ተቀባይ ሂሳብ';

  @override
  String get accountOfCompany => 'የዲጂታል እቁብ ሂሳብ';

  @override
  String roundApprovedBy(String who) {
    return '$who ገንዘቡ መድረሱን አረጋግጦ ክፍያዎን ያጸድቃል።';
  }

  @override
  String get ownShareTitle => 'የራስዎ ድርሻ';

  @override
  String get ownShareOrganizer => 'የዚህን ዕቁብ ገንዘብ የሚሰበስቡት እርስዎ ስለሆኑ ድርሻዎ ከእርስዎ ጋር ይቆያል። የሚላክ ነገር የለም።';

  @override
  String get ownShareRecipient => 'የዚህ ዙር ገንዘብ ለእርስዎ ስለሚደርስ ድርሻዎ ከእርስዎ ጋር ይቆያል። የሚላክ ነገር የለም።';

  @override
  String get ownShareMark => 'ድርሻዬን እንደተከፈለ ምልክት አድርግ';

  @override
  String get ownShareNobody => 'ማንም ማረጋገጥ አያስፈልገውም። በዕቁቡ ላሉ ሁሉ እንደተከፈለ ይታያል።';

  @override
  String get ownShareDone => 'ድርሻዎ እንደተከፈለ ተመዝግቧል። ሌሎቹ አባላት እንደተከፈለ ያዩታል።';

  @override
  String get confirmTitle => 'ይህ ገንዘብ ደርሶዎታል?';

  @override
  String confirmSaysPaid(String name) {
    return '$name እንደከፈሉዎት ይናገራሉ';
  }

  @override
  String get confirmReference => 'የግብይት መለያ';

  @override
  String get confirmNoneGiven => 'አልተሰጠም';

  @override
  String get confirmAmount => 'መጠን';

  @override
  String get confirmHow => 'በምን';

  @override
  String get confirmSentTo => 'ወደ ሂሳብዎ የተላከ';

  @override
  String get confirmRisk => 'ይህን በጥንቃቄ ይመልከቱ፦ ያልተለመደ ነገር አለው።';

  @override
  String get confirmCheckFirst => 'ከመመለስዎ በፊት ባንክዎን ወይም ዋሌትዎን ከፍተው ገንዘቡ መድረሱን ያረጋግጡ።';

  @override
  String get confirmNo => 'አይ';

  @override
  String get confirmYes => 'አዎ፣ ተቀብያለሁ';

  @override
  String confirmWhyTitle(String name) {
    return 'ምን ችግር አለ? $name ይህን ያያል።';
  }

  @override
  String get confirmWhyHint => 'ለምሳሌ፦ ምንም ገንዘብ አልደረሰም፣ ወይም የተለየ መጠን ነው';

  @override
  String get confirmNoSend => 'አይ፣ አልደረሰኝም';

  @override
  String confirmDoneYes(String name) {
    return 'እናመሰግናለን። የ$name ክፍያ ተረጋግጧል።';
  }

  @override
  String confirmDoneNo(String name) {
    return 'ተልኳል። $name ምክንያትዎን አይቶ እንደገና መላክ ይችላል።';
  }

  @override
  String get confirmOpenProof => 'የላኩትን ማስረጃ ክፈት';

  @override
  String get confirmShot => 'የዝውውሩ ስክሪንሾት';

  @override
  String get confirmShotTap => 'በሙሉ መጠን ለማየት ይንኩ';

  @override
  String potPaidOf(String n, String total) {
    return '$n ከ$total ከፍለዋል';
  }

  @override
  String get potPaidWord => 'ከፍለዋል';

  @override
  String potRound(String n) {
    return 'የዙር $n ገንዘብ';
  }

  @override
  String potOfCollected(String total) {
    return 'ከ$total ተሰብስቧል';
  }

  @override
  String get potAllPaid => 'ሁሉም ከፍለዋል።';

  @override
  String potAllPaidGoesTo(String name) {
    return 'ሁሉም ከፍለዋል። ገንዘቡ አሁን ለ$name ይሰጣል።';
  }

  @override
  String get potNoReceiver => 'ተቀባዩ ገና አልተወሰነም';

  @override
  String potReceives(String name) {
    return '$name ይህን ዙር ይቀበላል።';
  }

  @override
  String get potWhoPaid => 'ማን ከፍሏል';

  @override
  String potHandOverBy(String date) {
    return 'ገንዘቡ ሁሉም እንደከፈሉ ይሰጣል፤ ቢዘገይ እስከ $date';
  }

  @override
  String get potFullToday => 'የዛሬው ገንዘብ ሞልቷል';

  @override
  String get potFullWeek => 'የዚህ ሳምንት ገንዘብ ሞልቷል';

  @override
  String get potFullMonth => 'የዚህ ወር ገንዘብ ሞልቷል';

  @override
  String get potFullRound => 'የዚህ ዙር ገንዘብ ሞልቷል';

  @override
  String get potHearAgain => 'እንደገና ስማ';

  @override
  String get dayMonday => 'ሰኞ';

  @override
  String get dayTuesday => 'ማክሰኞ';

  @override
  String get dayWednesday => 'ረቡዕ';

  @override
  String get dayThursday => 'ሐሙስ';

  @override
  String get dayFriday => 'ዓርብ';

  @override
  String get daySaturday => 'ቅዳሜ';

  @override
  String get daySunday => 'እሑድ';

  @override
  String get moneyEveryone => 'የሁሉም ክፍያዎች';

  @override
  String get moneyPotsTitle => 'የተሰጡ ዕቁቦች';

  @override
  String get moneyConfirmedStaff => 'በዲጂታል ዕቁብ ሠራተኞች ተረጋግጧል';

  @override
  String get moneyConfirmedProvider => 'በክፍያ አቅራቢው ተረጋግጧል';

  @override
  String get moneyConfirmedOwn => 'የራስ ድርሻ፤ ሌላ ሰው ማረጋገጥ አላስፈለገም';

  @override
  String moneyConfirmedRecipient(String name) {
    return 'በዚህ ዙር ተቀባዩ $name ተረጋግጧል';
  }

  @override
  String moneyConfirmedOrganizer(String name) {
    return 'በአደራጁ $name ተረጋግጧል';
  }

  @override
  String moneyNotReceived(String reason) {
    return 'አልደረሰም፦ $reason';
  }

  @override
  String get moneyStatusConfirmed => 'ተረጋግጧል';

  @override
  String get moneyStatusPending => 'እየተረጋገጠ ነው';

  @override
  String get moneyStatusRejected => 'ውድቅ ተደርጓል';

  @override
  String get moneyStatusReversed => 'ተመልሷል';

  @override
  String moneyRoundConfirmed(String amount) {
    return '$amount ተረጋግጧል';
  }

  @override
  String get moneyScreenshot => 'ቅጽበታዊ ገጽ';

  @override
  String get moneyMethodInApp => 'በመተግበሪያው';

  @override
  String get potStatusWaiting => 'ገና አልተላከም';

  @override
  String get potStatusSent => 'ተልኳል፣ ተቀባዩን እየጠበቀ ነው';

  @override
  String get potStatusReceived => 'ደርሷል';

  @override
  String get potStatusRefused => 'ተቀባይነት አላገኘም';

  @override
  String get potStatusFailed => 'አልተሳካም';

  @override
  String get potDirect => 'አባላት ለተቀባዩ በቀጥታ ከፍለዋል';

  @override
  String potSentOn(String date) {
    return '$date ተልኳል';
  }

  @override
  String potAskedOn(String date) {
    return '$date ተጠይቋል';
  }

  @override
  String potReceiverConfirmed(String date) {
    return 'ተቀባዩ $date አረጋግጧል';
  }

  @override
  String get sheetTitle => 'የክፍያ ሰንጠረዥ';

  @override
  String get sheetEntryBody => 'ሁሉም አባላት እና ሁሉም ዙሮች በአንድ ገጽ። ለኤክሴል ያውርዱት።';

  @override
  String get sheetStatePaid => 'ተከፍሏል';

  @override
  String get sheetStateChecking => 'እየተረጋገጠ ነው';

  @override
  String get sheetStateLate => 'ዘግይቷል';

  @override
  String get sheetStateDue => 'አልተከፈለም';

  @override
  String get sheetStateUpcoming => 'ጊዜው ገና ነው';

  @override
  String get sheetStateExcused => 'ነፃ ተደርጓል';

  @override
  String get sheetStateRejected => 'አልደረሰም';

  @override
  String get sheetFilterAll => 'ሁሉም ሁኔታዎች';

  @override
  String get sheetNowToday => 'ዛሬ';

  @override
  String get sheetNowWeek => 'በዚህ ሳምንት';

  @override
  String get sheetNowTwoWeeks => 'በእነዚህ ሁለት ሳምንታት';

  @override
  String get sheetNowMonth => 'በዚህ ወር';

  @override
  String get sheetNow => 'አሁን';

  @override
  String sheetRoundOf(String n, String total) {
    return 'ከ$total ዙር $nኛው';
  }

  @override
  String sheetPayBy(String date) {
    return 'እስከ $date ይክፈሉ';
  }

  @override
  String sheetPotTo(String name) {
    return 'ዕቁቡ ለ$name ይሰጣል';
  }

  @override
  String get sheetCountPaid => 'ከፍለዋል';

  @override
  String get sheetCountChecking => 'እየተረጋገጠ ነው';

  @override
  String get sheetCountLate => 'ዘግይቷል';

  @override
  String get sheetCountDue => 'ገና አልከፈሉም';

  @override
  String get sheetEveryRound => 'ሁሉም ዙሮች';

  @override
  String get sheetMemberHint => 'የአባል ስም';

  @override
  String get sheetTicksOnly => 'ምልክቶች ብቻ';

  @override
  String get sheetDownload => 'ለኤክሴል ያውርዱ';

  @override
  String get sheetNobody => 'በእነዚህ ማጣሪያዎች የሚገኝ ሰው የለም።';

  @override
  String get sheetConfirmedRow => 'የተረጋገጠ';

  @override
  String get sheetMember => 'አባል';

  @override
  String get sheetTurn => 'ተራ';

  @override
  String sheetCsvRound(String n, String date) {
    return 'ዙር $n፣ እስከ $date ይከፈላል';
  }

  @override
  String get sheetCsvId => 'መለያ';

  @override
  String sheetCsvBy(String name) {
    return 'ያረጋገጠው $name';
  }

  @override
  String get sheetHint => 'መጠኖቹ በብር ናቸው። “ይህ ገንዘብ ደርሶዎታል?” ለሚለው አዎ ሲሉ ሳጥኑ በራሱ አረንጓዴ ይሆናል።';

  @override
  String get sheetToPay => 'የሚከፈል';

  @override
  String get sheetPaidAmount => 'የተከፈለ';

  @override
  String get sheetSentOn => 'የተላከበት';

  @override
  String get sheetChecked => 'ያረጋገጠው';

  @override
  String get sheetReason => 'ምክንያት';

  @override
  String get sheetOwnShare => 'የራስ ድርሻ';

  @override
  String get sheetStaff => 'ሠራተኞች';

  @override
  String get sheetNoRounds => 'ገና ዙሮች የሉም';

  @override
  String get sheetNoRoundsBody => 'ዕቁቡ ሲጀምር ሰንጠረዡ ይሞላል።';

  @override
  String get sheetShareFailed => 'ፋይሉ ሊጋራ አልቻለም። እንደገና ይሞክሩ።';

  @override
  String get sheetLegendPaid => 'ተከፍሎ ተረጋግጧል';

  @override
  String get sheetLegendChecking => 'ተልኳል፣ እየተረጋገጠ ነው';

  @override
  String get sheetLegendLate => 'ዘግይቷል ወይም አልደረሰም';

  @override
  String payOfRoundDay(String n, String total) {
    return 'ቀን $n ከ$total';
  }

  @override
  String payOfRoundWeek(String n, String total) {
    return 'ሳምንት $n ከ$total';
  }

  @override
  String payOfRoundMonth(String n, String total) {
    return 'ወር $n ከ$total';
  }

  @override
  String payOfRoundPayment(String n, String total) {
    return 'ክፍያ $n ከ$total';
  }

  @override
  String get potCycleEach => 'ገንዘቡ ከእያንዳንዱ ክፍያ በኋላ ይሰጣል።';

  @override
  String potCycleDays(String n) {
    return 'አባላት በየቀኑ ይከፍላሉ፤ ገንዘቡ በየ$n ቀኑ ይሰጣል።';
  }

  @override
  String potCycleWeeks(String n) {
    return 'አባላት በየሳምንቱ ይከፍላሉ፤ ገንዘቡ በየ$n ሳምንቱ ይሰጣል።';
  }

  @override
  String potCycleBiweekly(String n) {
    return 'አባላት በየሁለት ሳምንቱ ይከፍላሉ፤ ገንዘቡ በየ$n ሳምንቱ ይሰጣል።';
  }

  @override
  String potCycleMonths(String n) {
    return 'አባላት በየወሩ ይከፍላሉ፤ ገንዘቡ በየ$n ወሩ ይሰጣል።';
  }

  @override
  String get potEveryEach => 'ከእያንዳንዱ ክፍያ ጋር';

  @override
  String potEveryDays(String n) {
    return 'በየ$n ቀኑ';
  }

  @override
  String potEveryWeeks(String n) {
    return 'በየ$n ሳምንቱ';
  }

  @override
  String potEveryMonths(String n) {
    return 'በየ$n ወሩ';
  }

  @override
  String get potFullYear => 'የዘንድሮው ገንዘብ ሞልቷል';

  @override
  String get potGoesOut => 'ገንዘቡ የሚሰጠው';

  @override
  String get errPaymentsPerRound => 'ከ1 እስከ 12 ክፍያዎች ይምረጡ';

  @override
  String get errPublicCompany => 'በሕዝባዊ ዕቁብ አባላት ለዲጂታል ዕቁብ ሂሳብ ይከፍላሉ';

  @override
  String get visPublicCompanyBody => 'ከግምገማ በኋላ በ«ያግኙ» ላይ ይታያል። አባላት ለዲጂታል ዕቁብ ሂሳብ ይከፍላሉ።';

  @override
  String get visPublicLocked => 'የዲጂታል ዕቁብ ሂሳብ ክፍያ መቀበል ሲጀምር ይከፈታል።';

  @override
  String get publicPaysCompany =>
      'በሕዝባዊ ዕቁብ ሁልጊዜ ለዲጂታል ዕቁብ ይከፈላል እንጂ ለአደራጁ አይከፈልም። የዲጂታል ዕቁብ የፋይናንስ ቡድን እያንዳንዱን ክፍያ ያረጋግጣል፣ ገንዘቡንም ይሰጣል።';

  @override
  String payOpensOn(String date) {
    return 'ክፍያው በ$date ይከፈታል። ቀነ ገደቡ ከመድረሱ በፊት እናስታውስዎታለን።';
  }

  @override
  String get whenPotGoesOut => 'ገንዘቡ መቼ ይሰጣል';

  @override
  String get runByDigitalEkub => 'በዲጂታል ዕቁብ የሚመራ';

  @override
  String csvPaymentColumn(String round, String payment) {
    return 'ዙር $round፣ $payment';
  }
}
