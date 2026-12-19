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
  String get myPosition => 'የእኔ ተራ';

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
  String get moreOnWeb => 'ደንቦች፣ ተራዎች እና ሌሎች ቅንብሮች በድር መተግበሪያው ይስተናገዳሉ።';

  @override
  String get confirmMembershipHint => 'በማረጋገጥዎ በተገለጹት የዚህ ዕቁብ ደንቦች ይስማማሉ።';

  @override
  String get exitHint => 'መውጣት የሚቻለው ዕቁቡ ከመጀመሩ በፊት ብቻ ነው።';

  @override
  String invitationCreated(String code) {
    return 'ይህንን ግብዣ ያጋሩ፦ $code';
  }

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
  String get receivedAmount => 'የደረሰው መጠን';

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
  String get capacityLeft => 'የቀሩ ቦታዎች';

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
  String get reportsOnWeb => 'ሪፖርቶችና ዝርዝር የአዘጋጅ መሳሪያዎች በድር መተግበሪያው ውስጥ ይገኛሉ።';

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
  String get onboardPotBody => 'በየዙሩ አንድ አባል፣ ቡድኑ በተስማማበት ቅደም ተከተል። ዕጣ የለም፤ ድንገተኛ ነገርም የለም።';
}
