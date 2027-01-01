// Phone screenshots of the main screens, drawn with the app's own fonts over fake data, for the
// design notes (docs/screenshots/mobile). They need no phone or server. Skipped unless asked for:
//
//   EKUB_SCREENSHOTS=1 flutter test test/screenshots
import 'dart:io';
import 'dart:ui' as ui;

import 'package:digital_ekub/app/oromo_localizations.dart';
import 'package:digital_ekub/app/phone_permissions.dart';
import 'package:digital_ekub/app/router.dart';
import 'package:digital_ekub/app/session.dart';
import 'package:digital_ekub/core/storage/secret_store.dart';
import 'package:digital_ekub/features/discover/discover_screen.dart';
import 'package:digital_ekub/features/ekubs/ekub_form_screen.dart';
import 'package:digital_ekub/features/ekubs/ekubs_screen.dart';
import 'package:digital_ekub/features/home/home_screen.dart';
import 'package:digital_ekub/features/inbox/inbox_screen.dart';
import 'package:digital_ekub/features/profile/profile_screen.dart';
import 'package:digital_ekub/features/launch/onboarding_screen.dart';
import 'package:digital_ekub/features/launch/splash.dart';
import 'package:digital_ekub/l10n/app_localizations.dart';
import 'package:digital_ekub/shared/theme/theme.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';

final _run = Platform.environment['EKUB_SCREENSHOTS'] == '1';
const _out = '../../docs/screenshots/mobile';

Future<void> _fonts() async {
  Future<void> family(String name, List<String> files) async {
    final loader = FontLoader(name);
    for (final f in files) {
      loader.addFont(rootBundle.load(f));
    }
    await loader.load();
  }

  const archivo = [
    'assets/fonts/Archivo-400.ttf',
    'assets/fonts/Archivo-500.ttf',
    'assets/fonts/Archivo-600.ttf',
    'assets/fonts/Archivo-700.ttf',
  ];
  await family('Archivo', archivo);
  await family('Roboto', archivo);
  await family('Archivo Wide', ['assets/fonts/ArchivoWide-700.ttf', 'assets/fonts/ArchivoWide-800.ttf']);
  final root = Platform.environment['FLUTTER_ROOT'] ?? 'C:/flutter';
  final icons = File('$root/bin/cache/artifacts/material_fonts/MaterialIcons-Regular.otf');
  if (icons.existsSync()) {
    final loader = FontLoader('MaterialIcons')..addFont(Future.value(ByteData.sublistView(icons.readAsBytesSync())));
    await loader.load();
  }
  // Phones draw Amharic with their own Noto Sans Ethiopic (the theme's fallback). The test engine
  // has none, so stand in a desktop Ethiopic font under that name when there is one.
  final ethiopic = [
    for (final f in [
      'C:/Windows/Fonts/ebrima.ttf',
      'C:/Windows/Fonts/ebrimabd.ttf',
      '/usr/share/fonts/truetype/noto/NotoSansEthiopic-Regular.ttf',
    ])
      if (File(f).existsSync()) File(f),
  ];
  if (ethiopic.isNotEmpty) {
    final loader = FontLoader('Noto Sans Ethiopic');
    for (final f in ethiopic) {
      loader.addFont(Future.value(ByteData.sublistView(f.readAsBytesSync())));
    }
    await loader.load();
  }
}

Map<String, Object?> _money(String amount) => {'amount': amount, 'currency': 'ETB'};

Map<String, Object?> _due() => {
  'id': 'o1',
  'group': {'id': 'g1', 'name': 'Merkato Traders'},
  'roundNumber': 4,
  'installmentNumber': 1,
  'paymentsPerRound': 1,
  'frequency': 'WEEKLY',
  'status': 'DUE',
  'amountDue': _money('2500.00'),
  'lateFeeDue': _money('0.00'),
  'totalDue': _money('2500.00'),
  'dueAt': '2027-01-14T09:00:00Z',
  'graceEndsAt': '2027-01-16T09:00:00Z',
  'isLate': false,
  'settledAt': null,
  'operatingMode': 'TRACKING',
  'collector': 'RECIPIENT_DIRECT',
  'receivingAccounts': <Object?>[],
  'checker': {'role': 'RECIPIENT', 'displayName': 'Sara Tesfaye'},
  'ownShare': false,
  'settlement': null,
  'payment': null,
  'paymentOptions': <Object?>[],
  'allowedActions': <Object?>[],
};

