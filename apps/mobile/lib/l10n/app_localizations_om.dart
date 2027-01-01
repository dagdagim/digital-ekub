// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for Oromo (`om`).
class AppLocalizationsOm extends AppLocalizations {
  AppLocalizationsOm([String locale = 'om']) : super(locale);

  @override
  String get appTitle => 'Digital Ekub';

  @override
  String get signIn => 'Seeni';

  @override
  String get createAccount => 'Herrega bani';

  @override
  String get resetPin => 'PIN keessan haaromsaa';

  @override
  String get forgotPin => 'PIN dagattanii?';

  @override
  String get phoneLabel => 'Lakkoofsa bilbilaa';

  @override
  String get phoneHint => '09xx xxx xxx';

  @override
  String get pinLabel => 'PIN';

  @override
  String get newPinLabel => 'PIN lakkoofsa 6 filadhaa';

  @override
  String get confirmPinLabel => 'PIN irra deebi\'aa galchaa';

  @override
  String get otpLabel => 'Koodii SMS';

  @override
  String get otpSent => 'Koodii lakkoofsa 6 SMS\'n isiniif erginee jirra.';

  @override
  String get newDeviceOtp => 'Bilbilli kun herrega keessaniif haaraa dha. Koodii SMS\'n ergine galchaa.';

  @override
  String get verify => 'Mirkaneessi';

  @override
  String get continueLabel => 'Itti fufi';

  @override
  String get savePin => 'PIN olkaa\'i';

  @override
  String get acceptTerms => 'Haala tajaajilaa fi beeksisa iccitii nan fudhadha';

  @override
  String get language => 'Afaan';

  @override
  String get pinChanged => 'PIN keessan jijjiirameera. PIN haaraan seenaa.';

  @override
  String get sessionEnded => 'Herrega irraa baatanii jirtu. Maaloo irra deebi\'aa seenaa.';

  @override
  String get invalidPhone => 'Lakkoofsa bilbila harkaa Itoophiyaa galchaa, fakkeenyaaf 0911 234 567.';

  @override
  String get invalidPin => 'Lakkoofsa 6 galchaa.';

  @override
  String get pinsDiffer => 'PIN lamaan wal hin fakkaatan.';

  @override
  String get invalidOtp => 'Koodii lakkoofsa 6 galchaa.';

  @override
  String get mustAcceptTerms => 'Itti fufuuf haala tajaajilaa fudhadhaa.';

  @override
  String get navHome => 'Mana';

  @override
  String get navEkubs => 'Ekubota';

  @override
  String get navInbox => 'Ergaawwan';

  @override
  String get navProfile => 'Ani';

  @override
  String get retry => 'Irra deebi\'ii yaali';

  @override
  String get cancel => 'Dhiisi';

  @override
  String get confirm => 'Mirkaneessi';

  @override
  String get save => 'Olkaa\'i';

  @override
  String get close => 'Cufi';

  @override
  String get send => 'Ergi';

  @override
  String get seeAll => 'Hunda ilaali';

  @override
  String get emptyList => 'Ammaaf wanti tokkollee hin jiru.';

  @override
  String get offlineBanner => 'Interneetii hin qabdan. Odeeffannoo olkaa\'ame argisiisaa jirra.';

  @override
  String get signOut => 'Ba\'i';

  @override
  String get signOutEverywhere => 'Meeshaalee hunda irraa ba\'i';

  @override
  String get noteLabel => 'Yaada (dirqama miti)';

  @override
  String get dateLabel => 'Guyyaa';

  @override
  String get statusLabel => 'Haala';

  @override
  String homeGreeting(String name) {
    return 'Akkam, $name';
  }

  @override
  String get homeGreetingNoName => 'Akkam';

  @override
  String get overdue => 'Yeroon darbe';

  @override
  String get dueNow => 'Amma kaffalamuu qaba';

  @override
  String get toConfirm => 'Kaffaltiiwwan mirkanaa\'uu qaban';

  @override
  String get toConfirmHint =>
      'Miseensi tokko kaffaltii appii alatti raawwatame galmeesseera. Yoo maallaqa argattan qofa mirkaneessaa.';

  @override
  String get myEkubs => 'Ekubota koo';

  @override
  String get ekubsTitle => 'Ekubota koo';

  @override
  String get joinWithCode => 'Affeerraan makami';

  @override
  String organizedBy(String name) {
    return 'Qindeessaa: $name';
  }

  @override
  String membersCount(num count) {
    String _temp0 = intl.Intl.pluralLogic(count, locale: localeName, other: 'miseensota $count', one: 'miseensa 1');
    return '$_temp0';
  }

  @override
  String roundNumber(String number) {
    return 'Marsaa $number';
  }

  @override
  String get payNow => 'Kaffali';

  @override
  String get nothingToPay => 'Ammaaf kan kaffalamu hin jiru';

  @override
  String trackNow(String number, String total) {
    return 'Marsaa $number kan $total keessaa';
  }

  @override
  String trackRounds(String total) {
    return 'Marsaalee $total';
  }

  @override
  String trackMine(String number) {
    return 'Carraan keessan marsaa $number';
  }

  @override
  String get payoutPerRound => 'Maallaqa marsaa tokkoon kennamu';

  @override
  String get rounds => 'Marsaalee';

  @override
  String get members => 'Miseensota';

  @override
  String get payments => 'Kaffaltiiwwan';

  @override
  String get announcements => 'Beeksisota';

  @override
  String get rules => 'Seerota';

  @override
  String get recipient => 'Kan fudhatu';

  @override
  String get collected => 'Kan walitti qabame';

  @override
  String get actionConfirm => 'Miseensummaa mirkaneessi';

  @override
  String get actionExit => 'Ekub kana keessaa ba\'i';

  @override
  String get actionInvite => 'Miseensota affeeri';

  @override
  String get actionSubmit => 'Ilaalchaaf ergi';

  @override
  String get actionActivate => 'Ekub jalqabi';

  @override
  String get actionPostAnnouncement => 'Beeksisa maxxansi';

  @override
  String get actionCancel => 'Ekub haqi';

  @override
  String get confirmMembershipHint => 'Mirkaneessuudhaan seerota Ekub kanaa akkuma agarsiifametti fudhattu.';

  @override
  String get exitHint => 'Ekubni osoo hin jalqabin qofa ba\'uu dandeessu.';

  @override
  String get announcementTitle => 'Mata-duree';

  @override
  String get announcementBody => 'Ergaa';

  @override
  String contributionTitle(String number) {
    return 'Kaffaltii marsaa $number';
  }

  @override
  String get contributionsTitle => 'Kaffaltiiwwan';

  @override
  String get amountDue => 'Hanga kaffalamu';

  @override
  String get lateFee => 'Adabbii tursiisaa';

  @override
  String get totalDue => 'Waliigala kaffalamu';

  @override
  String get dueAt => 'Yeroo dhumaa';

  @override
  String get graceEndsAt => 'Yeroon dabalataa kan xumuramu';

  @override
  String payWith(String provider) {
    return '${provider}n kaffali';
  }

  @override
  String get payerAccount => 'Herrega kaffalu (lakkoofsa bilbilaa)';

  @override
  String get recordOffPlatform => 'Appii alatti kaffaleera';

  @override
  String get offPlatformHint =>
      'Ekubni kun maallaqa appii alatti walitti qaba. Akkuma waliigaltanitti walitti qabaaf kaffalaa, achii asitti galmeessaa; kan fudhatu ykn qindeessaan ni mirkaneessa.';

  @override
  String get paidAt => 'Guyyaa kaffalame';

  @override
  String get methodLabel => 'Akkamitti kaffaltan';

  @override
  String get methodCash => 'Maallaqa harkaa';

  @override
  String get methodBank => 'Dabarsa baankii';

  @override
  String get methodMobileMoney => 'Maallaqa moobaayilaa';

  @override
  String get referenceLabel => 'Lakkoofsa ragaa (dirqama miti)';

  @override
  String get paymentStarted =>
      'Kaffaltiin jalqabeera. Appii kaffaltii keessatti xumuraa; fuulli kun yeroo kaffaltiin xumuramu ni haaromfama.';

  @override
  String get paymentRecorded => 'Galmeeffameera. Erga mirkanaa\'ee booda ni lakkaa\'ama.';

  @override
  String get receipt => 'Nagahee';

  @override
  String get receiptNumber => 'Lakkoofsa nagahee';

  @override
  String get confirmReceived => 'Argadheera';

  @override
  String get denyReceived => 'Hin arganne';

  @override
  String payoutTitle(String number) {
    return 'Maallaqa marsaa $number';
  }

  @override
  String get confirmPayout => 'Maallaqa argadheera';

  @override
  String get reportPayoutMissing => 'Hin arganne';

  @override
  String get inboxTitle => 'Ergaawwan';

  @override
  String get markAllRead => 'Hunda akka dubbifameetti mallatteessi';

  @override
  String get joinTitle => 'Affeerraan makami';

  @override
  String get invitationCode => 'Koodii affeerraa ykn liinkii';

  @override
  String get preview => 'Dursa ilaali';

  @override
  String get acceptAndJoin => 'Fudhadhuu makami';

  @override
  String get agreementTitle => 'Waliigaltee';

  @override
  String get profileTitle => 'Ani';

  @override
  String kycLevel(String level) {
    return 'Sadarkaa mirkaneessaa $level';
  }

  @override
  String get sessions => 'Seensota banaman';

  @override
  String get devices => 'Meeshaalee amanamoo';

  @override
  String get thisDevice => 'Meeshaa kana';

  @override
  String get endSession => 'Xumuri';

  @override
  String get forgetDevice => 'Irraanfadhu';

  @override
  String get payoutAccounts => 'Herregoota maallaqa fudhatan';

  @override
  String get organizerDashboard => 'Fuula qindeessaa';

  @override
  String get outstanding => 'Kaffaltiiwwan hafan';

  @override
  String get stepUpTitle => 'Isin ta\'uu keessan mirkaneessaa';

  @override
  String get stepUpHint => 'Itti fufuuf PIN keessan galchaa.';

  @override
  String get errorOffline =>
      'Digital Ekub argachuu hin dandeenye. Interneetii keessan ilaalaa. Irra deebi\'anii yaaluun nagaa dha: wanti tokkollee si\'a lama hin raawwatamu.';

  @override
  String get errorTimeout =>
      'Digital Ekub deebii kennuuf yeroo dheeraa fudhate. Irra deebi\'anii yaaluun nagaa dha: wanti tokkollee si\'a lama hin raawwatamu.';

  @override
  String get errorUnknown => 'Wanti tokko dogoggoreera. Maaloo irra deebi\'aa yaalaa.';

  @override
  String get errorInvalidCredentials => 'Lakkoofsa bilbilaa ykn PIN dogoggoraa.';

  @override
  String get errorAccountLocked => 'Yaaliin dogoggoraa baay\'ateera. Herregni keessan yeroof cufameera.';

  @override
  String get errorAccountSuspended => 'Herregni kun dhaabbateera. Deeggarsa qunnamaa.';

  @override
  String get errorOtpInvalid => 'Koodiin sun sirrii miti.';

  @override
  String get errorOtpExpired => 'Yeroon koodii sanaa darbeera. Haaraa gaafadhaa.';

  @override
  String get errorOtpAttempts => 'Koodiiwwan dogoggoraa baay\'ataniiru. Haaraa gaafadhaa.';

  @override
  String get errorOtpResend => 'Koodii biraa gaafachuu dura xiqqoo eegaa.';

  @override
  String get errorPhoneRegistered => 'Lakkoofsi bilbilaa kun herrega qaba. Kanaa mannaa seenaa.';

  @override
  String get errorWeakPin => 'PIN sun salphaatti tilmaamama. Lakkoofsota irra deddeebi\'an ykn walitti aanan dhiisaa.';

  @override
  String get errorInvalidPhone => 'Lakkoofsi bilbilaa sun sirrii miti.';

  @override
  String get errorRateLimited => 'Yaaliin baay\'ateera. Daqiiqaa muraasa eegaatii irra deebi\'aa yaalaa.';

  @override
  String get errorStepExpired => 'Yeroon tarkaanfii kanaa darbeera. Maaloo jalqabaa jalqabaa.';

  @override
  String get errorSessionRevoked => 'Herrega irraa baatanii jirtu. Maaloo irra deebi\'aa seenaa.';

  @override
  String get errorKycLevel => 'Dura eenyummaa keessan sadarkaa olaanaatti mirkaneessaa.';

  @override
  String get errorGroupFull => 'Ekubni kun guuteera.';

  @override
  String get errorAlreadyMember => 'Duraanuu miseensa Ekub kanaa ti.';

  @override
  String get errorInvitationNotFound => 'Affeerraan sun hin argamne.';

  @override
  String get errorInvitationExpired => 'Yeroon affeerraa sanaa darbeera. Qindeessaa haaraa gaafadhaa.';

  @override
  String get errorAgreementChanged => 'Erga isin bantanii seerotni jijjiiramaniiru. Irra deebi\'aa ilaalaa.';

  @override
  String get errorAlreadySettled => 'Kaffaltiin kun duraanuu kaffalameera.';

  @override
  String get errorPaymentInProgress => 'Kaffaltiin kanaaf godhamu duraanuu adeemsa irra jira.';

  @override
  String get errorProviderUnavailable => 'Tajaajilli kaffaltii sun amma hin jiru. Booda yaalaa.';

  @override
  String get errorExitNotAllowed => 'Seerotni Ekub kanaa amma ba\'uu hin hayyaman.';

  @override
  String get errorUnavailable => 'Digital Ekub hojiin baay\'ateera. Yeroo muraasa booda yaalaa.';

  @override
  String get errorValidation => 'Iddoowwan mallattoo qaban ilaalaa.';

  @override
  String get errorNotFound => 'Kun hin argamne. Haqamee ta\'uu danda\'a.';

  @override
  String get errorForbidden => 'Kana gochuu hin dandeessan.';

  @override
  String get errorInProgress => 'Kun duraanuu hojjetamaa jira. Yeroo muraasa booda ilaalaa.';

  @override
  String get errorPayoutsPaused => 'Maallaqni kennamu yeroof dhaabbateera. Maallaqni keessan nagaa dha.';

  @override
  String get errorAttestationClosed => 'Kaffaltiin kun asitti mirkanaa\'uu hin danda\'u.';

  @override
  String get ruleFrequency => 'Hammam yeroo';

  @override
  String get ruleMaxMembers => 'Miseensota';

  @override
  String get ruleStart => 'Kan jalqabu';

  @override
  String get ruleGrace => 'Yeroo dabalataa';

  @override
  String ruleGraceHours(String hours) {
    return 'Sa\'aatii $hours';
  }

  @override
  String get rulePayoutOrder => 'Tartiiba maallaqa fudhachuu';

  @override
  String get ruleCollector => 'Kan walitti qabu';

  @override
  String get ruleShortfall => 'Yoo marsaan hir\'ate';

  @override
  String get ruleMinKyc => 'Mirkaneessa xiqqaa';

  @override
  String get onboardSkip => 'Darbi';

  @override
  String get onboardNext => 'Itti aanu';

  @override
  String get onboardHaveAccount => 'Duraanuu herrega qaba';

  @override
  String onboardStep(String number, String total) {
    return 'Fuula $number kan $total keessaa';
  }

  @override
  String get onboardCircleTitle => 'Namoota amanattan waliin qusadhaa';

  @override
  String get onboardCircleBody =>
      'Ekubni garee miseensotaa marsaa hundatti hanga walfakkaataa galchanii ti. Seerotni si\'a tokko waliigalamu, namni hundis ni arga.';

  @override
  String get onboardRecordTitle => 'Kaffaltiin hundi ni galmeeffama';

  @override
  String get onboardRecordBody =>
      'Kaffalaa, achii nagahee keessan dabalaa. Walitti qabaan ni mirkaneessa, gareenis eenyu marsaa kana akka kaffale ni arga.';

  @override
  String get onboardPotTitle => 'Namni hundi si\'a tokko maallaqa fudhata';

  @override
  String get onboardPotBody =>
      'Marsaa hundatti miseensa tokko, akka gareen walii galeetti ykn carraa ifa ta\'een kan namni kamiyyuu mirkaneessuu danda\'u.';

  @override
  String get guideLoginTitle => 'Bilbila keessaniin seenaa';

  @override
  String get guideLoginBody => 'Lakkoofsa bilbilaa ittiin galmoofte fi PIN lakkoofsa 6 keessan galchaa.';

  @override
  String get guideLoginNewPhoneTitle => 'Bilbilli haaraan koodii argata';

  @override
  String get guideLoginNewPhoneBody =>
      'Yeroo jalqabaaf bilbila tokko irratti yoo seentan, isin ta\'uu keessan mirkaneessuuf koodii SMS\'n ni ergina.';

  @override
  String get guideLoginForgotTitle => 'PIN dagattanii?';

  @override
  String get guideLoginForgotBody =>
      'Liinkii qabduu gadii fayyadamaa. Koodii SMS\'n ergina, isinis PIN haaraa filattu.';

  @override
  String get guideRegisterTitle => 'Lakkoofsa bilbila keessaniin jalqabaa';

  @override
  String get guideRegisterBody =>
      'Lakkoofsi kun kan keessan ta\'uu mirkaneessuuf koodii SMS\'n ni ergina. Tarkaanfii gaggabaaboo sadii qofa.';

  @override
  String get guideRegisterPinTitle => 'Achii PIN filadhaa';

  @override
  String get guideRegisterPinBody =>
      'Lakkoofsa jaha isin qofti beektan. Seenuu fi kaffaltii mirkaneessuuf itti fayyadamtu.';

  @override
  String get guideResetTitle => 'PIN haaraa filadhaa';