Map<String, Object?> _ekub(String id, String name, String amount, int members, int max, String status) => {
  ...ekubJson(id, name),
  'contribution': _money(amount),
  'memberCount': members,
  'maxMembers': max,
  'status': status,
};

Map<String, Object?> _open(
  String id,
  String name,
  String pay,
  String pot,
  int max,
  int left, {
  bool featured = false,
}) => {
  'id': id,
  'referenceCode': 'EK-$id',
  'name': name,
  'description': 'Shop owners around $name who save every week and take the pot in turn.',
  'contribution': _money(pay),
  'frequency': 'WEEKLY',
  'paymentsPerRound': 1,
  'runByDigitalEkub': false,
  'maxMembers': max,
  'availableSlots': left,
  'startDate': '2027-02-01',
  'payoutPerRound': _money(pot),
  'organizer': {
    'displayName': 'Almaz Bekele',
    'verified': true,
    'groupsCompleted': 4,
    'trust': {
      'score': 96,
      'stars': 5,
      'level': 'EXCELLENT',
      'onTime': 24,
      'late': 0,
      'missed': 0,
      'trustedPayer': true,
    },
  },
  'verificationStatus': 'VERIFIED',
  'minKycLevel': 'L1_BASIC',
  'featured': featured,
  'goal': {'name': 'A new bajaj', 'amount': _money('90000.00'), 'payoutCoversGoal': true},
};

const _me = {
  'id': 'u1',
  'phoneMasked': '+2519****4567',
  'status': 'ACTIVE',
  'kycLevel': 'L1_BASIC',
  'preferredLocale': 'en',
  'profile': {'givenName': 'Hana', 'fatherName': 'Tesfaye', 'address': <String, Object?>{}},
  'roles': ['CUSTOMER'],
  'capabilities': {
    'canOrganize': false,
    'canCreatePublicEkub': false,
    'maxActiveGroups': 3,
    'paidPlan': false,
    'companyEkubs': true,
  },
  'trust': {'score': 92, 'level': 'GOOD', 'onTime': 23, 'late': 1, 'missed': 0, 'trustedPayer': true},
  'createdAt': '2026-01-10T08:00:00Z',
  'etag': 'W/"1"',
};

/// The organizer agreement as the API writes it (organizer-agreement.ts), at a 2.5% commission.
const _terms = <String, Object?>{
  'version': '2026-12-31',
  'textHash': '9f2c6d0b3a1e4f5a6b7c8d9e0f1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c',
  'feeScheduleId': '0194f0a0-0000-7000-8000-000000000001',
  'basisPoints': 250,
  'fixedAmount': null,
  'accepted': false,
  'acceptedAt': null,
  'changedSinceLastAcceptance': false,
  'text': {
    'en': {
      'title': 'Terms for running an Ekub through the Digital Ekub account',
      'clauses': [
        "Members pay into Digital Ekub's account, and Digital Ekub pays each round's pot to the member whose turn it is.",
        "For this, Digital Ekub keeps 2.5% of each round's pot. The member whose turn it is receives the rest.",
        "The rate is written into an Ekub's rules when you create it, so members see it before they join, and a later change never applies to an Ekub that has already started.",
        'You run your Ekub honestly: you invite members, explain the rules and follow up late payments in the app. You never ask members to pay you outside the app.',
        "Digital Ekub may suspend an Ekub, or your right to organise, if the rules are broken or members' money is at risk.",
        'Ekubs run this way need no subscription.',
      ],
    },
    'am': {
      'title': 'ዕቁብን በዲጂታል እቁብ ሂሳብ በኩል ለማስኬድ የሚያስፈልጉ ውሎች',
      'clauses': [
        'አባላት ወደ ዲጂታል እቁብ ሂሳብ ይከፍላሉ፤ ዲጂታል እቁብም በየዙሩ ዕቁቡን ተራው ለደረሰው አባል ይከፍላል።',
        'ለዚህ አገልግሎት ዲጂታል እቁብ ከእያንዳንዱ ዙር ዕቁብ 2.5% ይይዛል፤ ቀሪውን ተራው የደረሰው አባል ይቀበላል።',
        'መጠኑ ዕቁቡን ሲከፍቱ በደንቦቹ ውስጥ ይጻፋል፤ አባላት ከመቀላቀላቸው በፊት ያዩታል፣ በኋላ የሚደረግ ለውጥም በተጀመረ ዕቁብ ላይ አይተገበርም።',
        'ዕቁብዎን በታማኝነት ያስኬዳሉ፦ አባላትን ይጋብዛሉ፣ ደንቦቹን ያስረዳሉ፣ የዘገዩ ክፍያዎችንም በመተግበሪያው ይከታተላሉ። አባላት ከመተግበሪያው ውጭ ለእርስዎ እንዲከፍሉ ፈጽሞ አይጠይቁም።',
        'ደንቦቹ ከተጣሱ ወይም የአባላት ገንዘብ አደጋ ላይ ከወደቀ ዲጂታል እቁብ ዕቁቡን ወይም የማደራጀት መብትዎን ሊያግድ ይችላል።',
        'በዚህ መንገድ ለሚካሄድ ዕቁብ ደንበኝነት (subscription) አያስፈልግም።',
      ],
    },
    'om': {
      'title': 'Haalawwan Ekub karaa herrega Digital Ekub geggeessuuf',
      'clauses': ['…', '…', '…', '…', '…', '…'],
    },
  },
};

Map<String, Object?> _note(String id, String title, String body, String? readAt) => {
  'id': id,
  'category': 'EKUB',
  'templateKey': 'X',
  'title': title,
  'body': body,
  'createdAt': '2026-12-23T08:30:00Z',
  'readAt': readAt,
};

FakeApi _api() => FakeApi()
  ..on('GET /api/v1/users/me', (_) => Reply.problem(404, 'NOT_FOUND'))
  ..on(
    'GET /api/v1/contributions',
    (r) => Reply(200, page(r.options.uri.queryParameters['status'] == 'DUE' ? [_due()] : [])),
  )
  ..on('GET /api/v1/contribution-records/pending-attestation', (_) => const Reply(200, <Object?>[]))
  ..on(
    'GET /api/v1/ekubs',
    (_) => Reply(
      200,
      page([
        _ekub('g1', 'Merkato Traders', '2500.00', 10, 10, 'ACTIVE'),
        _ekub('g2', 'Office Friends', '1000.00', 6, 8, 'RECRUITING'),
        _ekub('g3', 'Family Ekub', '500.00', 12, 12, 'ACTIVE'),
      ]),
    ),
  )
  ..on(
    'GET /api/v1/discovery/ekubs',
    (_) => Reply(200, {
      'featured': <Object?>[],
      'data': [
        _open('d1', 'Piassa Weekly', '1000.00', '12000.00', 12, 5, featured: true),
        _open('d2', 'Bole Savers', '2000.00', '20000.00', 10, 3),
        _open('d3', 'Kazanchis Ekub', '500.00', '5000.00', 10, 7),
      ],
      'page': {'nextCursor': null, 'limit': 30},
    }),
  )
  ..on('GET /api/v1/users/me', (_) => const Reply(200, _me))
  ..on(
    'GET /api/v1/notifications',
    (_) => Reply(200, {
      'data': [
        _note('n1', 'Your turn is next', 'Merkato Traders draws on Friday. You are in seat 4.', null),
        _note('n2', 'Payment confirmed', 'Almaz confirmed your 2,500 birr for round 6.', null),
        _note('n3', 'Reminder', 'Office Friends: 1,000 birr is due tomorrow.', '2026-12-20T09:00:00Z'),
      ],
      'page': {'nextCursor': null, 'limit': 50},
      'unreadCount': 2,
    }),
  )
  ..on('GET /api/v1/users/me/applications', (_) => Reply(200, page([])))
  ..on('GET /api/v1/users/me/organizer-agreement', (_) => const Reply(200, _terms))
  ..on('GET /api/v1/users/me/payout-accounts', (_) => const Reply(200, <Object?>[]))
  ..on('GET /api/v1/applications', (_) => Reply(200, page([])));