  @override
  String get guideResetBody =>
      'Lakkoofsa bilbila keessanii galchaa. Koodii SMS booda PIN haaraa filattu; Ekubotni fi maallaqni keessan akkuma jiranitti hafu.';

  @override
  String get guidePayTitle => 'Kan isin irra jiru';

  @override
  String get guidePayBody =>
      'Hanga marsaa kanaa fi yeroo inni kaffalamuu qabu. Adabbiin tursiisaa kan dabalamu erga yeroon dabalataa xumuramee qofa.';

  @override
  String get guidePayHowTitle => 'Karaa barbaaddaniin kaffalaa';

  @override
  String get guidePayHowBody =>
      'Waallettii keessan mallattoo isaatiin filadhaatii lakkoofsa bilbila isaa galchaa. Achii appii waallettii sanaa keessatti kaffaltii hayyamaa.';

  @override
  String get guidePayReceiptTitle => 'Nagahee keessan';

  @override
  String get guidePayReceiptBody =>
      'Erga kaffaltiin mirkanaa\'ee nagaheen asitti mul\'ata. Irra deebi\'anii yaaluun nagaa dha: wanti tokkollee si\'a lama hin kaffalamu.';

  @override
  String get reportProblem => 'Rakkoo gabaasi';

  @override
  String get payWithWhich => 'Ittiin kaffali';

  @override
  String feeNote(String fee) {
    return 'Kaffaltiin tajaajilaa $fee ni dabalama.';
  }

  @override
  String get openPaymentPage => 'Fuula kaffaltii bani';

  @override
  String get guidePaymentsTitle => 'Kaffaltiiwwan keessan hunda';

  @override
  String get guidePaymentsBody =>
      'Waan ilaaluu barbaaddan filadhaa: amma kan kaffalamu, kan yeroon darbe, kan hojjetamaa jiru ykn kan kaffalame.';

  @override
  String get guidePaymentsRowTitle => 'Kaffaluuf tokko banaa';

  @override
  String get guidePaymentsRowBody => 'Tarreen tokko marsaa Ekub tokkoo ti. Kaffaluuf ykn nagahee ilaaluuf tuqaa.';

  @override
  String get processing => 'Hojjetamaa jira';

  @override
  String get paidWord => 'Kaffalameera';

  @override
  String get all => 'Hunda';

  @override
  String get paymentsNone => 'Asitti wanti tokkollee hin jiru.';

  @override
  String get guideDiscoverTitle => 'Ekub barbaadaa';

  @override
  String get guideDiscoverBody =>
      'Maqaan barbaadaa, ykn hammam yeroo kaffaluu akka barbaaddan filadhaa. Qindeessitootni mirkanaa\'an mallattoo cuquliisaa qabu.';

  @override
  String get guideDiscoverCardTitle => 'Ilaalcha tokkoon walbira qabaa';

  @override
  String get guideDiscoverCardBody =>
      'Kan kaffaltan, maallaqa walii galaa halluu keelloon, iddoowwan hafan fi guyyaa jalqabaa. Seerota guutuuf tokko tuqaa.';

  @override
  String get discoverTitle => 'Ekub barbaadi';

  @override
  String get discoverSearch => 'Maqaan barbaadi';

  @override
  String get discoverVerified => 'Qindeessaa mirkanaa\'e';

  @override
  String get myRequests => 'Gaaffiiwwan keessan';

  @override
  String get requestWaiting => 'Qindeessaa eeggachaa jira';

  @override
  String requestWaitlist(String number) {
    return 'Tarree eegumsaa irra, lakkoofsa $number';
  }

  @override
  String get requestWithdrawn => 'Gaaffiin deebi\'eera.';

  @override
  String get requestWithdraw => 'Deebisi';

  @override
  String get discoverOpen => 'Makamuuf banaa';

  @override
  String get discoverNone => 'Ekubni walsimu hin jiru';

  @override
  String get discoverNoneBody => 'Maqaa biraa yaalaa ykn calalii tokko haqaa.';

  @override
  String get youPay => 'Kan kaffaltan';

  @override
  String get potLabel => 'Maallaqa walii galaa';

  @override
  String placesLeft(String left, String total) {
    return 'Iddoowwan $total keessaa $left hafaniiru';
  }

  @override
  String startsOn(String date) {
    return '$date jalqaba';
  }

  @override
  String get guideJoinPotTitle => 'Kan argattan';

  @override
  String get guideJoinPotBody =>
      'Maallaqa walii galaa yeroo carraa keessanii argattan, fi kan marsaa hundatti kaffaltan.';

  @override
  String get guideJoinRulesTitle => 'Seerota';

  @override
  String get guideJoinRulesBody =>
      'Isaanii fi waliigaltee dubbisaa. Makamuuf gaafachuun isaan fudhachuu keessan agarsiisa.';

  @override
  String get guideJoinCheckTitle => 'Makamuu dandeessuu?';

  @override
  String get guideJoinCheckBody =>
      'Ulaagaa hunda isiniif ni ilaalla. Yoo hundi mallattoo qabaate, makamuuf gaafachuu dandeessu; qindeessaan deebii kenna.';

  @override
  String get canIJoin => 'Makamuu dandeessuu?';

  @override
  String get askToJoin => 'Makamuuf gaafadhu';

  @override
  String get verifyId => 'Waraqaa eenyummaa koo mirkaneessi';

  @override
  String get applyHint => 'Qindeessaan maqaa keessan, sadarkaa mirkaneessaa fi Ekubota meeqa akka xumurtan ni arga.';

  @override
  String get applyMessage => 'Ergaa qindeessaaf';

  @override
  String get optional => 'dirqama miti';

  @override
  String get applySent => 'Gaaffiin ergameera. Qindeessaan deebii ni kenna.';

  @override
  String get orderJoin => 'Tartiiba miseensotni itti makamaniin';

  @override
  String get orderMine => 'Qindeessaan tartiiba murteessa';

  @override
  String get orderAgreed => 'Miseensotni irratti waliigalu';

  @override
  String get collectTurn => 'Kallattiin nama carraan isaa ta\'eef kaffalama';

  @override
  String get collectOrganizer => 'Qindeessaan walitti qaba';

  @override
  String get shortWait => 'Maallaqni hanga namni hundi kaffalutti eega';

  @override
  String get shortPart => 'Yoo miseensotni waliigalan, kan gale ni kennama';

  @override
  String get shortCover => 'Qindeessaan hir\'ina guuta';

  @override
  String get guideDisputesTitle => 'Rakkoowwan haqaan furaman';

  @override
  String get guideDisputesBody =>
      'Kaffaltiin, maallaqni walii galaa ykn Ekubni yoo dogoggore asitti gabaasaa. Gareen keenya dhimma hunda ni qorata.';

  @override
  String get guideDisputesNewTitle => 'Rakkoo gabaasaa';

  @override
  String get guideDisputesNewBody => 'Waan ta\'e himaa, suuraa akka SMS ykn nagahee dabalaa. Asitti deebii kennina.';

  @override
  String get disputesTitle => 'Rakkoowwan';

  @override
  String get disputeNew => 'Rakkoo gabaasi';

  @override
  String get disputesIntro =>
      'Kaffaltii, maallaqa walii galaa ykn Ekub irratti rakkoon jiraa? Nutti himaa, nis qoranna.';

  @override
  String get disputesNone => 'Rakkoon gabaafame hin jiru';

  @override
  String get disputesNoneBody => 'Wanti tokko yoo dogoggore asitti gabaasaa.';

  @override
  String get disputeByYou => 'Isiniin kan gabaafame';

  @override
  String get disputeAboutYou => 'Waa\'ee keessan';

  @override
  String atLeastChars(int count) {
    return 'Yoo xiqqaate qubee $count barreessaa.';
  }

  @override
  String get disputeSent => 'Ergameera. Asitti deebii kennina.';

  @override
  String get disputeWhat => 'Waa\'ee maalii?';

  @override
  String get disputeWhichEkub => 'Ekub kamii?';

  @override
  String get disputeNoEkub => 'Ekub tokko qofa miti';

  @override
  String get disputeTell => 'Maaltu ta\'e?';

  @override
  String get disputeTellHint => 'Guyyaa, hanga fi maqaan baay\'ee nu gargaaru.';

  @override
  String get disputePhoto => 'Suuraa';

  @override
  String get disputePhotoHint => 'Akka SMS kaffaltii ykn nagahee.';

  @override
  String get saving => 'Olkaa\'aa jira…';

  @override
  String get guideDisputeTalkTitle => 'Marii';

  @override
  String get guideDisputeTalkBody =>
      'Ergaawwan keessan mirga irra, kan keenya bitaa irra jiru. Murtoon keenya gubbaa irratti magariisaan mul\'ata.';

  @override
  String get guideDisputeActTitle => 'Itti dabalaa';

  @override
  String get guideDisputeActBody =>
      'Hanga dhimmichi cufamutti yeroo kamiyyuu ergaa barreessuu ykn faayilii dabaluu dandeessu.';

  @override
  String disputeAnswerBy(String date) {
    return 'Hanga ${date}tti deebii kennuuf yaalla';
  }

  @override
  String get disputeDecision => 'Murtoo keenya';

  @override
  String get you => 'Isin';

  @override
  String get otherSide => 'Digital Ekub';

  @override
  String get disputeFiles => 'Faayiloota';

  @override
  String get fileYours => 'Isiniin kan dabalame';

  @override
  String get fileTheirs => 'Warra biraan kan dabalame';

  @override
  String get disputeWrite => 'Barreessi';

  @override
  String get disputeAddFile => 'Faayilii dabali';

  @override
  String get disputeWithdraw => 'Deebisi';

  @override
  String get message => 'Ergaa';

  @override
  String get sent => 'Ergameera.';

  @override
  String get disputeWithdrawHint => 'Dhimmicha cufnee qorachuu dhiifna. Booda irra deebi\'anii gabaasuu dandeessu.';

  @override
  String get fileWhat => 'Faayiliin kun maali?';

  @override
  String get disputeAddToCase => 'Dhimmichatti dabali';

  @override
  String get confirmedPlace => 'Iddoon keessan mirkanaa\'eera.';

  @override
  String get activateHint =>
      'Marsaan jalqabaa jalqaba, miseensotnis kaffaluu danda\'u. Seerotni sagalee malee hin jijjiiraman.';

  @override
  String get activated => 'Ekubni jalqabeera.';

  @override
  String get actionOpen => 'Makamuuf bani';

  @override
  String get openHint => 'Miseensotni isin affeertan ni makamu. Hanga inni jalqabutti seerota jijjiiruu dandeessu.';

  @override
  String get submitHint => 'Akka warri biroo argatanii makamuuf gaafatan ni tarreeffama.';

  @override
  String get submitted => 'Xumurameera. Miseensotni amma makamuu danda\'u.';

  @override
  String get left => 'Ekub keessaa baatanii jirtu.';

  @override
  String get cancelHint => 'Ekubni nama hundaaf xumurama. Miseensotni sababa isaa ni beeksifamu.';

  @override
  String get reason => 'Sababa';

  @override
  String get cancelled => 'Ekubni haqameera.';

  @override
  String get announceHint => 'Miseensi hundi ergaawwan isaa keessatti argata.';

  @override
  String get invitationReady => 'Affeerraan qophaa\'eera';

  @override
  String get invitationShare => 'Koodii ykn liinkii kana namoota affeertaniif ergaa.';

  @override
  String get copied => 'Garagalfameera.';

  @override
  String get copy => 'Garagalchi';

  @override
  String get inviteCode => 'Koodii qooddachuuf';

  @override
  String get inviteCodeBody => 'Namni koodii qabu kamiyyuu, hanga lakkoofsa filattanitti makamuu danda\'a.';

  @override
  String get invitePhone => 'Nama tokko bilbilaan';

  @override
  String get invitePhoneBody => 'Nama lakkoofsa kana qabu qofatu fayyadamuu danda\'a. SMS ni argata.';

  @override
  String get inviteCreate => 'Affeerraa uumi';

  @override
  String get actionPositions => 'Tartiiba maallaqa fudhachuu kaa\'i';

  @override
  String get positionsJoinHint => 'Miseensotni tartiiba itti makamaniin carraa argatu.';

  @override
  String get positionsJoin => 'Tartiiba makamuu fayyadami';

  @override
  String get positionsSet => 'Tartiibni olkaa\'ameera.';

  @override
  String get choose => 'Filadhu';

  @override
  String get positionsTwice => 'Carraan tokko miseensa tokkoof qofa kennama.';

  @override
  String get positionsSave => 'Tartiiba olkaa\'i';

  @override
  String get proposeNothing => 'Yoo xiqqaate gatii tokko jijjiiraa.';

  @override
  String get proposeSent => 'Yaadni ergameera. Miseensotni amma sagalee kennuu danda\'u.';

  @override
  String get actionProposeRule => 'Jijjiirraa seeraa yaadi';

  @override
  String get proposeHint => 'Jijjiirraan kan hojii irra oolu yoo miseensotni gahaan fudhatan qofa.';

  @override
  String get eachPays => 'Miseensi hundi kaffala';

  @override
  String get birr => 'birr';

  @override
  String get extraTime => 'Yeroo dabalataa';

  @override
  String get hoursUnit => 'sa\'aatii';

  @override
  String get potAfter => 'Maallaqni kan kennamu booda';

  @override
  String get daysUnit => 'guyyaa';

  @override
  String get whoMustAgree => 'Eenyutu waliigaluu qaba';

  @override
  String get consentAll => 'Miseensa hunda';

  @override
  String get consentMost => 'Miseensota harka sadii keessaa lama';

  @override
  String get proposeSend => 'Sagaleef ergi';

  @override
  String roleChanged(String name, String role) {
    return '$name amma $role dha.';
  }

  @override
  String removeMemberTitle(String name) {
    return '$name haqamuu?';
  }

  @override
  String get removeMemberHint => 'Ekub keessaa ba\'anii ergaan beeksifamu.';

  @override
  String get removeMember => 'Haqi';

  @override
  String get memberRemoved => 'Miseensi haqameera.';

  @override
  String requestAccepted(String name) {
    return '$name amma makamuu danda\'a.';
  }

  @override
  String get declineRequest => 'Gaaffii kana didduu?';

  @override
  String get decline => 'Didi';

  @override
  String get requestDeclined => 'Gaaffiin didameera.';

  @override
  String get guideFormPotTitle => 'Akka walitti ida\'amu ilaalaa';

  @override
  String get guideFormPotBody =>
      'Akkuma deebii kennitaniin, kun maallaqa walii galaa marsaa hundaa fi yeroo marsaan jalqabaa fi dhumaa ta\'u agarsiisa.';

  @override
  String get guideFormBasicsTitle => 'Gaaffiiwwan ijoo';

  @override
  String get guideFormBasicsBody =>
      'Maqaa, miseensi tokko hammam akka kaffalu, miseensota meeqa fi hammam yeroo. Kanumatu caalaa.';

  @override
  String get guideFormMoreTitle => 'Qindaa\'ina dabalataa';

  @override
  String get guideFormMoreBody =>
      'Yeroon dhumaa, adabbiin tursiisaa fi tartiibni maallaqa fudhachuu deebii Ekubota baay\'ee ta\'u qabu. Jijjiiruuf kana banaa.';

  @override
  String get guideFormAgreementTitle => 'Waliigaltee';

  @override
  String get guideFormAgreementBody =>
      'Deebii keessan irraa isiniif barreeffame. Miseensi hundi barreeffama kana sirritti dubbisee fudhata. Jijjiiruu dandeessu.';

  @override
  String get ekubEditTitle => 'Ekub gulaali';

  @override
  String get ekubNewTitle => 'Ekub haaraa';

  @override
  String get errName => 'Maqaa yoo xiqqaate qubee 3 qabu kennaa.';

  @override
  String get errAmount => 'Hanga birriin galchaa, fakkeenyaaf 500.';

  @override
  String get errMembers => 'Lakkoofsa 2 hanga 500 galchaa.';

  @override
  String get errStartDate => 'Guyyaa boruu irraa jalqabu filadhaa.';

  @override
  String get errTime => 'Yeroo filadhaa.';

  @override
  String get errDailySameDay => 'Ekub guyyaa guyyaaf kaffaltiin guyyuma sana kaffalamuu qaba.';

  @override
  String errDaysRange(String max) {
    return 'Guyyaa 0 fi $max gidduu.';
  }

  @override
  String errRange(String min, String max) {
    return '$min fi $max gidduu.';
  }

  @override
  String get errPercent => 'Dhibbeentaa 0 fi 100 gidduu.';

  @override
  String get errMinAge => 'Umurii 18 fi 100 gidduu.';

  @override
  String get errAgreement => 'Akka namni hundi waan tokko irratti waliigaluuf yoo xiqqaate qubee 50 barreessaa.';

  @override
  String get errCheckFields => 'Maaloo iddoowwan diimaan mallatteeffaman ilaalaa.';

  @override
  String get saved => 'Olkaa\'ameera.';

  @override
  String get ekubCreated => 'Ekubni keessan qophaa\'eera. Amma miseensota affeeraa.';

  @override
  String get errPlanLimit => 'Karoorri keessan kana hin hayyamu. Fuula keessan irraa karoora guddaa filadhaa.';

  @override
  String get errOutOfRange => 'Gatiin kun kan hayyamamuun ala.';

  @override
  String get errCheckThis => 'Maaloo kana ilaalaa.';

  @override
  String get firstPaymentDue => 'Kaffaltii jalqabaa';

  @override
  String get lastRoundStarts => 'Marsaan dhumaa kan jalqabu';

  @override
  String get formBasics => 'Bu\'uuraalee';

  @override
  String get ekubName => 'Maqaa';

  @override
  String get ekubNameHint => 'Fakkeenyaaf \"Daldaltoota Merkaatoo\" ykn \"Ekub Maatii\"';