Widget _phone(Widget body, {int? tab, Brightness brightness = Brightness.light}) => ProviderScope(
  overrides: overrides(_api(), MemorySecretStore(), session: SessionStatus.signedIn),
  retry: (_, _) => null,
  child: MaterialApp(
    debugShowCheckedModeBanner: false,
    theme: buildTheme(brightness),
    locale: const Locale('en'),
    supportedLocales: AppLocalizations.supportedLocales,
    localizationsDelegates: [
      AppLocalizations.delegate,
      ...GlobalMaterialLocalizations.delegates,
      ...oromoFallbackDelegates,
    ],
    home: RepaintBoundary(
      key: const Key('shot'),
      child: tab == null
          ? body
          : Scaffold(
              body: body,
              bottomNavigationBar: EkubNavBar(index: tab, onSelect: (_) {}),
            ),
    ),
  ),
);

/// The whole screen, modal sheets included, for screens that never settle (looping drawings).
Widget _screen(Widget home, {String locale = 'en', List<Override> extra = const []}) => ProviderScope(
  overrides: [...overrides(_api(), MemorySecretStore()), ...extra],
  retry: (_, _) => null,
  child: MaterialApp(
    debugShowCheckedModeBanner: false,
    theme: buildTheme(Brightness.light),
    locale: Locale(locale),
    supportedLocales: AppLocalizations.supportedLocales,
    localizationsDelegates: [
      AppLocalizations.delegate,
      ...GlobalMaterialLocalizations.delegates,
      ...oromoFallbackDelegates,
    ],
    builder: (context, child) => RepaintBoundary(key: const Key('shot'), child: child),
    home: home,
  ),
);

class _AllOff implements DevicePermissions {
  @override
  Future<AccessState> status(PhoneAccess access) async => AccessState.denied;
  @override
  Future<AccessState> request(PhoneAccess access) async => AccessState.denied;
  @override
  Future<void> openSettings(PhoneAccess access) async {}
}

Future<void> _shoot(WidgetTester tester, String name, {bool settle = true}) async {
  if (settle) await tester.pumpAndSettle();
  final boundary = tester.renderObject<RenderRepaintBoundary>(find.byKey(const Key('shot')));
  await tester.runAsync(() async {
    final image = await boundary.toImage(pixelRatio: 2);
    final png = await image.toByteData(format: ui.ImageByteFormat.png);
    Directory(_out).createSync(recursive: true);
    File('$_out/$name.png').writeAsBytesSync(png!.buffer.asUint8List());
  });
}