  @override
  String get ekubPurpose => 'Maaliif akka ta\'e';

  @override
  String get whoCanFind => 'Eenyutu makamuu danda\'a';

  @override
  String get visPrivate => 'Namoota ani affeeru qofa';

  @override
  String get visPrivateBody => 'Miseensotni koodii affeerraa keessaniin makamu.';

  @override
  String get visPublic => 'Namni kamiyyuu gaafachuu danda\'a';

  @override
  String get visPublicBody =>
      'Ekub barbaadi keessatti tarreeffama. Gaaffii hunda isintu fudhata. Mirkaneessa eenyummaa guutuu barbaada.';

  @override
  String get formMoney => 'Maallaqa fi yeroo';

  @override
  String get memberCount => 'Miseensota';

  @override
  String get memberCountHint => 'Lakkoofsa marsaaleetis';

  @override
  String get firstRoundStarts => 'Marsaan jalqabaa kan jalqabu';

  @override
  String get payBefore => 'Dura kaffali';

  @override
  String get whoCollects => 'Maallaqni eessa deema';

  @override
  String get collectTurnBody => 'Miseensotni nama carraan isaa ta\'eef kaffalu. Namni maallaqa qabatu hin jiru.';

  @override
  String get collectOrganizerBody => 'Miseensotni isiniif kaffalu, isinis maallaqa walii galaa dabarsitu.';

  @override
  String get formMore => 'Qindaa\'ina dabalataa';

  @override
  String get formMoreHint => 'Yeroo dhumaa, adabbii tursiisaa, tartiiba maallaqa fudhachuu';

  @override
  String get daysToPay => 'Guyyaa kaffaluuf';

  @override
  String get unpaidAfter => 'Akka hin kaffalamneetti kan lakkaa\'amu booda';

  @override
  String get orderJoinBody => 'Kan dursee makame dursee fudhata.';

  @override
  String get orderMineBody => 'Eenyu marsaa kam akka fudhatu isintu filata.';

  @override
  String get orderAgreedBody => 'Miseensotni tartiiba irratti waliin waliigalu.';

  @override
  String get ifUnpaid => 'Yoo namni tokko hin kaffalle';

  @override
  String get shortWaitBody => 'Maallaqni kan kennamu yoo namni hundi kaffale qofa. Baay\'ee nagaa dha.';

  @override
  String get shortPartBody => 'Yoo miseensotni waliigalan, kan fudhatu waan gale argata.';

  @override
  String get shortCoverBody => 'Kutaa hafe isintu kaffaltee booda walitti qabdu.';

  @override
  String get feeNone => 'Hin jiru';

  @override
  String get feeFixed => 'Murtaa\'aa';

  @override
  String get feePercent => 'Dhibbeentaa';

  @override
  String get feeAmount => 'Adabbii tursiisaa';

  @override
  String get levelBasic => 'Mirkaneessa eenyummaa bu\'uuraa';

  @override
  String get levelFull => 'Mirkaneessa eenyummaa guutuu';

  @override
  String get minAge => 'Umurii xiqqaa';

  @override
  String get yearsUnit => 'waggaa';

  @override
  String get approveEach => 'Miseensa hunda osoo hin makamin dura nan raggaasisa';

  @override
  String get whatAppDoes => 'Appiin maal hojjeta';

  @override
  String get modeTracking => 'Galmee qabata';

  @override
  String get modeTrackingBody =>
      'Maallaqni akkuma duraan isin gidduu socha\'a. Appiin eenyu akka kaffalee fi eenyu akka fudhate galmeessa.';

  @override
  String get modeCollect => 'Walitti qabee ni kenna';

  @override
  String get modeCollectBody => 'Miseensotni appiin kaffalu, maallaqni walii galaas herrega kan fudhatuutti ergama.';

  @override
  String get agreementEmpty => 'Hanga fi miseensota guutaa, waliigalteen isiniif ni barreeffama.';

  @override
  String get agreementOwn => 'Kana ofii keessaniin barreessitan.';

  @override
  String get agreementAuto => 'Deebii keessan irraa barreeffame. Akkuma jijjiirtaniin ni haaromfama.';

  @override
  String get agreementRewrite => 'Deebii koo irraa irra deebi\'ii barreessi';

  @override
  String get rulesLocked => 'Ekubni jalqabeera, kanaaf seerotni kun sagalee miseensotaatiin qofa jijjiiramu.';

  @override
  String get couldNotSave => 'Olkaa\'uu hin dandeenye';

  @override
  String get ekubCreateHint => 'Hanga Ekubni jalqabutti waan hunda jijjiiruu dandeessu.';

  @override
  String get guideEkubPotTitle => 'Maallaqa walii galaa';

  @override
  String get guideEkubPotBody =>
      'Kan miseensi tokko marsaa hundatti argatu. Saanduqotni marsaalee dha: kan mallattoo qaban kennamaniiru, kan adiin amma, kan marsaan marfame carraa keessan.';

  @override
  String get guideEkubActionsTitle => 'Tarkaanfii keessan itti aanu';

  @override
  String get guideEkubActionsBody =>
      'Wanti tokko yoo isin eeggate, akka iddoo mirkaneessuu ykn miseensota affeeruu, qabduun isaa asitti mul\'ata.';

  @override
  String get guideEkubTabsTitle => 'Waa\'ee Ekub kanaa hunda';

  @override
  String get guideEkubTabsBody =>
      'Marsaalee, kaffaltiiwwan keessan, miseensota, beeksisota fi seerota namni hundi irratti waliigale gidduu sochoosaa.';

  @override
  String get guideEkubMoreTitle => 'Dabalata';

  @override
  String get guideEkubMoreBody =>
      'Gulaaluun, tartiibni maallaqa fudhachuu, beeksisni, ba\'uu fi rakkoo gabaasuun baafata kana keessa jiru.';

  @override
  String get actionEdit => 'Bal\'ina gulaali';

  @override
  String get organizerTools => 'Gabaasaalee fi kan irra jiru';

  @override
  String get more => 'Dabalata';

  @override
  String get confirmNeeded => 'Waliigaltee dubbisaatii iddoo keessan mirkaneessaa.';

  @override
  String get roundsNone => 'Ammaaf marsaan hin jiru';

  @override
  String get roundsNoneBody => 'Marsaaleen yeroo Ekubni jalqabu mul\'atu.';

  @override
  String get myPayments => 'Kaffaltiiwwan koo';

  @override
  String get payoutsTitle => 'Maallaqa kenname';

  @override
  String get memberNotConfirmed => 'Ammaaf hin mirkanoofne';

  @override
  String get makeMember => 'Miseensa godhi';

  @override
  String get makeAdmin => 'Gargaaraa godhi';

  @override
  String get joinRequests => 'Gaaffiiwwan makamuu';

  @override
  String get joinRequestsNone => 'Gaaffiin eeggatu hin jiru.';

  @override
  String ekubsFinished(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Ekubota $count xumuramaniiru',
      one: 'Ekub 1 xumurameera',
      zero: 'Ekubni xumurame hin jiru',
    );
    return '$_temp0';
  }

  @override
  String get accept => 'Fudhadhu';

  @override
  String get invitationsOpen => 'Affeerraawwan banaa';

  @override
  String get invitationCodeLabel => 'Koodii';

  @override
  String invitationUses(String used, String max) {
    return '$max keessaa $used fayyadamameera';
  }

  @override
  String expiresOn(String date) {
    return '$date xumurama';
  }

  @override
  String get invitationRevoked => 'Affeerraan deebi\'eera.';

  @override
  String get withdraw => 'Deebisi';

  @override
  String get announcementsNone => 'Ammaaf beeksisni hin jiru.';

  @override
  String get ruleChanges => 'Jijjiirraawwan yaadaman';

  @override
  String get ruleChanged => 'Jijjiirraa';

  @override
  String get votes => 'Sagalee';

  @override
  String votesTally(String accepted, String rejected, String eligible) {
    return '$accepted eeyyee · $rejected lakki · $eligible keessaa';
  }

  @override
  String get expiresAt => 'Sagaleen kan xumuramu';

  @override
  String get yourVote => 'Sagalee keessan';

  @override
  String get voteSaved => 'Sagaleen keessan olkaa\'ameera.';

  @override
  String get guideEkubsStartTitle => 'Karaa jalqabuu sadii';

  @override
  String get guideEkubsStartBody =>
      'Ekub ofii keessanii uumaa, koodii affeerraan makamaa, ykn Ekub ummataa barbaadaatii makamuuf gaafadhaa.';

  @override
  String get guideEkubsListTitle => 'Ekubota keessan';

  @override
  String get guideEkubsListBody =>
      'Tokkoon tokkoon isaa haala isaa, miseensota isaa fi miseensi tokko hammam akka kaffalu agarsiisa.';

  @override
  String get ekubCreate => 'Uumi';

  @override
  String get joinShort => 'Makami';

  @override
  String get organizeLockedBody =>
      'Ekub uumuuf dura waraqaa eenyummaa keessan mirkaneessaa. Daqiiqaa muraasa qofa fudhata.';

  @override
  String get ekubsNone => 'Ammaaf Ekubni hin jiru';

  @override
  String get ekubsNoneBody => 'Tokko uumaa, koodiin makamaa ykn tokko barbaadaatii makamuuf gaafadhaa.';

  @override
  String get guideRoundTitle => 'Marsaa kana';

  @override
  String get guideRoundBody => 'Eenyu maallaqa walii galaa akka fudhatu, hammam akka gale fi yeroo dhumaa.';

  @override
  String get guideRoundPaidTitle => 'Eenyutu kaffale';

  @override
  String get guideRoundPaidBody => 'Mallattoon kaffalamuu agarsiisa; diimni tursiisuu agarsiisa.';

  @override
  String potGoesTo(String name) {
    return 'Maallaqni walii galaa gara $name deema';
  }

  @override
  String collectedOf(String amount) {
    return '$amount keessaa walitti qabame';
  }

  @override
  String paidCount(String paid, String total) {
    return '$total keessaa $paid kaffalaniiru';
  }

  @override
  String get payoutRequest => 'Maallaqa walii galaa kenni';

  @override
  String get whoPaid => 'Eenyutu kaffale';

  @override
  String paidOn(String date) {
    return '$date kaffalame';
  }

  @override
  String get lateWord => 'Tursiise';

  @override
  String get notYet => 'Ammaaf hin jiru';

  @override
  String get handedOverHow => 'Akkamitti dabarfame?';

  @override
  String get handedOverHint => 'Kan fudhatu akka argate mirkaneessuu ni gaafatama.';

  @override
  String get payoutRequestSend => 'Kennaa maallaqaa galmeessi';

  @override
  String get guideHomeWelcomeTitle => 'Baga gara Digital Ekub dhuftan';

  @override
  String get guideHomeWelcomeBody =>
      'Daawwannaan gabaabaan kun isin naanneessa. Darbuu dandeessu, yeroo kamiyyuu qabduu ? tiin irra deebi\'anii banuu dandeessu.';

  @override
  String get guideHomePayTitle => 'Kan amma kaffaltan';

  @override
  String get guideHomePayBody =>
      'Kaffaltiin keessan itti aanu hanga fi yeroo isaa waliin halluu keelloon asitti mul\'ata. Kaffaluuf Kaffali tuqaa.';

  @override
  String get guideHomeEkubsTitle => 'Ekubota keessan';

  @override
  String get guideHomeEkubsBody =>
      'Ekubota isin keessa jirtan hunda. Marsaalee, miseensota fi carraa eenyuu akka ta\'e ilaaluuf tokko tuqaa.';

  @override
  String get guideHomeNavTitle => 'Naanna\'aa';

  @override
  String get guideHomeNavBody => 'Sarara gadii fayyadamaa: Mana, Ekubota keessan, ergaawwan keessan fi fuula keessan.';

  @override
  String get guideInboxTitle => 'Ergaawwan keessan';

  @override
  String get guideInboxBody => 'Yaadachiisni, nagaheen fi oduun Ekubota keessanii asitti dhufu.';

  @override
  String get guideInboxReadTitle => 'Tarree qulqulleessaa';

  @override
  String get guideInboxReadBody => 'Erga ilaaltanii booda hunda akka dubbifameetti mallatteessaa.';

  @override
  String get guideJoinCodeTitle => 'Affeerraa keessan';

  @override
  String get guideJoinCodeBody =>
      'Koodii qindeessaan isiniif erge barreessaa, ykn liinkii maxxansaa. Achii Dursa ilaali tuqaa.';

  @override
  String get guideJoinReadTitle => 'Osoo hin makamin dura dubbisaa';

  @override
  String get guideJoinReadBody =>
      'Hanga, maallaqa walii galaa fi waliigaltee ni argitu. Makamuun akkuma agarsiifametti fudhachuu keessan agarsiisa.';

  @override
  String get joinAgreeHint => 'Makamuudhaan seerota fi waliigaltee olii fudhattu.';

  @override
  String get guideOrgTitle => 'Ekub isin qindeessitan hunda';

  @override
  String get guideOrgBody =>
      'Marsaa kanatti hammam akka gale, fi waan isin barbaachisu: kaffaltii tursiise, gaaffii makamuu, maallaqa kennamu.';

  @override
  String get guideOrgNewTitle => 'Kan biraa jalqabaa';

  @override
  String get guideOrgNewBody =>
      'Asitti Ekub haaraa uumaa. Karoorri keessan meeqa yeroo tokkotti qindeessuu akka dandeessan murteessa.';

  @override
  String get orgNone => 'Ammaaf Ekub hin qindeessitan';

  @override
  String get orgNoneBody => 'Tokko uumaatii namoota waliin qusattan affeeraa.';

  @override
  String needsLate(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'kaffaltiiwwan tursiisan $count',
      one: 'kaffaltii tursiise 1',
    );
    return '$_temp0';
  }

  @override
  String needsRequests(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'gaaffiiwwan makamuu $count',
      one: 'gaaffii makamuu 1',
    );
    return '$_temp0';
  }

  @override
  String needsPayouts(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'maallaqa raggaasifamuu qaban $count',
      one: 'maallaqa raggaasifamuu qabu 1',
    );
    return '$_temp0';
  }

  @override
  String needsDisputes(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'rakkoowwan banaa $count',
      one: 'rakkoo banaa 1',
    );
    return '$_temp0';
  }

  @override
  String get noRoundRunning => 'Marsaan hojii irra jiru hin jiru';

  @override
  String get nothingNeedsYou => 'Wanti isin barbaadu hin jiru';

  @override
  String get guideOwesTitle => 'Eenyutu ammallee irra jira';

  @override
  String get guideOwesBody => 'Miseensota maallaqni ammallee irra jiru, warra tursiisan dursee.';

  @override
  String get guideReportsTitle => 'Gabaasaalee';

  @override
  String get guideReportsBody =>
      'Shaanxii kaffaltiiwwanii, marsaalee ykn miseensotaa, sekondii muraasa keessatti qophaa\'a.';

  @override
  String get whoOwes => 'Eenyutu ammallee irra jira';

  @override
  String get nobodyOwes => 'Namni hundi kaffaleera.';

  @override
  String daysLate(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'guyyaa $count tursiise',
      one: 'guyyaa 1 tursiise',
    );
    return '$_temp0';
  }

  @override
  String get saysPaid => 'Akka kaffale ibsa';

  @override
  String get reportsTitle => 'Gabaasaalee';

  @override
  String get whatHappened => 'Waan ta\'e';

  @override
  String get evApplicationApproved => 'Gaaffiin makamuu fudhatame';

  @override
  String get evApplicationRejected => 'Gaaffiin makamuu didame';

  @override
  String get evApplicationSubmitted => 'Gaaffii makamuu haaraa';

  @override
  String get evContributionConfirmed => 'Kaffaltiin mirkanaa\'e';

  @override
  String get evPaymentStarted => 'Kaffaltiin jalqabe';

  @override
  String get evRecordedOffPlatform => 'Kaffaltiin harkaan galmeeffame';

  @override
  String get evActivated => 'Ekubni jalqabe';

  @override
  String get evAnnouncement => 'Beeksisni maxxanfame';

  @override
  String get evCreated => 'Ekubni uumame';

  @override
  String get evPositions => 'Tartiibni maallaqa fudhachuu kaa\'ame';

  @override
  String get evRuleApplied => 'Jijjiirraan seeraa hojii irra oole';

  @override
  String get evRuleProposed => 'Jijjiirraan seeraa yaadame';

  @override
  String get evSubmitted => 'Makamuuf banname';

  @override
  String get evUpdated => 'Bal\'inni jijjiirame';

  @override
  String get evInvitationAccepted => 'Affeerraan fayyadamame';

  @override
  String get evInvitationCreated => 'Affeerraan uumame';

  @override
  String get evInvitationRevoked => 'Affeerraan deebi\'e';

  @override
  String get evMemberConfirmed => 'Miseensi mirkanaa\'e';

  @override
  String get evMemberLeft => 'Miseensi ba\'e';

  @override
  String get evMemberRemoved => 'Miseensi haqame';

  @override
  String get evRoleChanged => 'Gaheen jijjiirame';

  @override
  String get evDefaulted => 'Miseensi kaffaltii hin raawwanne';

  @override
  String get reportsHint => 'Faayilii shaanxii Excel ykn Google Sheets keessatti banuu dandeessan.';

  @override
  String get reportPayments => 'Kaffaltiiwwan';

  @override
  String get reportRounds => 'Marsaalee';

  @override
  String get reportMembers => 'Miseensota';

  @override
  String get reportCreate => 'Gabaasa qopheessi';

  @override
  String get reportReady => 'Gabaasni qophaa\'eera';

  @override
  String get reportReadyHint => 'Liinkiin buusuu yeroo gabaabaaf qofa hojjeta.';

  @override
  String get reportFailed => 'Gabaasni qophaa\'uu hin dandeenye. Irra deebi\'aa yaalaa.';

  @override
  String get reportMaking => 'Gabaasa qopheessaa jira…';

  @override
  String get reportDownload => 'Buusi';

  @override
  String get guidePayoutTitle => 'Maallaqa walii galaa marsaa kanaa';

  @override
  String get guidePayoutBody => 'Hammam akka kennamu fi eenyuuf.';

  @override
  String get guidePayoutConfirmTitle => 'Ga\'ee?';

  @override
  String get guidePayoutConfirmBody =>
      'Maallaqni walii galaa kan keessan yoo ta\'e, yeroo isin ga\'u ykn akka hin geenye nutti himaa. Deebiin lamaanuu isin eega.';

  @override
  String get approvals => 'Raggaasisoota';

  @override
  String payoutAttemptFailed(String number) {
    return 'Yaaliin erguu $number hin milkoofne.';
  }

  @override
  String get payoutCancel => 'Kennaa kana haqi';

  @override
  String get payoutCancelHint => 'Gaaffiin ni deebi\'a. Booda irra deebi\'anii gaafachuu dandeessu.';

  @override
  String get guideDetailsNameTitle => 'Maqaa keessan akka waraqaa eenyummaa irratti';

  @override
  String get guideDetailsNameBody =>
      'Mirkaneessi eenyummaa odeeffannoo kana waraqaa keessan waliin wal bira qaba, kanaaf sirritti barreessaa.';

  @override
  String get guideDetailsPhoneTitle => 'Lakkoofsa bilbila keessanii';

  @override
  String get guideDetailsPhoneBody => 'Asitti jijjiiraa. Lakkoofsi haaraan dura koodii SMS argata.';

  @override
  String get guideDetailsCloseTitle => 'Herrega cufuu';

  @override
  String get guideDetailsCloseBody => 'Herregni keessan yeroo eegumsaa booda haqama. Hanga sanaatti eeguu dandeessu.';

  @override
  String get detailsTitle => 'Odeeffannoo keessan';

  @override
  String get detailsNameTitle => 'Maqaa keessan';

  @override
  String get detailsNameHint => 'Akkuma waraqaa eenyummaa irratti jirutti barreessaa.';

  @override
  String get givenName => 'Maqaa';

  @override
  String get nameNeeded => 'Maaloo kana galchaa.';

  @override
  String get fatherName => 'Maqaa abbaa';

  @override
  String get grandfatherName => 'Maqaa akaakayyuu';

  @override
  String get displayName => 'Maqaa warri biroo argan';

  @override
  String get displayNameHint => 'Fakkeenyaaf \"Abebe K.\" Maqaa keessan fayyadamuuf duwwaa dhiisaa.';

  @override
  String get birthDate => 'Guyyaa dhalootaa';

  @override
  String get notSet => 'Hin kaa\'amne';

  @override
  String get addressTitle => 'Teessoo';

  @override
  String get addrRegion => 'Naannoo';

  @override
  String get addrCity => 'Magaalaa';

  @override
  String get addrSubCity => 'Magaalaa xiqqaa';

  @override
  String get addrWoreda => 'Aanaa';

  @override
  String get addrKebele => 'Ganda';

  @override
  String get change => 'Jijjiiri';

  @override
  String get phoneChanged => 'Lakkoofsi bilbila keessanii jijjiirameera.';

  @override
  String get phoneChangeTitle => 'Lakkoofsa bilbilaa jijjiiri';

  @override
  String get phoneChangeHint => 'Lakkoofsa haaraatti koodii ergina. Sana booda isaan seentu.';

  @override
  String get newPhone => 'Lakkoofsa bilbilaa haaraa';

  @override
  String closeScheduled(String date) {
    return 'Herregni keessan $date ni cufama.';
  }

  @override
  String get closeKeepHint => 'Yaada jijjiirattanii? Herrega keessan eegaa, wanti tokkollee hin badu.';

  @override
  String get closeKept => 'Herregni keessan banaa ta\'ee hafa.';

  @override
  String get closeKeep => 'Herrega koo eegi';

  @override
  String get closeAccount => 'Herrega koo cufi';

  @override
  String get closeAccountHint => 'Dura Ekubota keessan hunda keessaa ba\'uu qabdu.';

  @override
  String get closeAccountConfirm => 'Herregni keessan yeroo eegumsaa booda ni cufama. Hanga sanaatti eeguu dandeessu.';

  @override
  String get guidePrefsTitle => 'Akkamitti akka isin qunnamnu filadhaa';

  @override
  String get guidePrefsBody => 'Gosa ergaa hundaaf beeksisa appii fi SMS banaa ykn cufaa.';

  @override
  String get guidePrefsLockedTitle => 'Tokko tokko yeroo hunda dhufu';

  @override
  String get guidePrefsLockedBody =>
      'Ergaawwan mallattoo cufaa qaban herregaa fi maallaqa keessan eegu, kanaaf cufamuu hin danda\'an.';

  @override
  String get prefsTitle => 'Beeksisota';

  @override
  String get prefsLockedNote =>
      'Ergaawwan mallattoo cufaa qaban yeroo hunda dhufu, sababni isaas herregaa fi maallaqa keessan eegu.';

  @override
  String get channelPush => 'Appii';

  @override
  String get channelSms => 'SMS';

  @override
  String get channelInbox => 'Ergaawwan';

  @override
  String get catSecurity => 'Nageenya';

  @override
  String get catSecurityBody => 'Seensa, PIN fi jijjiirraa bilbilaa';

  @override
  String get catPayment => 'Kaffaltiiwwan';

  @override
  String get catPaymentBody => 'Nagahee fi maallaqa isiniif kenname';

  @override
  String get catRound => 'Yaadachiisota';

  @override
  String get catRoundBody => 'Yeroo kaffaltiin ga\'u ykn tursiisu';

  @override
  String get catGroup => 'Ekubota keessan';

  @override
  String get catGroupBody => 'Beeksisota, miseensota fi sagalee';

  @override
  String get catNews => 'Oduu fi carraawwan';

  @override
  String get catNewsBody => 'Yeroo yeroon, Digital Ekub irraa';

  @override
  String get guideAccountsListTitle => 'Maallaqni keessan eessa deema';

  @override
  String get guideAccountsListBody =>
      'Waallettii fi herregoota baankii keessanii, tokkoon tokkoon mallattoo isaa waliin. Kan urjii qabu maallaqa keessan fudhata.';

  @override
  String get guideAccountsAddTitle => 'Tokko dabalaa';

  @override
  String get guideAccountsAddBody =>
      'telebirr, CBE Birr, M-Pesa ykn baankii keessan mallattoo isaatiin filadhaatii lakkoofsa galchaa.';

  @override
  String get guideAccountsNameTitle => 'Maqaan wal simuu qaba';

  @override
  String get guideAccountsNameBody =>
      'Akka maallaqni isin qofa ga\'uuf, maqaan herrega irra jiru waraqaa eenyummaa keessan waliin wal simuu isaa ni ilaalla.';

  @override
  String get accountAdd => 'Herrega dabali';

  @override
  String get accountsIntro => 'Yeroo carraan keessan ta\'u maallaqa walii galaa eessatti akka ergine.';

  @override
  String get accountsEmpty => 'Ammaaf herregni hin jiru';

  @override
  String get accountsEmptyBody => 'Maallaqa keessan fudhachuuf telebirr, CBE Birr, M-Pesa ykn herrega baankii dabalaa.';

  @override
  String get accountDefault => 'Maallaqa keessan fudhata';

  @override
  String get accountCooling => 'Dhiyootti ni hojjeta';

  @override
  String get accountRemove => 'Herrega haqi';

  @override
  String get accountNameMatched => 'Maqaan mirkanaa\'eera';

  @override
  String get accountNameMismatch => 'Maqaan waraqaa eenyummaa keessan waliin hin walsimu';

  @override
  String get accountNameChecking => 'Maqaa ilaalaa jira';

  @override
  String get accountRemoveHint => 'Maallaqni walii galaa si\'a kana booda asitti hin ergamu.';

  @override
  String get accountRemoved => 'Herregni haqameera.';

  @override
  String get accountPickProvider => 'Maallaqni eessa akka deemu filadhaa.';

  @override
  String get accountCbeForWallet =>
      'Kun lakkoofsa herrega baankii CBE fakkaata. CBE Birr lakkoofsa bilbila keessanii fayyadama; herrega baankiitiif Baankii Daldalaa Itoophiyaa filadhaa.';

  @override
  String get accountPhoneForBank =>
      'Kun lakkoofsa bilbilaa fakkaata. Lakkoofsa herrega baankii galchaa, ykn waallettii filadhaa.';

  @override
  String get accountBankNumber => 'Lakkoofsa herregaa, lakkoofsota 8 hanga 20, galchaa.';

  @override
  String get accountWalletPhone => 'Lakkoofsa bilbila waallettii galchaa, fakkeenyaaf 0911 234 567.';

  @override
  String get accountHolderInvalid => 'Maqaa herrega irra jiru galchaa.';

  @override
  String get accountDuplicate => 'Herrega kana duraanuu dabaltanii jirtu.';

  @override
  String get accountWallets => 'Waallettii moobaayilaa';

  @override
  String get accountBanks => 'Baankiiwwan';

  @override
  String get accountNumberLabel => 'Lakkoofsa herregaa';

  @override
  String get accountWalletLabel => 'Lakkoofsa bilbila waallettii';

  @override
  String get accountHolderLabel => 'Maqaa herrega irra jiru';

  @override
  String get accountHolderHint => 'Akkuma waallettiin ykn baankiin agarsiisutti';

  @override
  String get accountMakeDefault => 'Maallaqa koo asitti ergi';

  @override
  String get accountSave => 'Herrega dabali';

  @override
  String get guideProfileIdTitle => 'Isinii fi mirkaneessa eenyummaa keessan';

  @override
  String get guideProfileIdBody =>
      'Mallattoon maqaa keessan jala jiru mirkaneessa eenyummaa keessan agarsiisa. Waraqaa eenyummaa erguuf tuqaa.';

  @override
  String get guideProfileMoneyTitle => 'Herrega keessan';

  @override
  String get guideProfileMoneyBody =>
      'Odeeffannoo keessan, maallaqni keessan eessatti akka ergamu, kaffaltiiwwan, ergaawwan fi nageenya.';

  @override
  String get guideProfileHelpTitle => 'Gargaarsa fi gorsa';

  @override
  String get guideProfileHelpBody => 'Rakkoo gabaasaa, gorsota kana banaa ykn cufaa, afaanis jijjiiraa.';

  @override
  String get addYourName => 'Maqaa keessan dabalaa';

  @override
  String get verifyFullCta => 'Ekub kamittuu makamuuf mirkaneessa eenyummaa guutuu argadhaa';

  @override
  String get verifyCta => 'Ekub keessatti makamuu fi uumuuf waraqaa eenyummaa keessan mirkaneessaa';

  @override
  String get groupAccount => 'Herrega';

  @override
  String get kycTitle => 'Mirkaneessa eenyummaa';

  @override
  String get groupOrganise => 'Qindeessi';

  @override
  String get planTitle => 'Karoora keessan';

  @override
  String get organizeLocked => 'Ekub qindeessuuf waraqaa eenyummaa keessan mirkaneessaa';

  @override
  String get groupHelp => 'Gargaarsa';

  @override
  String get tipsOn => 'Gorsota agarsiisi';

  @override
  String get tipsOnBody => 'Yeroo jalqabaaf fuula hunda yoo bantan daawwannaa gabaabaa';

  @override
  String get liteMode => 'Haala salphaa';

  @override
  String get liteModeBody => 'Daataa xiqqaa fayyadama: tarree xixiqqaa, suuraa salphaa, sochii fi mallattoo malee';

  @override
  String get tipsReset => 'Gorsota hunda irra deebi\'ii agarsiisi';

  @override
  String get tipsResetDone => 'Gorsotni fuula hunda irratti irra deebi\'anii ni mul\'atu.';

  @override
  String get signOutEverywhereHint => 'Bilbila fi barbaadduu hunda irraa, kana dabalatee, ni baatu.';

  @override
  String get guideSecurityTitle => 'Eessatti akka seentan';

  @override
  String get guideSecurityBody => 'Bilbila ykn barbaadduu herrega keessanitti seene hunda. Kan hin beekne xumuraa.';

  @override
  String get guideSecurityDevicesTitle => 'Meeshaalee amanamoo';

  @override
  String get guideSecurityDevicesBody =>
      'Bilbilota seenuuf koodii SMS hin barbaachisne. Kan itti hin fayyadamne irraanfadhaa.';

  @override
  String get guidePlanTitle => 'Karoora keessan';

  @override
  String get guidePlanBody =>
      'Ekubota meeqa yeroo tokkotti qindeessuu akka dandeessan, fi tokkoon tokkoon isaanii miseensota meeqa qabaachuu akka danda\'u.';

  @override
  String get guidePlansTitle => 'Dabalata barbaadduu?';

  @override
  String get guidePlansBody => 'Karoora guddaa filadhaatii waallettii keessaniin kaffalaa.';

  @override
  String get planYours => 'Karoora keessan';

  @override
  String planAllows(String groups, String members) {
    return 'Yeroo tokkotti hanga Ekubota $groups, tokkoon tokkoon isaanii miseensota $members';
  }

  @override
  String planEnds(String date) {
    return '$date xumurama';
  }

  @override
  String planRenews(String date) {
    return '$date haaromfama';
  }

  @override
  String get planCancel => 'Karoora haqi';

  @override
  String get plansTitle => 'Karoorota';

  @override
  String get plansNone => 'Ammaaf karoorri jiru hin jiru.';

  @override
  String get invoicesTitle => 'Kaffaltii gaafatamu';

  @override
  String invoicePaid(String date) {
    return '$date kaffalame';
  }

  @override
  String invoiceDue(String date) {
    return '$date kaffalamuu qaba';
  }

  @override
  String get planCancelHint => 'Karoorri keessan hanga dhuma yeroo kaffaltaniitti itti fufa.';

  @override
  String get perMonth => 'ji\'atti';

  @override
  String get perQuarter => 'ji\'a 3 hundatti';

  @override
  String get perYear => 'waggaatti';

  @override
  String get planCurrent => 'Karoora ammaa';

  @override
  String planChoose(String name) {
    return '$name filadhu';
  }

  @override
  String get paymentStartedTitle => 'Kaffaltiin jalqabeera';

  @override
  String get guideKycLevelTitle => 'Sadarkaa keessan';

  @override
  String get guideKycLevelBody =>
      'Mirkaneessi bu\'uuraa Ekubota dhuunfaa keessatti makamuu fi qindeessuu isin hayyama; mirkaneessi guutuun gosa Ekub hunda bana.';

  @override
  String get guideKycPhotoTitle => 'Suuraa waraqaa eenyummaa keessanii ergaa';

  @override
  String get guideKycPhotoBody =>
      'Ifa gaarii keessatti, diriirsitanii, golee afran hunda agarsiisaa kaasaa. Mirkaneessa guutuuf suuraa fuula keessanii dabalaa.';

  @override
  String get guideKycWaitTitle => 'Achii ni ilaalla';

  @override
  String get guideKycWaitBody => 'Yeroo baay\'ee guyyaa tokko keessatti. Yeroo xumuramu ergaa isiniif ergina.';

  @override
  String get kycYourLevel => 'Sadarkaa keessan';

  @override
  String get kycFullAllows => 'Gosa Ekub hunda keessatti makamuu fi qindeessuu dandeessu.';

  @override
  String get kycBasicAllows =>
      'Ekubota dhuunfaa keessatti makamuu fi qindeessuu dandeessu. Mirkaneessi guutuun kan ummataas bana.';

  @override
  String get kycPhoneAllows =>
      'Bilbila keessan qofatu mirkanaa\'e. Ekub keessatti makamuuf waraqaa eenyummaa keessan ergaa.';

  @override
  String get kycWaitingTitle => 'Waraqaa eenyummaa keessan ilaalaa jirra';

  @override
  String get kycWaitingBody => 'Yeroo baay\'ee guyyaa tokko keessatti. Yeroo xumuramu ergaa isiniif ergina.';

  @override
  String get kycRejectedTitle => 'Waraqaa eenyummaa keessan fudhachuu hin dandeenye';

  @override
  String get kycInfoTitle => 'Xiqqoo dabalataa nu barbaachisa';

  @override
  String get kycRejectedBody => 'Yaada armaan gadii dubbisaatii irra deebi\'aa ergaa.';

  @override
  String get kycHistory => 'Mirkaneessota duraanii';

  @override
  String get kycSent => 'Ergameera. Isin beeksifna.';

  @override
  String get kycSendTitle => 'Waraqaa eenyummaa keessan ergaa';

  @override
  String get kycWhichDoc => 'Sanada kami?';

  @override
  String get kycDocNumber => 'Lakkoofsa sanadaa';

  @override
  String get kycIdPhoto => 'Suuraa waraqaa eenyummaa';

  @override
  String get kycIdPhotoHint => 'Diriiraa, ifa gaarii keessatti, golee afran hunda agarsiisaa.';

  @override
  String get kycSelfie => 'Suuraa fuula keessanii';

  @override
  String get kycSelfieHint => 'Kaameraa ilaalaa, koofiyaa ykn kofoo aduu malee.';

  @override
  String get kycSubmit => 'Ilaalchaaf ergi';

  @override
  String get kycMissingBoth => 'Suuraa waraqaa eenyummaa fi kan fuula keessanii dabalaa.';

  @override
  String get kycMissing => 'Suuraa waraqaa eenyummaa keessanii dabalaa.';

  @override
  String get photoUnavailable => 'Kaameraan ykn suuraaleen banamuu hin dandeenye. Hayyama appii ilaalaa.';

  @override
  String get uploadPreparing => 'Qopheessaa jira…';

  @override
  String get uploadSending => 'Ergaa jira…';

  @override
  String get uploadChecking => 'Faayilii ilaalaa jira…';

  @override
  String get uploadReady => 'Qophaa\'eera';

  @override
  String get photoTake => 'Suuraa kaasi';

  @override
  String get photoRetake => 'Irra deebi\'ii kaasi';

  @override
  String get photoChoose => 'Galmee suuraa irraa';

  @override
  String guideStep(String number, String total) {
    return '$total keessaa $number';
  }

  @override
  String get guideClose => 'Cufi';

  @override
  String get guideSkip => 'Darbi';

  @override
  String get guideBack => 'Duubatti';

  @override
  String get guideDone => 'Hubadheera';

  @override
  String get guideNext => 'Itti aanu';

  @override
  String get guideTurnOff => 'Gorsota irra deebi\'ii hin agarsiisin';

  @override
  String get guideHelp => 'Fuulli kun akkamitti akka hojjetu';

  @override
  String get linkFailed => 'Liinkiin banamuu hin dandeenye.';

  @override
  String get uploadType => 'Suuraa (JPG ykn PNG) ykn PDF fayyadamaa.';

  @override
  String get uploadSize => 'Faayiliin baay\'ee guddaa dha. Daangaan 10 MB.';

  @override
  String get uploadTransfer => 'Erguun hin milkoofne. Interneetii keessan ilaalaatii irra deebi\'aa yaalaa.';

  @override
  String get uploadSlow => 'Ilaalchi yeroo dheeraa fudhachaa jira. Daqiiqaa tokko booda yaalaa.';

  @override
  String get uploadRejected => 'Faayiliin kun fudhatamuu hin dandeenye. Kan biraa yaalaa.';

  @override
  String get levelPhone => 'Bilbilli mirkanaa\'eera';

  @override
  String get docFayda => 'Waraqaa eenyummaa biyyaalessaa Fayda';

  @override
  String get docKebele => 'Waraqaa eenyummaa gandaa';

  @override
  String get docPassport => 'Paaspoortii';

  @override
  String get docDriving => 'Hayyama konkolaachisummaa';

  @override
  String get docSelfie => 'Suuraa fuulaa';

  @override
  String get freqDaily => 'Guyyaa guyyaan';

  @override
  String get freqWeekly => 'Torbaniin';

  @override
  String get freqBiweekly => 'Torban 2 hundatti';

  @override
  String get freqMonthly => 'Ji\'aan';

  @override
  String get roleOrganizer => 'Qindeessaa';

  @override
  String get roleAdmin => 'Gargaaraa';

  @override
  String get roleMember => 'Miseensa';

  @override
  String get topicNotRecorded => 'Kaffaltiin koo hin mul\'atu';

  @override
  String get topicAmount => 'Hanga dogoggoraa';

  @override
  String get topicPayout => 'Maallaqa koo hin arganne';

  @override
  String get topicUnauthorised => 'Kaffaltii ani hin raawwanne';

  @override
  String get topicOrganizer => 'Rakkoo qindeessaa waliin';

  @override
  String get topicMemberDefault => 'Miseensi tokko hin kaffalu';

  @override
  String get topicRefund => 'Maallaqni akka naaf deebi\'u barbaada';

  @override
  String get topicAccess => 'Herrega kootti seenuu hin danda\'u';

  @override
  String get topicOther => 'Kan biraa';

  @override
  String get methodOther => 'Karaa biraa';

  @override
  String deckPosition(String n, String total) {
    return '$total keessaa ${n}ffaa';
  }

  @override
  String get deckPrevious => 'Iqqubii duraa';

  @override
  String get deckNext => 'Iqqubii itti aanu';

  @override
  String get deckMore => 'Dabalata ilaaluuf tuqi';

  @override
  String get deckLess => 'Xiqqeessi';

  @override
  String get deckSwipe => 'Iqqubii biroo ilaaluuf harkaan dabarsi';

  @override
  String get deckFeatured => 'Filatamaa';

  @override
  String get deckOpen => 'Bal\'ina isaa ilaali';

  @override
  String deckOrganizerDone(String count) {
    return 'Iqqubii xumuraman: $count';
  }

  @override
  String deckGoal(String name) {
    return 'Kan itti qusatamu: $name';
  }

  @override
  String get deckMembers => 'Miseensota hanga ammaa';

  @override
  String get denyWhyTitle => 'Maaliif si hin geenye?';

  @override
  String get denyWhyHint => 'Kaffalaan kana ni arga; akka dabarsa isaa mirkaneeffatu ykn komii dhiyeessu.';

  @override
  String get payToTitle => 'Miseensonni eessatti siif kaffalu';

  @override
  String get payToHint =>
      'Miseensonni yeroo kaffalan herrega kana ni argu. Herrega fudhannaa kee keessaa tokko filadhu.';

  @override
  String get payToNone =>
      'Herregni fudhannaa qophaa\'e hin jiru. Dura dabali; yeroo eegumsaa gabaabaa booda fayyadamuu dandeessa.';

  @override
  String get payToAdd => 'Herrega fudhannaa dabali';

  @override
  String payToNow(String account) {
    return 'Amma: $account. Jijjiiruuf kan biraa filadhu.';
  }

  @override
  String get errPayTo => 'Herrega miseensonni itti kaffalan filadhu.';

  @override
  String get kycIdFront => 'Fuula duraa eenyummeessaa';

  @override
  String get kycIdBack => 'Fuula duubaa eenyummeessaa';

  @override
  String get kycIdBackHint => 'Kaardii garagalchi. Guutummaan suuraa keessa haa jiraatu, homtuu hin haguugamin.';

  @override
  String get kycFaceStraight => 'Fuula kee, kallattiin ilaaluu';

  @override
  String get kycFaceLeft => 'Fuula kee, gara bitaatti garagalfamee';

  @override
  String get kycFaceRight => 'Fuula kee, gara mirgaatti garagalfamee';

  @override
  String get kycFaceTurnHint =>
      'Suuraaleen sadan amma dhugumaan ati ta\'uu kee agarsiisu. Ifa gaarii, koofiyaa ykn manaasira dukkanaa\'aa malee.';

  @override
  String get kycFanLabel => 'Lakkoofsa Faayidaa (FAN)';

  @override
  String get kycFanHint => 'Lakkoofsota 16 kaardii Faayidaa kee irratti maxxanfaman.';

  @override
  String get errFan => 'FAN lakkoofsota 16 qaba.';

  @override
  String get kycMissingFull => 'Erguuf suuraalee hunda fi lakkoofsa galchi.';

  @override
  String get signTitle => 'Waliigaltee mallatteessi';

  @override
  String get signHint =>
      'Akkuma waraqaa irratti mallatteessitutti quba keetiin mallatteessi. Sana booda si ta\'uu kee mirkaneessuuf koodii bilbila keetti ni ergina.';

  @override
  String get signCodeHint =>
      'Koodii lakkoofsa 6 bilbila keetti ergine galchi. Mallatteessuun bakka kee Iqqub kana keessatti mirkaneessa.';

  @override
  String get signPadEmpty => 'Saanduqa mallattoo duwwaa';

  @override
  String get signPadDone => 'Mallattoo kee';

  @override
  String get signLine => 'Saanduqa keessatti mallatteessi';

  @override
  String get clear => 'Haqi';

  @override
  String get signSendCode => 'Koodii naaf ergi';

  @override
  String get signCodeLabel => 'Koodii ergaa gabaabaa irraa';

  @override
  String get signSubmit => 'Mallatteessii bakka koo mirkaneessi';

  @override
  String get signResend => 'Koodii irra deebi\'ii ergi';

  @override
  String signResendIn(String seconds) {
    return 'Sekondii $seconds booda irra deebi\'ii ergi';
  }

  @override
  String get signDone => 'Mallatteeffameera. Bakki kee mirkanaa\'eera.';

  @override
  String get signRequired => 'Iqqubni kun bakka kee mirkaneessuuf mallattoo kee gaafata.';

  @override
  String get signInstead => 'Kanaa mannaa waliigaltee mallatteessi';

  @override
  String get signedCopies => 'Waliigaltee mallatteeffaman';

  @override
  String signedOn(String date) {
    return 'Guyyaa $date mallatteeffame · PDF\'f tuqi';
  }

  @override
  String get signedCopyPending => 'Garagalchi mallatteeffame qophaa\'aa jira';

  @override
  String get certTitle => 'Ragaa qusannaa';

  @override
  String get certIntro =>
      'PDF seenaa Iqqub keetii, koodii QR namni kamiyyuu dhugaa ta\'uu isaa mirkaneessuuf iskaanii godhu qabu. Baankonnii fi dhaabbileen maayikiroo faayinaansii itti fayyadamuu danda\'u.';

  @override
  String get certNone => 'Hanga ammaatti ragaan hin jiru';

  @override
  String get certMake => 'Ragaa koo qopheessi';

  @override
  String get certMakeNew => 'Seenaa har\'aatiin haaraa qopheessi';

  @override
  String get certMade => 'Ragaan kee qophaa\'eera.';

  @override
  String certTotals(String ekubs, String paid, String received) {
    return 'Iqqubota $ekubs · kaffalame $paid · fudhatame $received';
  }

  @override
  String certWithdrawnOn(String date) {
    return '$date haqameera';
  }

  @override
  String get certPdf => 'PDF';

  @override
  String get certCopyLink => 'Liinkii mirkaneessaa garagalchi';

  @override
  String get certLinkCopied => 'Liinkiin garagalfameera';

  @override
  String get certWithdraw => 'Haqi';

  @override
  String get certWithdrawTitle => 'Ragaa kana haqxaa?';

  @override
  String get certWithdrawBody =>
      'Namni iskaanii godhu haqamuu isaa ni arga. Yeroo kamiyyuu haaraa qopheessuu dandeessa.';

  @override
  String get certWithdrawn => 'Ragaan haqameera.';

  @override
  String get helpTitle => 'Firoo gargaari';

  @override
  String get helpIntro =>
      'Maatii ykn firoo herrega mataa isaanii qabaniif Iqqub kaffali, hordofi. Koodii bilbila isaaniitti erginuun walii galu.';

  @override
  String get helpBackFirst => 'Nama gargaartu jijjiiruuf gara herrega keetii deebi\'i.';

  @override
  String get helpPeopleIHelp => 'Namoota ani gargaaru';

  @override
  String get helpNobody => 'Hanga ammaatti namni hin jiru';

  @override
  String get helpAdd => 'Nama haaraa gargaari';

  @override
  String get helpHelpedBy => 'Namoota na gargaaran';

  @override
  String get helpWaiting => 'Koodii isaanii eegaa jira';

  @override
  String get helpStop => 'Gargaaruu dhaabi';

  @override
  String helpStopBody(String name) {
    return 'Kana booda Iqqubota $name arguu ykn kaffaluu hin dandeessu.';
  }

  @override
  String helpActFor(String name) {
    return '${name}f hojjedhu';
  }

  @override
  String get helpRemove => 'Haqi';

  @override
  String get helpTheirCode => 'Koodii isaanii';

  @override
  String get helpPhone => 'Lakkoofsa bilbila isaanii';

  @override
  String get helpPhoneHint => 'Duraan herrega Digital Ekub qabaachuu qabu.';

  @override
  String get helpTheyAre => 'Isaan';

  @override
  String get helpSendCode => 'Koodii itti ergi';

  @override
  String get helpCodeHint =>
      'Koodii lakkoofsa 6 bilbila isaaniitti ergineerra. Akka isaan gargaartu yoo walii galan qofa gaafadhu.';

  @override
  String get helpConfirmed => 'Xumurameera. Amma isaaniif hojjechuu dandeessa.';

  @override
  String helpActing(String name) {
    return '$name gargaaraa jirta';
  }

  @override
  String get helpBack => 'Herrega koo';

  @override
  String get relParent => 'Haadha koo ykn abbaa koo';

  @override
  String get relChild => 'Ilma koo ykn intala koo';

  @override
  String get relSpouse => 'Abbaa manaa ykn haadha manaa koo';

  @override
  String get relSibling => 'Obboleessa ykn obboleettii koo';

  @override
  String get relRelative => 'Firoo biraa';

  @override
  String get relOther => 'Nama biraa ani gargaaru';

  @override
  String get shareTelegram => 'Telegram';

  @override
  String get shareEkub => 'Iqqub kana qoodi';

  @override
  String shareEkubText(String name) {
    return 'Iqqub \"$name\" Digital Ekub irratti makami';
  }

  @override
  String get shareEkubHint => 'Yeroo Iqqubni isaanii jalqabu, badhaasa affeerraa keetiif lakkaa\'ama.';

  @override
  String get qrLabel => 'Liinkii koodii QR tiin';

  @override
  String get inviteLink => 'Liinkii';

  @override
  String get inviteLinkBody =>
      'Telegram irratti ergi ykn koodii QR agarsiisi. Namni qabu kamiyyuu makamuuf gaafachuu danda\'a.';

  @override
  String get refTitle => 'Hiriyoota affeeri';

  @override
  String get refIntro =>
      'Digital Ekub ykn Iqqub uummataa qoodi. Namoonni ati fidde yeroo qusachuu jalqaban, karoora qindeessaa keetiif liqii argatta.';

  @override
  String get refShareText => 'Digital Ekub irratti Iqqubiin waliin qusadhaa';

  @override
  String get refQrLabel => 'Liinkii affeerraa kee koodii QR tiin';

  @override
  String refCode(String code) {
    return 'Koodii kee: $code';
  }

  @override
  String get refJoined => 'Karaa kee makaman';

  @override
  String get refStarted => 'Iqqubni isaanii jalqabe';

  @override
  String get refCredit => 'Liqii itti fayyadamtu';

  @override
  String get refPaused => 'Badhaasni yeroof dhaabateera. Namoonni ati fiddu ammas ni lakkaa\'amu.';

  @override
  String refRule(String count, String amount) {
    return 'Namoota $count Iqqubni isaanii jalqabu hundaaf, karoora qindeessaa keessan irraa $amount hir\'ifama argatta.';
  }

  @override
  String refToNext(String count) {
    return 'Isa itti aanuuf $count hafe.';
  }

  @override
  String get refCredits => 'Liqii argame';

  @override
  String refLeft(String amount) {
    return '$amount hafe';
  }

  @override
  String get goalAsk => 'Wanta tokkoof qusachaa jirtaa?';

  @override
  String get goalAskHint => 'Galma dabali: miseensonni hammam akka qusatanii fi hammam akka hafe ni argu.';

  @override
  String get goalWhat => 'Maaliif';

  @override
  String get goalWhatHint => 'Kaffaltii mana barumsaa Fulbaanaa';

  @override
  String get goalTarget => 'Galma';

  @override
  String get errGoalName => 'Maaliif akka ta\'e qubee 3 ol\'aanaan ibsi';

  @override
  String goalSavingFor(String name) {
    return 'Kanaaf qusachaa: $name';
  }

  @override
  String goalPercent(String percent) {
    return 'Galma irraa $percent% qusatameera';
  }

  @override
  String get goalSaved => 'Qusatame';

  @override
  String get goalLeft => 'Hafe';

  @override
  String get goalReached => 'Ga\'ameera';

  @override
  String get goalMine => 'Galma mataa keetii.';

  @override
  String get goalGroup => 'Galma qindeessaan hundaaf kaa\'e.';

  @override
  String get goalPotShort => 'Maallaqni marsaa tokkoo galma gadi: ga\'uuf Iqqub kana caalaa barbaachisa.';

  @override
  String get goalSetMine => 'Galma koo kaa\'i';

  @override
  String get goalChange => 'Galma koo jijjiiri';

  @override
  String get goalSave => 'Galma koo olkaa\'i';

  @override
  String get goalRemove => 'Galma koo haqi';

  @override
  String stateLinePaid(String n) {
    return '$n kaffalaniiru';
  }

  @override
  String stateLineChecking(String n) {
    return '$n mirkanaa\'aa jira';
  }

  @override
  String stateLineLate(String n) {
    return '$n turtaniiru';
  }

  @override
  String stateLineDue(String n) {
    return '$n hin kaffalle';
  }

  @override
  String get stateChecking => 'Mirkanaa\'aa jira';

  @override
  String get stateExcused => 'Dhiifama argate';

  @override
  String get trustedPayer => 'Kaffalaa amanamaa';

  @override
  String get trustNew => 'Haaraa';

  @override
  String get trustExcellent => 'Yeroon kaffala';

  @override
  String get trustGood => 'Yeroo baay\'ee yeroon';

  @override
  String get trustFair => 'Yeroo tokko tokko ni tura';

  @override
  String get trustLow => 'Yeroo baay\'ee ni tura';

  @override
  String trustRecord(String onTime, String late, String missed) {
    return '$onTime yeroon, $late turee, $missed hin kaffalamne';
  }

  @override
  String get payingRecord => 'Seenaa kaffaltii';

  @override
  String get drawTitle => 'Carraa';

  @override
  String get drawIntro => 'Eenyu marsaa kamitti qarshii akka fudhatu ifatti carraan murtaa\'a.';

  @override
  String drawHeld(String date) {
    return 'Carraan $date baafame.';
  }

  @override
  String get drawCheck => 'Ofii keessan mirkaneeffadhaa';

  @override
  String get drawSeed => 'Lakkoofsa jalqabaa';

  @override
  String get drawReady => 'Hundi galanii mirkaneessaniiru. Amma carraa baasaa; erga baafamee tartiibni hin jijjiiramu.';

  @override
  String get drawHold => 'Carraa baasi';

  @override
  String get drawHoldConfirm => 'Carraa amma baastu? Booda tartiibni hin jijjiiramu.';

  @override
  String get drawWaiting => 'Iddoon hundi yommuu guutamuu fi miseensi hundi mirkaneessu qindeessaan carraa baasa.';

  @override
  String get swapsTitle => 'Marsaa wal jijjiiruu';

  @override
  String get swapsIntro =>
      'Qarshii dafee barbaadduu? Miseensa marsaa duraa qabu gaafadhaa. Yoo walii galan qindeessaan ni raggaasisa.';

  @override
  String get swapAsk => 'Marsaa duraa gaafadhu';

  @override
  String swapAsks(String requester, String rPos, String counterpart, String cPos) {
    return '$requester (marsaa $rPos) $counterpart (marsaa $cPos) gaafata';
  }

  @override
  String get swapAwaitingMember => 'Deebii eegaa jira';

  @override
  String get swapAwaitingApproval => 'Raggaasisa eegaa jira';

  @override
  String get swapApproved => 'Marsaan wal jijjiirameera';

  @override
  String get swapDeclined => 'Didame';

  @override
  String get swapRejected => 'Hin raggaafamne';

  @override
  String get swapCancelled => 'Haqame';

  @override
  String get swapExpired => 'Yeroon isaa darbe';

  @override
  String swapUntil(String date) {
    return 'hanga $date';
  }

  @override
  String get swapAgree => 'Wal jijjiiruuf walii gala';

  @override
  String get swapKeep => 'Lakki, marsaa koo nan eega';

  @override
  String get swapWithdraw => 'Gaaffii koo kaasi';

  @override
  String get swapApprove => 'Raggaasisi';

  @override
  String get swapReject => 'Hin raggaasisin';

  @override
  String get swapRejectWhy => 'Maaliif? Miseensonni lamaanuu kana ni argu.';

  @override
  String get swapWho => 'Marsaa eenyuu barbaadda';

  @override
  String swapTurnOf(String n, String name) {
    return 'Marsaa $n: $name';
  }

  @override
  String get swapNote => 'Ergaa isaaniif (filannoo)';

  @override
  String get swapSend => 'Gaafadhu';

  @override
  String get swapEarlier => 'Gaaffiiwwan duraa';

  @override
  String get swapFirst => 'Marsaan jalqabaa kan keessani.';

  @override
  String get swapNoGroupState => 'Marsaan kan wal jijjiiramu Ekubni osoo hin jalqabin ykn osoo deemaa jiruu qofa.';

  @override
  String get swapNoTurnYet => 'Duraan dursee lamaanuu marsaa qabaachuu qabdu.';

  @override
  String get swapOnlyEarlier => 'Marsaa kan keessan dura jiru qofa gaafachuu dandeessu.';

  @override
  String get swapTurnsChanged => 'Erga kun gaafatamee marsaan jijjiirameera. Irra deebi\'aa gaafadhaa.';

  @override
  String get swapPayoutStarted => 'Qarshii kana keessaa tokko duraan kaffalamaa jira.';

  @override
  String get swapSameMember => 'Miseensa biraa filadhaa.';

  @override
  String transferSendExactly(String amount) {
    return 'Herrega kanneen keessaa tokkotti sirriitti $amount ergaa:';
  }

  @override
  String get transferWhen => 'Yeroo ergitan';

  @override
  String get transferReference => 'Lakkoofsa daldalaa';

  @override
  String get transferReferenceHint => 'SMS ykn nagahee irraa';

  @override
  String get transferScreenshot => 'Ykn suuraa dabarsaa itti dabalaa';

  @override
  String get transferScreenshotAdded => 'Suuraan dabalameera';

  @override
  String get transferOneIsEnough => 'Lakkoofsa daldalaa ykn suuraa: tokko ga\'aadha.';

  @override
  String get transferSentIt => 'Ergeera';

  @override
  String get transferThanks =>
      'Galatoomaa. Dabarsa ibsa herregaa keenya waliin ni mirkaneessina, yeroo baay\'ee guyyaa hojii tokko keessatti, yommuu mirkanaa\'u ergaa isinii ergina.';

  @override
  String get transferNotOpen => 'Dabarsaan kaffaluun ammallee hin banamne. Booda yaalaa.';

  @override
  String get transferTitle => 'Dabarsa baankiin kaffalaa';

  @override
  String get transferInstead => 'Kanaa mannaa dabarsa baankiin kaffalaa';

  @override
  String get transferPaidBy => 'Dabarsaan kaffaleera';

  @override
  String get transferMine => 'Dabarsaawwan keessan';

  @override
  String get transferChecking => 'Mirkanaa\'aa jira';

  @override
  String get transferReceived => 'Ga\'eera';

  @override
  String get transferNotAccepted => 'Hin fudhatamne';

  @override
  String transferSentOn(String date) {
    return 'Kan ergame $date';
  }

  @override
  String get transferForPlan => 'Karoora';

  @override
  String get transferForFeatured => 'Dursee mul\'achuu';

  @override
  String get transferProofRequired => 'Lakkoofsa daldalaa SMS ykn nagahee irraa, ykn suuraa dabarsaa dabalaa.';

  @override
  String get transferAmountMismatch => 'Hanga isaa sirriitti kan kaffalamuu qabu ta\'uu qaba.';

  @override
  String get transferIdUsed => 'Lakkoofsi daldalaa kun kaffaltii biraaf fayyadameera.';

  @override
  String get transferShotUsed => 'Suuraan kun kaffaltii biraaf fayyadameera.';

  @override
  String get transferAlreadyChecking => 'Dabarsa kanaaf ergame amma mirkaneessaa jirra. Deebii keenya eegaa.';

  @override
  String get transferChooseAccount => 'Herrega itti ergitan';

  @override
  String get featuredTitle => '«Ekub barbaadi» keessatti dursee haa mul\'atu';

  @override
  String featuredIntro(String perDay) {
    return 'Namoonni baay\'een dursanii ni argu. Guyyaatti $perDay, dabarsa baankii ykn waaleetiin kaffalama.';
  }

  @override
  String get featuredDays => 'Guyyaa meeqaaf';

  @override
  String featuredTotal(String amount) {
    return 'Waliigala: $amount';
  }

  @override
  String get featuredContinue => 'Gara kaffaltiitti itti fufaa';

  @override
  String featuredActive(String date) {
    return 'Hanga $date «Ekub barbaadi» keessatti dursee mul\'ata.';
  }

  @override
  String featuredWaiting(String days, String amount) {
    return 'Guyyaa $days ${amount}n, dabarsa keessan eegaa jira.';
  }

  @override
  String featuredChecking(String days, String amount) {
    return 'Dabarsa $amount guyyaa ${days}f ergitan mirkaneessaa jirra. Erga mirkanaa\'ee ni jalqaba.';
  }

  @override
  String featuredRefused(String reason) {
    return 'Dabarsi keessan dhumaa hin fudhatamne: $reason';
  }

  @override
  String get featuredMenu => 'Dursee haa mul\'atu';

  @override
  String get orderDraw => 'Ifatti carraan';

  @override
  String get collectCompany =>
      'Digital Ekub\'n kan geggeeffamu: miseensonni Digital Ekub\'f kaffalu, innis marsaa hundaan kaffala';

  @override
  String get feesTitle => 'Kaffaltii Digital Ekub';

  @override
  String get feeService => 'Kaffaltii tajaajilaa, kaffaltii hunda irraa';

  @override
  String get feeGuarantee => 'Fandii wabii, miseensota kaffaluu dhaaban ni haguuga';

  @override
  String get feeLateShare => 'Qooda adabbii turtii';

  @override
  String feeOnRound(String amount) {
    return 'Marsaa guutuu tokko irratti $amount';
  }

  @override
  String feeExample(String pot, String receive) {
    return 'Marsaa guutuu tokko: qarshii $pot; miseensi marsaan isaa ga\'e $receive fudhata.';
  }

  @override
  String get orderDrawBody => 'Erga hundi mirkaneessanii booda carraa ifaa. Namni kamiyyuu mirkaneessuu danda\'a.';

  @override
  String get permAskTitle => 'Bilbila keessan qopheessaa';

  @override
  String get permAskBody =>
      'Digital Ekub kanneen waliin akka gaariitti hojjeta. Isaan keessaa kamiyyuu booda Piroofaayilii, Bilbila kana keessatti jijjiiruu dandeessu.';

  @override
  String get permNotifications => 'Beeksisota';

  @override
  String get permNotificationsWhy =>
      'Yaadachiisa guyyaa kaffaltii hunda dura, guyyicha irratti, fi yeroo iqqubni xumuramuuf jiru.';

  @override
  String get permCamera => 'Kaameraa';

  @override
  String get permCameraWhy => 'Mirkaneessa eenyummaatiif kaardii eenyummaa fi fuula keessan suuraa kaasuuf.';

  @override
  String get permPhotos => 'Suuraalee fi faayiloota';

  @override
  String get permPhotosWhy => 'Suuraa eenyummaa ykn nagahee kaffaltii bilbila keessan irraa filachuuf.';

  @override
  String get permAllow => 'Hayyami';

  @override
  String get permLater => 'Amma miti';

  @override
  String get permPanelTitle => 'Bilbila kana';

  @override
  String get permOn => 'Banaa';

  @override
  String get permOff => 'Cufaa';

  @override
  String get permTurnOn => 'Bani';

  @override
  String permBlockedTitle(String what) {
    return '$what Digital Ekub-iif cufameera';
  }

  @override
  String get permBlockedBody =>
      'Qindaa\'ina bilbila keessanii keessatti banaa, achii deebi\'aa. Appiin kan hafe hundi ni hojjeta.';

  @override
  String get permOpenSettings => 'Qindaa\'ina bani';

  @override
  String get onboardCircleTag => 'Geengoo';

  @override
  String get onboardRecordTag => 'Galmee';

  @override
  String get onboardPotTag => 'Kuusaa';

  @override
  String get splashTagline => 'Waliin kuusaa. Marsaan fudhadhaa.';

  @override
  String get homeEachRound => 'Marsaa hundaa';

  @override
  String get homeDueToday => 'Har\'a kaffalama';

  @override
  String get homeDueTomorrow => 'Boru kaffalama';

  @override
  String homeDueInDays(String days) {
    return 'Guyyaa $days keessatti';
  }

  @override
  String homeMembersOf(String count, String max) {
    return 'Miseensota $count/$max';
  }

  @override
  String get homeAllClear => 'Hundi kaffalameera';

  @override
  String get photoCheckingSharp => 'Suuraan ifa ta\'uu isaa mirkaneessaa jirra…';

  @override
  String get photoBlurry =>
      'Suuraan kun ifa miti. Bilbila osoo hin sochoosin, iddoo ifa gahaa qabutti irra deebi\'ii kaasi.';

  @override
  String get photoBlurryAccepted => 'Ammas xiqqoo ifa miti, garuu kanatti fayyadamna. Gareen keenya ni ilaala.';

  @override
  String get kycLiveTitle => 'Mirkaneessa fuulaa kallattii';

  @override
  String get kycLiveBody =>
      'Yeroo sochii salphaa muraasa gootu kaameraan fuula kee hordofa. Suuraa ykn viidiyoo osoo hin taane dhuguma ati ta\'uu kee nutti agarsiisa.';

  @override
  String get kycLiveStart => 'Mirkaneessa fuulaa jalqabi';

  @override
  String get kycLiveDone => 'Mirkaneessi fuulaa xumurameera';

  @override
  String get kycLiveAgain => 'Irra deebi\'ii godhi';

  @override
  String get kycLiveExpired => 'Mirkaneessi fuulaa yeroon isaa darbeera. Maaloo irra deebi\'ii godhi.';

  @override
  String get liveTitle => 'Mirkaneessa fuulaa kallattii';

  @override
  String liveStep(String step, String total) {
    return '$step keessaa $total';
  }

  @override
  String get liveStarting => 'Kaameraa jalqabsiisaa jira…';

  @override
  String get liveSending => 'Mirkaneessa fuula keetii nageenyaan ergaa jira…';

  @override
  String get liveStartFailed =>
      'Mirkaneessi fuulaa jalqabuu hin dandeenye. Interneetii kee ilaalii irra deebi\'ii yaali.';

  @override
  String get liveCameraFailed =>
      'Kaameraan jalqabuu hin dandeenye. Appiiwwan biroo itti fayyadaman cufii irra deebi\'ii yaali.';

  @override
  String get liveSendFailed => 'Mirkaneessi fuula keetii erguu hin dandeenye. Irra deebi\'ii yaali.';

  @override
  String get livePrivate =>
      'Kaameraa asitti kan argitu ati qofa. Suuraawwan iccitiidhaan garee eenyummaa keenyaaf ergamu.';

  @override
  String get liveStraight => 'Kallattiin gara kaameraa ilaali';

  @override
  String get liveTurnLeft => 'Mataa kee gara bitaatti garagalchi';

  @override
  String get liveTurnRight => 'Mataa kee gara mirgaatti garagalchi';

  @override
  String get liveLookUp => 'Gara olii ilaali';

  @override
  String get liveLookDown => 'Gara gadii ilaali';

  @override
  String get liveOpenMouth => 'Afaan kee bani';

  @override
  String get liveBlink => 'Ija kee cufii bani';

  @override
  String get liveSmile => 'Seeqi';

  @override
  String get liveHintFindFace => 'Fuula kee geengoo keessa galchi';

  @override
  String get liveHintOneFace => 'Maaloo fuula kee qofa';

  @override
  String get liveHintCloser => 'Xiqqoo dhihaadhu';

  @override
  String get liveHintCenter => 'Fuula kee gara giddugaleessaatti fidi';

  @override
  String get liveHintHoldStill => 'Yeroo muraasaaf osoo hin sochoin turi';

  @override
  String get liveHintStraightFirst => 'Dura gara kaameraatti garagali';

  @override
  String get liveHintHold => 'Gaarii, akkasumatti turi…';

  @override
  String get liveStruggle => 'Hin ariifatin. Ifni gaariin fuula kee irratti ni gargaara.';

  @override
  String get today => 'Har\'a';

  @override
  String get yesterday => 'Kaleessa';

  @override
  String starsOf(String stars) {
    return 'Urjii 5 keessaa $stars';
  }

  @override
  String get organizerRecord => 'Seenaa kaffaltii qindeessaa';

  @override
  String get goalReachedLine => 'Galmi milkaa\'eera. Baga gammaddan!';

  @override
  String goalLeftLine(String amount) {
    return '$amount hafeera';
  }

  @override
  String get chatTitle => 'Haasawa garee';

  @override
  String chatMembers(String count) {
    return 'Miseensota $count';
  }

  @override
  String get chatWrite => 'Ergaa barreessi';

  @override
  String get chatSafety =>
      'Herrega appii keessatti mul\'atu qofatti kaffalaa. Namni Digital Ekub irraa as PIN ykn koodii keessan hin gaafatu.';

  @override
  String get chatReadOnly => 'Haasawni kun amma dubbisuuf qofa.';

  @override
  String get chatNotSent => 'Hin ergamne. Irra deebi\'uuf tuqi.';

  @override
  String get chatRemoved => 'Ergaan haqameera';

  @override
  String get chatRemove => 'Ergaa haqi';

  @override
  String get chatRemoveConfirm => 'Ergaa kana miseensota garee hundaaf haqxaa?';

  @override
  String get chatOrganizer => 'Qindeessaa';

  @override
  String chatPaid(String name, String round) {
    return '$name marsaa ${round}f kaffaleera';
  }

  @override
  String chatPaidLate(String name, String round) {
    return '$name marsaa ${round}f kaffaleera (turtiin)';
  }

  @override
  String chatJoined(String name) {
    return '$name Ekubii makameera';
  }

  @override
  String chatRoundOpened(String round) {
    return 'Marsaan $round banameera';
  }

  @override
  String chatDueBy(String time) {
    return 'Hanga $time kaffalaa';
  }

  @override
  String chatRoundDone(String round) {
    return 'Marsaan $round xumurameera';
  }

  @override
  String chatPotTo(String name, String round) {
    return '$name qarshii marsaa $round fudhata';
  }

  @override
  String get chatEkubDone => 'Ekubiin xumurameera. Hunda keessan galatoomaa!';

  @override
  String get chatAnnouncement => 'Beeksisa qindeessaa irraa';

  @override
  String get chatDrawn => 'Tartiibni carraadhaan murteeffameera';

  @override
  String get liveDrawTitle => 'Carraa kallattii';

  @override
  String get liveDrawNone => 'Carraan kallattii karoorfame hin jiru.';

  @override
  String get liveDrawCancel => 'Carraa kallattii haqi';

  @override
  String get liveDrawCancelConfirm => 'Miseensonni akka haqame ni beeksifamu. Booda haaraa karoorsuu dandeessu.';

  @override
  String get liveDrawCancelled => 'Carraan kallattii haqameera';

  @override
  String liveDrawFailed(String reason) {
    return 'Carraan gaggeeffamuu hin dandeenye: $reason';
  }

  @override
  String get liveDrawFailedShort => 'Carraan kallattii gaggeeffamuu hin dandeenye';

  @override
  String get liveDrawWhyNotFull => 'iddoon hundi hin qabamne';

  @override
  String get liveDrawWhyNotConfirmed => 'miseensonni hundi hin mirkaneessine';

  @override
  String get liveDrawWhyMembersChanged => 'erga beeksifamee booda miseensonni jijjiiramaniiru';

  @override
  String get liveDrawWhyAlreadyDrawn => 'tartiibni dursee murteeffameera';

  @override
  String get liveDrawWhyOther => 'rakkoon uumameera';

  @override
  String get liveDrawStarting => 'Jalqabaa jira…';

  @override
  String liveDrawAt(String time) {
    return 'Carraa kallattii $time';
  }

  @override
  String get liveDrawTogether => 'Namni hundi yeroo tokkotti tartiibni yommuu mul\'atu ilaala.';

  @override
  String liveDrawInIt(String count) {
    return 'Miseensota $count carraa keessa';
  }

  @override
  String get liveDrawFingerprint => 'Mallattoo cufame';

  @override
  String liveDrawFingerprintWhy(String time) {
    return '$time maxxanfame, osoo namni tokkollee tartiiba hin beekin. Carraa booda bilbilli keessan sanyiin walsimuu isaa mirkaneessa.';
  }

  @override
  String liveDrawTurn(String n) {
    return 'Gahee $n';
  }

  @override
  String get liveDrawAllDrawn => 'Gaheen hundi murteeffameera';

  @override
  String get liveDrawChecked => 'Bilbila kana irratti mirkanaa\'eera';

  @override
  String get liveDrawSeedMatches => 'Sanyiin mallattoo cufame waliin walsima';

  @override
  String get liveDrawOrderMatches => 'Tartiibni sanyii irraa argame';

  @override
  String get liveDrawReplay => 'Irra deebi\'ii ilaali';

  @override
  String liveDrawYou(String name) {
    return '$name (isin)';
  }

  @override
  String get liveDrawYourTurn => 'Gahee keessan';

  @override
  String get liveDrawWatch => 'Kallattiin ilaali';

  @override
  String get liveDrawHold => 'Carraa kallattii gaggeessi';

  @override
  String get liveDrawHoldHint =>
      'Yeroo filadhu: miseensi hundi beeksisa argata, tartiibni yommuu mul\'atus waliin ilaalu.';

  @override
  String get liveDrawWhen => 'Carraan yoom haa jalqabu?';

  @override
  String get liveDrawWhenHint => 'Miseensonni appii akka banan yeroo kennaa.';

  @override
  String get liveDrawIn5 => 'Daqiiqaa 5 keessatti';

  @override
  String get liveDrawIn15 => 'Daqiiqaa 15 keessatti';

  @override
  String get liveDrawIn60 => 'Sa\'aatii 1 keessatti';

  @override
  String get liveDrawPick => 'Guyyaa fi sa\'aatii filadhu';

  @override
  String get myGoalsTitle => 'Galmoota koo';

  @override
  String get myGoalsIntro =>
      'Ekubii keessan kamiyyuu keessatti galma kaa\'aa, fakkeenyaaf konkolaataa ykn kaffaltii mana barumsaa, hammam akka hafe ilaalaa.';

  @override
  String get myGoalsNoEkubs => 'Ammaaf Ekubiin hin jiru';

  @override
  String get myGoalsNoEkubsHint => 'Ekubii makamaa ykn jalqabaa, achiis maaliif akka qusattan kaa\'aa.';

  @override
  String myGoalsSummary(String goals, String reached) {
    return 'Galmoota $goals · $reached milkaa\'an';
  }

  @override
  String myGoalsOf(String target) {
    return '$target keessaa qusatame';
  }

  @override
  String myGoalsSavedOf(String saved, String target) {
    return '$saved $target keessaa';
  }

  @override
  String myGoalsOnTrack(String count) {
    return 'Karaa sirrii irra: kaffaltii $count dabalataa Ekubii kana keessatti';
  }

  @override
  String myGoalsBeyond(String count, String left) {
    return 'Kaffaltii $count barbaachisa; Ekubiin kun $left qofa hafa';
  }

  @override
  String get myGoalsAddTitle => 'Galma dabali';

  @override
  String get myGoalsAddHint => 'As maaliif qusachaa jirtu?';

  @override
  String get myGoalsNoAutoPay =>
      'Gumaacha hunda akkuma duraan ofii keessaniin kaffaltu. Galmoonni guddina keessan qofa agarsiisu.';

  @override
  String get tgTitle => 'Bootii Telegram';

  @override
  String get tgIntro => 'Yaadachiistota fi bu\'aa carraa Telegram irratti';

  @override
  String get tgLinked => 'Telegram walqabateera';

  @override
  String get tgNotLinked => 'Telegram hin walqabanne';

  @override
  String get tgDoesRemind => 'Yaadachiisa kaffaltii guyyaa tokko dura fi guyyaa sana';

  @override
  String get tgDoesDraw => 'Bu\'aa carraa fi beeksisa carraa kallattii';

  @override
  String get tgDoesProof =>
      'Suuraa kaffaltii keessanii haasawa keessatti ergaa; akkuma appii keessatti fe\'amu sakatta\'iinsa wal fakkaataa darba';

  @override
  String get tgConnect => 'Telegram walqabsiisi';

  @override
  String get tgOpenAgain => 'Telegram irra deebi\'ii bani';

  @override
  String tgPending(String time) {
    return 'Telegram keessatti Start tuqaa. Liinkiin al tokko qofa, hanga $time hojjeta.';
  }

  @override
  String get tgCheck => 'Start tuqeera: mirkaneessi';

  @override
  String get tgSafe => 'Liinkiin koodii al tokkoo herrega keessan qofaaf hojjetame qaba. Nama kamiifuu hin dabarsinaa.';

  @override
  String get tgNotAvailable => 'Bootiin Telegram ammaaf hin banamne. Dhiyootti deebi\'aa ilaalaa.';

  @override
  String tgLinkedSince(String date) {
    return '$date irraa jalqabee walqabateera';
  }

  @override
  String get tgUnlink => 'Telegram addaan kuti';

  @override
  String get tgUnlinkConfirm =>
      'Bootiin ergaa isinii erguu dhaaba. Yeroo kamiyyuu irra deebi\'uu walqabsiisuu dandeessu.';

  @override
  String get tgUnlinked => 'Telegram addaan cite';

  @override
  String get appearance => 'Bifa';

  @override
  String get themeLight => 'Ifaa';

  @override
  String get themeDark => 'Dukkana';

  @override
  String get howToVideos => 'Viidiyoo qajeelfamaa';

  @override
  String get howToSeeAll => 'Hunda ilaali';

  @override
  String get howToIntro =>
      'Viidiyoo gaggabaaboo tarkaanfii hunda bilbila irratti agarsiisan. Bakka tokkotti rakkattanii? Isa sanaaf ta\'e ilaalaa.';

  @override
  String get howToPlayFailed => 'Viidiyoon hin banamne. Interneetii keessan ilaalaatii irra deebi\'aa yaalaa.';

  @override
  String get videoCreateAccount => 'Herrega banaa';

  @override
  String get videoCompleteProfile => 'Odeeffannoo keessan guutaa';

  @override
  String get videoPassKyc => 'Mirkaneessa eenyummaa darbaa';

  @override
  String get videoFillForm => 'Unka itti makamuu guutaa';

  @override
  String get videoCreateEkub => 'Ekub uumaa';

  @override
  String get videoJoinEkub => 'Ekub nama biraa itti makamaa';

  @override
  String get videoMakePayment => 'Kaffaltii raawwadhaa';

  @override
  String get videoLiveDraw => 'Carraan kallattii akkamitti hojjeta';

  @override
  String get videoWithdraw => 'Qarshii keessan fudhadhaa';

  @override
  String get videoConnectTelegram => 'Telegram walqabsiisaa';

  @override
  String get videoPromo => 'Digital Ekub maali?';

  @override
  String get videoHussV2 => 'Digital Ekub dura fi booda';

  @override
  String get videoHuss => 'Seenaa qusannaa Abebe';

  @override
  String videoStep(String n) {
    return 'Sadarkaa $n';
  }

  @override
  String get collectCompanyShort => 'Herrega Digital Ekub';

  @override
  String get collectCompanyNoPlan =>
      'Miseensonni Digital Ekub-iif kaffalu; inni marsaa tokkoon tokkoon qarshii ni kaffala. Subscription hin barbaachisu.';

  @override
  String get needsPlanTitle => 'Kun subscription barbaada';

  @override
  String get needsPlanBody =>
      'Yoo miseensonni kallattiin siif ykn mo\'ataa tokkoon tokkoof kaffalan, karoora kaffaltii qabu si barbaachisa.';

  @override
  String get needsPlanOrCompany => 'Ykn herrega Digital Ekub filadhu: karoorri hin barbaachisu.';

  @override
  String get seePlans => 'Karoorota ilaali';

  @override
  String get errTermsFirst => 'Dura haalawwan herrega Digital Ekub dubbisii fudhadhu.';

  @override
  String termsRate(String rate) {
    return 'Digital Ekub qarshii marsaa tokkoon tokkoo irraa $rate ni qabata.';
  }

  @override
  String get termsNoRate => 'Digital Ekub amma komishinii tokkollee hin fudhatu.';

  @override
  String termsAcceptedOn(String date) {
    return 'Haalawwan kana $date fudhatteetta.';
  }

  @override
  String get termsChanged => 'Erga ati yeroo dhumaaf fudhattee haalawwan jijjiiramaniiru. Irra deebi\'ii dubbisi.';

  @override
  String get termsAccept => 'Haalawwan kana nan fudhadha';

  @override
  String get errorSubscriptionRequired =>
      'Miseensonni siif ykn mo\'ataa tokkoon tokkoof akka kaffalan subscription barbaachisa. Karoora filadhu, ykn miseensonni herrega Digital Ekub-tti akka kaffalan godhi.';

  @override
  String get errorTermsRequired => 'Ekub karaa herrega Digital Ekub geggeessuu dura haalawwan isaa fudhadhu.';

  @override
  String get errorTermsChanged => 'Osoo dubbisaa jirtuu haalawwan jijjiiraman. Irra deebi\'ii dubbisi.';

  @override
  String get potOverTitle => 'Qarshii karoorri kee hayyamu caalu';

  @override
  String potOverBody(String pot, String max) {
    return 'Qarshiin marsaa tokkoo $pot ta\'a. Karoorri kee hanga $max qofa hayyama.';
  }

  @override
  String get potOverFix => 'Hanga qarshii ykn lakkoofsa miseensotaa hir\'isi, ykn karoora guddaa filadhu.';

  @override
  String get seeBiggerPlans => 'Karoorota guguddaa ilaali';

  @override
  String get errPotOverPlan => 'Qarshiin marsaa tokkoo hanga karoorri kee hayyamu caala.';

  @override
  String planPotYours(String pot) {
    return 'Yeroo miseensonni siif ykn mo\'ataa tokkoon tokkoof kaffalan, qarshiin marsaa tokkoo hanga $pot ta\'uu danda\'a.';
  }

  @override
  String planUpgrade(String name) {
    return 'Gara $name-tti ol guddisi';
  }

  @override
  String get planUpgradeCredit => 'Guyyoonni karoora keetii hin fayyadamne gatii irraa hir\'atu.';

  @override
  String get planLater => 'Yeroo karoorri kee xumuramu gara karoora kanaatti ce\'uu dandeessa.';

  @override
  String planCommissionYours(String rate) {
    return 'Iqqubota herrega Digital Ekub-tiin kaffalaman: qarshii marsaa hunda irratti komishinii $rate.';
  }

  @override
  String planWaitingChecking(String plan) {
    return 'Ergaa kee mirkaneessaa jirra. $plan yeroo mirkanaa\'u jalqaba; yeroon isaas guyyaa sanaa kaasee lakkaa\'ama.';
  }

  @override
  String planWaitingPay(String plan) {
    return '$plan yeroo kaffalamu jalqaba; yeroon isaas guyyaa sanaa kaasee lakkaa\'ama.';
  }

  @override
  String get planTagWaiting => 'Kaffaltii eegaa jira';

  @override
  String get planTagNext => 'Sadarkaa itti aanu';

  @override
  String get planRowPublic => 'Iqqubota ummataa fuula \'Barbaadi\' irratti';

  @override
  String get payFromWhich => 'Lakkoofsa kamirraa';

  @override
  String get payAnotherNumber => 'Lakkoofsa biraa';

  @override
  String planGivesGroups(String n) {
    return 'Iqqubota $n yeroo tokkotti';
  }

  @override
  String planGivesMembers(String n) {
    return 'Tokkoon tokkoo keessatti hanga miseensota $n';
  }

  @override
  String planGivesCommission(String rate) {
    return 'Iqqubota Digital Ekub-tiin kaffalaman irratti komishinii $rate';
  }

  @override
  String get planGivesReports => 'Gabaasa Iqqubota keetii';

  @override
  String planPotUpTo(String pot) {
    return 'Hanga $pot';
  }

  @override
  String get planPotAny => 'Daangaa hin qabu';

  @override
  String get planPotEachRound => 'qarshii marsaa tokkoo';

  @override
  String get planNow => 'Karoorri ati amma qabdu kana.';

  @override
  String get planStartsWhenPaid => 'Yeroo kaffalamu jalqaba.';

  @override
  String get uploadUnreadable => 'Suuraa kana dubbisuu hin dandeenye. Suuraa iskiriinii haaraa kaasii ergi.';

  @override
  String get uploadIncomplete => 'Faayilli guutummaatti hin geenye. Maaloo irra deebi\'ii yaali.';

  @override
  String get uploadUnsafe =>
      'Faayilli kun balaa qabaachuu waan fakkaatuuf haqameera. Bakka isaa suuraa iskiriinii ergi.';

  @override
  String signedWithId(String id) {
    return 'Eenyummaa: $id';
  }

  @override
  String get roundStateSoon => 'Kan dhufu';

  @override
  String get roundStateDue => 'Kan kaffalamu';

  @override
  String get roundStateLate => 'Turtee';

  @override
  String get roundStatePaying => 'Kaffalamaa jira';

  @override
  String get roundStateChecking => 'Mirkanaa\'aa jira';

  @override
  String get roundStateRefused => 'Hin fudhatamne';

  @override
  String get roundStatePaid => 'Kaffalameera';

  @override
  String get roundPayFrom => 'Irraa kaffaluu dandeessa';

  @override
  String get roundPayBy => 'Hanga kanaatti kaffali';

  @override
  String get roundWasDue => 'Guyyaan kaffaltii ture';

  @override
  String get roundLateAfter => 'Kana booda turtii';

  @override
  String get roundLateFeeIncluded => 'Adabbii turtii (dabalameera)';

  @override
  String get roundPaidOn => 'Guyyaa kaffalame';

  @override
  String roundOpensNote(String number) {
    return 'Marsaan $number yeroo jalqabu kaffaltiin ni banama. Guyyaan kaffaltii osoo hin ga\'in si yaadachiifna.';
  }

  @override
  String roundWaitingNote(String date, String who) {
    return '$date akka ergite himteetta. $who ni mirkaneessa, yeroo baay\'ee guyyaa tokko keessatti, ergaas siif ergina.';
  }

  @override
  String get roundPayingNote => 'Kaffaltiin kee karaa irra jira. Fuulli kun ofumaan haaromfama.';

  @override
  String get roundRefusedWhy => 'Sababa hin fudhatamneef:';

  @override
  String get roundStepSend => 'Maallaqa ergi';

  @override
  String get roundStepTell => 'Akka ergite nutti himi';

  @override
  String roundStepCheck(String who) {
    return '$who ni mirkaneessa';
  }

  @override
  String get checkerRecipient => 'Miseensa marsaa kana fudhatu';

  @override
  String get checkerOrganizer => 'Qindeessaan';

  @override
  String get checkerCompany => 'Hojjettoota Digital Ekub';

  @override
  String get checkerPlatform => 'Digital Ekub';

  @override
  String get payToRecipient => 'miseensa marsaa kana fudhatuuf';

  @override
  String get payToOrganizer => 'qindeessaaf';

  @override
  String get roundSendTo => 'Asitti ergi';

  @override
  String get roundHowToPay => 'Akkamitti akka kaffaltu';

  @override
  String roundSendExactly(String amount) {
    return 'Sirriitti $amount herrega kana keessaa tokkotti ergi. Lakkoofsa garagalchii appii baankii yookaan waalleetii keetti maxxansi.';
  }

  @override
  String roundGiveTo(String who) {
    return 'Akka Ekubiin keessan waliigaletti maallaqa $who kenni yookaan ergi. Achii asitti nutti himi.';
  }

  @override
  String get roundWhereSent => 'Eessatti ergite?';

  @override
  String get roundCash => 'Maallaqa callaa, harkaan';

  @override
  String get roundWhenGave => 'Yeroo kennite';

  @override
  String get roundSendForCheck => 'Mirkaneeffamuuf ergi';

  @override
  String roundSentThanks(String who) {
    return 'Galatoomi. $who mirkaneessee ni raggaasisa. Yeroo xumurame ergaa siif ergina.';
  }

  @override
  String get roundWalletHint =>
      'Waalleetii moobaayilaa keetiin kaffali. Battalumatti mirkanaa\'a: nagaheen yookaan suuraan hin barbaachisu.';

  @override
  String get roundShowReceipt => 'Nagahee agarsiisi';

  @override
  String get roundHideReceipt => 'Nagahee dhoksi';

  @override
  String roundCheckedBy(String who) {
    return '$who mirkaneessee ni raggaasisa. Hanga sanatti \"mirkanaa\'aa jira\" jedha.';
  }

  @override
  String get ruleDeadline => 'Guyyaa dhumaa kaffaltii';

  @override
  String ruleDeadlineSameDay(String time) {
    return 'Guyyaa marsaan banamu, hanga ${time}tti';
  }

  @override
  String ruleDeadlineNextDay(String time) {
    return 'Guyyaa marsaan banamee booda jiru, hanga ${time}tti';
  }

  @override
  String ruleDeadlineDays(String days, String time) {
    return 'Marsaan erga banamee guyyaa $days booda, hanga ${time}tti';
  }

  @override
  String get ruleGraceNone => 'Akkuma guyyaan dhumaa darbeen';

  @override
  String get ruleGraceOne => 'Guyyaa dhumaa booda sa\'aatii 1';

  @override
  String ruleGraceAfter(String hours) {
    return 'Guyyaa dhumaa booda sa\'aatii $hours';
  }

  @override
  String get ruleLateFeeNone => 'Hin jiru';

  @override
  String ruleLateFeeFixed(String amount) {
    return 'Kaffaltii tursiifame tokkoon tokkoon $amount';
  }

  @override
  String ruleLateFeePercent(String percent) {
    return 'Kaffaltii tursiifame irraa $percent%';
  }

  @override
  String get comingSoon => 'Dhiyootti ni dhufa';

  @override
  String get errAfterMidnight => 'Sa\'aatii 00:00 booda jiru filadhu: marsaan halkan walakkaa jalqaba';

  @override
  String get errPayoutNextDay =>
      'Maallaqa marsaa yoo xiqqaate guyyaa 1 booda kenni. Sa\'aatii 09:00tti kaffalama; guyyuma sana immoo sun kaffaltiin osoo hin tursiifamin dura.';

  @override
  String get errPayoutTooLate =>
      'Baay\'ee tursiiseera: kaffaltiin marsaa itti aanu sana dura ga\'a. Guyyoota xiqqaa galchi.';

  @override
  String get errGraceTooLong =>
      'Baay\'ee dheeraa dha: maallaqni erga kaffaltiin marsaa itti aanu ga\'ee booda kennama. Sa\'aatii xiqqaa galchi.';

  @override
  String get errorScheduleInvalid =>
      'Guyyaan dhumaa, yeroon dabalataa fi guyyaan kennaa wal hin simatan. Yaada jala isaanii jiru ilaali, ykn maallaqa guyyaa 1 booda kenni.';

  @override
  String get errorModeNotAvailable => 'Digital Ekub ammaaf maallaqa hin walitti qabu. \"Galmee qabata\" filadhu.';

  @override
  String get errorPlanLimit => 'Karoorri kee Ekub biraa hin hayyamu. Karoora guddaa filadhu ykn dura tokko cufi.';

  @override
  String get errorGroupState => 'Ekubiin kun kana booda akkasitti jijjiiramuu hin danda\'u.';

  @override
  String get errorChangedMeanwhile =>
      'Gidduu kanatti namni tokko Ekub kana jijjiireera. Irra deebi\'ii bani jijjiirama kee irra deebi\'i.';

  @override
  String get langEnglish => 'Afaan Ingiliffaa';

  @override
  String get langAmharic => 'Afaan Amaaraa';

  @override
  String get langOromo => 'Afaan Oromoo';

  @override
  String agreementTranslated(String language) {
    return 'Qindeessaan $language filate. Kun waliigaltee wahuma afaan keetiin.';
  }

  @override
  String agreementWrittenIn(String language) {
    return 'Qindeessaan ${language}n barreesse.';
  }

  @override
  String get placeMovedConfirm =>
      'Erga mallatteessitee booda tartiibni ati maallaqa itti fudhattu jijjiirameera. Ilaaliitii bakka kee irra deebi\'ii mirkaneessi. Irra deebi\'ii mallatteessuun si hin barbaachisu.';

  @override
  String get rulesChangedSignAgain =>
      'Erga mallatteessitee booda seerotni jijjiiramaniiru. Dubbisii irra deebi\'ii mallatteessi.';

  @override
  String get orderBeforeSigning =>
      'Osoo miseensotni hin mallatteessin dura murteessuun wayya. Mallattooleen ni turu; miseensa marsaa isaa booda jijjiirte qofatu bakka isaa irra deebi\'ee akka mirkaneessu gaafatama.';

  @override
  String get checkerMember => 'Miseensa Ekubii biraa';

  @override
  String checkerOrganizerNamed(String name) {
    return '$name, qindeessaa';
  }

  @override
  String checkerRecipientNamed(String name) {
    return '$name, kan marsaa kana fudhatu';
  }

  @override
  String get accountOfOrganizer => 'Herrega qindeessaa';

  @override
  String get accountOfRecipient => 'Herrega nama marsaa kanaa fudhatuu';

  @override
  String get accountOfCompany => 'Herrega Digital Ekub';

  @override
  String roundApprovedBy(String who) {
    return '$who maallaqni ga\'uu isaa mirkaneessee kaffaltii kee raggaasisa.';
  }

  @override
  String get ownShareTitle => 'Qooda kee';

  @override
  String get ownShareOrganizer =>
      'Maallaqa Ekubii kanaa kan walitti qabdu ati waan taateef qoodni kee si bira tura. Wanti ergamu hin jiru.';

  @override
  String get ownShareRecipient =>
      'Maallaqni marsaa kanaa siif waan kennamuuf qoodni kee si bira tura. Wanti ergamu hin jiru.';

  @override
  String get ownShareMark => 'Qooda koo akka kaffalameetti mallatteessi';

  @override
  String get ownShareNobody =>
      'Namni mirkaneessuu hin barbaachisu. Namoota Ekubii keessa jiran hundaaf akka kaffalameetti mul\'ata.';

  @override
  String get ownShareDone => 'Qoodni kee akka kaffalameetti galmaa\'eera. Miseensonni kaan akka kaffalameetti argu.';

  @override
  String get confirmTitle => 'Maallaqni kun si ga\'eeraa?';

  @override
  String confirmSaysPaid(String name) {
    return '$name akka siif kaffalan himu';
  }

  @override
  String get confirmReference => 'Eenyummaa daldalaa';

  @override
  String get confirmNoneGiven => 'Hin kennamne';

  @override
  String get confirmAmount => 'Hanga';

  @override
  String get confirmHow => 'Akkamitti';

  @override
  String get confirmSentTo => 'Herrega keetti kan ergame';

  @override
  String get confirmRisk => 'Kana of eeggannoon ilaali: wanti baratamaa hin taane qaba.';

  @override
  String get confirmCheckFirst =>
      'Osoo hin deebisin dura baankii ykn waalleetii kee banii maallaqni kun ga\'uu isaa mirkaneessi.';

  @override
  String get confirmNo => 'Lakki';

  @override
  String get confirmYes => 'Eeyyee, fudhadheera';

  @override
  String confirmWhyTitle(String name) {
    return 'Maaltu dogoggora? $name kana ni arga.';
  }

  @override
  String get confirmWhyHint => 'Fakkeenyaaf: maallaqni hin dhufne, ykn hanga biraa';

  @override
  String get confirmNoSend => 'Lakki, hin arganne';

  @override
  String confirmDoneYes(String name) {
    return 'Galatoomi. Kaffaltiin $name mirkanaa\'eera.';
  }

  @override
  String confirmDoneNo(String name) {
    return 'Ergameera. $name sababa kee argee irra deebi\'ee erguu danda\'a.';
  }

  @override
  String get confirmOpenProof => 'Ragaa isaan ergan bani';

  @override
  String get confirmShot => 'Suuraa dabarsaa';

  @override
  String get confirmShotTap => 'Guutummaatti ilaaluuf tuqi';

  @override
  String potPaidOf(String n, String total) {
    return '$n $total keessaa kaffalaniiru';
  }

  @override
  String get potPaidWord => 'kaffalan';

  @override
  String potRound(String n) {
    return 'Maallaqa marsaa $n';
  }

  @override
  String potOfCollected(String total) {
    return 'kan $total keessaa walitti qabame';
  }

  @override
  String get potAllPaid => 'Namni hundi kaffaleera.';

  @override
  String potAllPaidGoesTo(String name) {
    return 'Namni hundi kaffaleera. Maallaqni amma ${name}f kennama.';
  }

  @override
  String get potNoReceiver => 'Fudhataan ammaaf hin murtoofne';

  @override
  String potReceives(String name) {
    return '$name marsaa kana fudhata.';
  }

  @override
  String get potWhoPaid => 'Eenyutu kaffale';

  @override
  String potHandOverBy(String date) {
    return 'Maallaqni akkuma namni hundi kaffaleen kennama, yoo tursiise $date';
  }

  @override
  String get potFullToday => 'Maallaqni har\'aa guutameera';

  @override
  String get potFullWeek => 'Maallaqni torban kanaa guutameera';

  @override
  String get potFullMonth => 'Maallaqni ji\'a kanaa guutameera';

  @override
  String get potFullRound => 'Maallaqni marsaa kanaa guutameera';

  @override
  String get potHearAgain => 'Irra deebi\'ii dhaggeeffadhu';

  @override
  String get dayMonday => 'Wiixata';

  @override
  String get dayTuesday => 'Kibxata';

  @override
  String get dayWednesday => 'Roobii';

  @override
  String get dayThursday => 'Kamiisa';

  @override
  String get dayFriday => 'Jimaata';

  @override
  String get daySaturday => 'Sanbata';

  @override
  String get daySunday => 'Dilbata';

  @override
  String get moneyEveryone => 'Kaffaltii hundaa';

  @override
  String get moneyPotsTitle => 'Qabeenya kennaman';

  @override
  String get moneyConfirmedStaff => 'Hojjettoota Digital Ekub\'n mirkanaa\'e';

  @override
  String get moneyConfirmedProvider => 'Dhiyeessaa kaffaltiin mirkanaa\'e';

  @override
  String get moneyConfirmedOwn => 'Qooda ofii: namni biraa mirkaneessuun hin barbaachisne';

  @override
  String moneyConfirmedRecipient(String name) {
    return '$name, kan marsaa kana fudhateen mirkanaa\'e';
  }

  @override
  String moneyConfirmedOrganizer(String name) {
    return 'Qindeessaa ${name}n mirkanaa\'e';
  }

  @override
  String moneyNotReceived(String reason) {
    return 'Hin geenye: $reason';
  }

  @override
  String get moneyStatusConfirmed => 'Mirkanaa\'e';

  @override
  String get moneyStatusPending => 'Mirkanaa\'aa jira';

  @override
  String get moneyStatusRejected => 'Didame';

  @override
  String get moneyStatusReversed => 'Deebi\'e';

  @override
  String moneyRoundConfirmed(String amount) {
    return '$amount mirkanaa\'e';
  }

  @override
  String get moneyScreenshot => 'Suuraa iskiriinii';

  @override
  String get moneyMethodInApp => 'Appiicha keessaan';

  @override
  String get potStatusWaiting => 'Ammallee hin ergamne';

  @override
  String get potStatusSent => 'Ergameera, fudhataa eegaa jira';

  @override
  String get potStatusReceived => 'Ga\'eera';

  @override
  String get potStatusRefused => 'Didame';

  @override
  String get potStatusFailed => 'Hin milkoofne';

  @override
  String get potDirect => 'Miseensonni fudhataaf kallattiin kaffalan';

  @override
  String potSentOn(String date) {
    return '$date ergame';
  }

  @override
  String potAskedOn(String date) {
    return '$date gaafatame';
  }

  @override
  String potReceiverConfirmed(String date) {
    return 'Fudhataan $date mirkaneesse';
  }

  @override
  String get sheetTitle => 'Gabatee kaffaltii';

  @override
  String get sheetEntryBody => 'Miseensota hundaa fi marsaa hunda fuula tokko irratti. Excel\'f buufadhu.';

  @override
  String get sheetStatePaid => 'Kaffalameera';

  @override
  String get sheetStateChecking => 'Mirkanaa\'aa jira';

  @override
  String get sheetStateLate => 'Turiinsaan';

  @override
  String get sheetStateDue => 'Hin kaffalamne';

  @override
  String get sheetStateUpcoming => 'Yeroon isaa hin geenye';

  @override
  String get sheetStateExcused => 'Dhiifameera';

  @override
  String get sheetStateRejected => 'Hin geenye';

  @override
  String get sheetFilterAll => 'Haala hunda';

  @override
  String get sheetNowToday => 'Har\'a';

  @override
  String get sheetNowWeek => 'Torban kana';

  @override
  String get sheetNowTwoWeeks => 'Torban lamaan kana';

  @override
  String get sheetNowMonth => 'Ji\'a kana';

  @override
  String get sheetNow => 'Amma';

  @override
  String sheetRoundOf(String n, String total) {
    return 'marsaa $n kan $total keessaa';
  }

  @override
  String sheetPayBy(String date) {
    return 'Hanga $date kaffali';
  }

  @override
  String sheetPotTo(String name) {
    return 'Qabeenyi ${name}f kennama';
  }

  @override
  String get sheetCountPaid => 'kaffalan';

  @override
  String get sheetCountChecking => 'mirkanaa\'aa jira';

  @override
  String get sheetCountLate => 'turiinsaan';

  @override
  String get sheetCountDue => 'ammallee hin kaffalle';

  @override
  String get sheetEveryRound => 'Marsaa hunda';

  @override
  String get sheetMemberHint => 'Maqaa miseensaa';

  @override
  String get sheetTicksOnly => 'Mallattoo qofa';

  @override
  String get sheetDownload => 'Excel\'f buufadhu';

  @override
  String get sheetNobody => 'Calaltoota kanaan namni argame hin jiru.';

  @override
  String get sheetConfirmedRow => 'Kan mirkanaa\'e';

  @override
  String get sheetMember => 'Miseensa';

  @override
  String get sheetTurn => 'Dabaree';

  @override
  String sheetCsvRound(String n, String date) {
    return 'Marsaa $n, hanga $date kaffalama';
  }

  @override
  String get sheetCsvId => 'Eenyummaa';

  @override
  String sheetCsvBy(String name) {
    return '${name}n mirkanaa\'e';
  }

  @override
  String get sheetHint =>
      'Hangi qarshii (ETB)\'n. “Maallaqni kun si ga\'eeraa?” jedhuuf Eeyyee yoo jette saanduqni ofumaan magariisa ta\'a.';

  @override
  String get sheetToPay => 'Kan kaffalamu';

  @override
  String get sheetPaidAmount => 'Kan kaffalame';

  @override
  String get sheetSentOn => 'Kan ergame';

  @override
  String get sheetChecked => 'Kan mirkaneesse';

  @override
  String get sheetReason => 'Sababa';

  @override
  String get sheetOwnShare => 'Qooda ofii';

  @override
  String get sheetStaff => 'Hojjettoota';

  @override
  String get sheetNoRounds => 'Ammallee marsaan hin jiru';

  @override
  String get sheetNoRoundsBody => 'Ekubichi yommuu jalqabu gabateen ni guutama.';

  @override
  String get sheetShareFailed => 'Faayilichi qoodamuu hin dandeenye. Irra deebi\'ii yaali.';

  @override
  String get sheetLegendPaid => 'Kaffalamee mirkanaa\'e';

  @override
  String get sheetLegendChecking => 'Ergameera, mirkanaa\'aa jira';

  @override
  String get sheetLegendLate => 'Turiinsaan ykn hin geenye';

  @override
  String payOfRoundDay(String n, String total) {
    return 'Guyyaa $n kan $total';
  }

  @override
  String payOfRoundWeek(String n, String total) {
    return 'Torban $n kan $total';
  }

  @override
  String payOfRoundMonth(String n, String total) {
    return 'Ji\'a $n kan $total';
  }

  @override
  String payOfRoundPayment(String n, String total) {
    return 'Kaffaltii $n kan $total';
  }

  @override
  String get potCycleEach => 'Maallaqni kaffaltii hunda booda kennama.';

  @override
  String potCycleDays(String n) {
    return 'Miseensonni guyyaa guyyaan kaffalu; maallaqni guyyaa $n keessatti al tokko kennama.';
  }

  @override
  String potCycleWeeks(String n) {
    return 'Miseensonni torbaniin kaffalu; maallaqni torban $n keessatti al tokko kennama.';
  }

  @override
  String potCycleBiweekly(String n) {
    return 'Miseensonni torban lamaan kaffalu; maallaqni torban $n keessatti al tokko kennama.';
  }

  @override
  String potCycleMonths(String n) {
    return 'Miseensonni ji\'aan kaffalu; maallaqni ji\'a $n keessatti al tokko kennama.';
  }

  @override
  String get potEveryEach => 'Kaffaltii hunda waliin';

  @override
  String potEveryDays(String n) {
    return 'Guyyaa $n keessatti al tokko';
  }

  @override
  String potEveryWeeks(String n) {
    return 'Torban $n keessatti al tokko';
  }

  @override
  String potEveryMonths(String n) {
    return 'Ji\'a $n keessatti al tokko';
  }

  @override
  String get potFullYear => 'Maallaqni waggaa kanaa guutameera';

  @override
  String get potGoesOut => 'Maallaqni kan kennamu';

  @override
  String get errPaymentsPerRound => 'Kaffaltii 1 hanga 12 filadhu';

  @override
  String get errPublicCompany => 'Ekubii uummataa keessatti miseensonni herrega Digital Ekub kaffalu';

  @override
  String get visPublicCompanyBody =>
      'Erga ilaalamee booda Discover irratti mul\'ata. Miseensonni herrega Digital Ekub kaffalu.';

  @override
  String get visPublicLocked => 'Yeroo herregni Digital Ekub kaffaltii fudhachuu jalqabu banama.';

  @override
  String get publicPaysCompany =>
      'Ekubiin uummataa yeroo hunda Digital Ekub kaffala malee qindeessaa hin kaffalu. Gareen faayinaansii Digital Ekub kaffaltii hunda mirkaneessa, maallaqas ni kenna.';

  @override
  String payOpensOn(String date) {
    return 'Kaffaltiin $date banama. Guyyaan isaa osoo hin ga\'in si yaadachiifna.';
  }

  @override
  String get whenPotGoesOut => 'Maallaqni yoom kennama';

  @override
  String get runByDigitalEkub => 'Digital Ekubiin kan geggeeffamu';

  @override
  String csvPaymentColumn(String round, String payment) {
    return 'Marsaa $round, $payment';
  }
}