void main() {
  setUpAll(() async {
    if (_run) await _fonts();
  });

  void phone(WidgetTester tester) {
    tester.view
      ..physicalSize = const Size(411 * 3, 891 * 3)
      ..devicePixelRatio = 3;
    addTearDown(tester.view.reset);
  }

  Future<void> run(WidgetTester tester, Duration d) async {
    for (var t = Duration.zero; t < d; t += const Duration(milliseconds: 50)) {
      await tester.pump(const Duration(milliseconds: 50));
    }
  }

  testWidgets('splash', skip: !_run, (tester) async {
    phone(tester);
    await tester.pumpWidget(_screen(const LaunchSplash(child: SizedBox.expand())));
    await run(tester, const Duration(milliseconds: 1750));
    await _shoot(tester, '00-splash', settle: false);
  });

  for (final locale in ['en', 'am']) {
    testWidgets('welcome pages, $locale', skip: !_run, (tester) async {
      phone(tester);
      await tester.pumpWidget(
        _screen(
          OnboardingScreen(onCreateAccount: () {}, onSignIn: () {}),
          locale: locale,
        ),
      );
      for (var i = 1; i <= 3; i++) {
        await run(tester, const Duration(milliseconds: 1400));
        await _shoot(tester, '00-welcome-$i-$locale', settle: false);
        if (i < 3) await tester.tap(find.byKey(const ValueKey('onboarding-next')));
      }
    });
  }

  testWidgets('phone set-up question', skip: !_run, (tester) async {
    phone(tester);
    await tester.pumpWidget(
      _screen(
        Consumer(
          builder: (context, ref, _) => Scaffold(
            body: Center(
              child: TextButton(onPressed: () => askPermissionsOnce(context, ref), child: const Text('go')),
            ),
          ),
        ),
        extra: [
          devicePermissionsProvider.overrideWithValue(_AllOff()),
          initialPermissionsAskedProvider.overrideWithValue(false),
        ],
      ),
    );
    await tester.tap(find.text('go'));
    await _shoot(tester, '00-permissions');
  });

  testWidgets('home', skip: !_run, (tester) async {
    phone(tester);
    await tester.pumpWidget(_phone(const HomeScreen(), tab: 0));
    await _shoot(tester, '01-home');
  });

  testWidgets('home, dark', skip: !_run, (tester) async {
    phone(tester);
    await tester.pumpWidget(_phone(const HomeScreen(), tab: 0, brightness: Brightness.dark));
    await _shoot(tester, '02-home-dark');
  });

  testWidgets('inbox', skip: !_run, (tester) async {
    phone(tester);
    await tester.pumpWidget(_phone(const InboxScreen(), tab: 2));
    await _shoot(tester, '07-inbox');
  });

  testWidgets('profile', skip: !_run, (tester) async {
    phone(tester);
    await tester.pumpWidget(_phone(const ProfileScreen(), tab: 3));
    await _shoot(tester, '08-profile');
  });

  for (final locale in ['en', 'am']) {
    testWidgets('new Ekub through Digital Ekub: the terms, $locale', skip: !_run, (tester) async {
      phone(tester);
      await tester.pumpWidget(_screen(const EkubFormScreen(), locale: locale));
      await tester.pumpAndSettle();
      final company = find.text(locale == 'am' ? 'የዲጂታል እቁብ ሂሳብ' : 'Digital Ekub’s account');
      await tester.ensureVisible(company);
      await tester.pumpAndSettle();
      await tester.tap(company);
      await tester.pumpAndSettle();
      // The terms card from its commission line down to the accept button.
      await tester.drag(find.byType(Scrollable).first, const Offset(0, -260));
      await tester.pumpAndSettle();
      await _shoot(tester, '09-organizer-terms-$locale');
    });
  }

  testWidgets('my Ekubs', skip: !_run, (tester) async {
    phone(tester);
    await tester.pumpWidget(_phone(const EkubsScreen(), tab: 1));
    await _shoot(tester, '03-ekubs');
  });

  testWidgets('find an Ekub: the deck', skip: !_run, (tester) async {
    phone(tester);
    await tester.pumpWidget(_phone(const DiscoverScreen()));
    await _shoot(tester, '04-discover-deck');
    await tester.tap(find.byKey(const Key('deck.card.d1')));
    await tester.pumpAndSettle();
    await tester.drag(find.byType(ListView).first, const Offset(0, -260));
    await _shoot(tester, '05-discover-card-open');
  });

  testWidgets('find an Ekub, dark, second card', skip: !_run, (tester) async {
    phone(tester);
    await tester.pumpWidget(_phone(const DiscoverScreen(), brightness: Brightness.dark));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Next Ekub'));
    await _shoot(tester, '06-discover-dark');
  });
}
