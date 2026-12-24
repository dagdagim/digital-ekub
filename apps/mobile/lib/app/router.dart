import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../features/auth/auth_flow_screen.dart';
import '../features/contributions/contribution_screen.dart';
import '../features/contributions/contributions_screen.dart';
import '../features/discover/discover_screen.dart';
import '../features/disputes/disputes_screen.dart';
import '../features/ekubs/featured_screen.dart';
import '../features/ekubs/ekub_form_screen.dart';
import '../features/ekubs/round_screen.dart';
import '../features/ekubs/ekub_screen.dart';
import '../features/ekubs/ekubs_screen.dart';
import '../features/home/home_screen.dart';
import '../features/inbox/inbox_screen.dart';
import '../features/join/join_screen.dart';
import '../features/organizer/organizer_screen.dart';
import '../features/payouts/payout_screen.dart';
import '../features/profile/edit_profile_screen.dart';
import '../features/profile/notification_prefs_screen.dart';
import '../features/profile/payout_accounts_screen.dart';
import '../features/profile/profile_screen.dart';
import '../features/profile/security_screen.dart';
import '../features/profile/subscription_screen.dart';
import '../features/profile/certificates_screen.dart';
import '../features/profile/helping_screen.dart';
import '../features/profile/referrals_screen.dart';
import '../features/profile/verification_screen.dart';
import '../shared/widgets.dart';
import 'session.dart';

/// The navigator the router and the step-up dialog share.
final rootNavigatorKey = GlobalKey<NavigatorState>();

/// Where a signed-in or signed-out customer may be (docs/16: router guards by session state).
/// Signed out: only `/auth/*`. Signed in: never `/auth/*`. A deep link opened while signed out
/// is kept in `from` and opened after sign-in.
String? guard(SessionStatus status, Uri location) {
  final path = location.path;
  final inAuth = path.startsWith('/auth/');
  if (status == SessionStatus.signedOut) {
    if (inAuth) return null;
    final wanted = location.toString();
    return wanted == '/' || wanted == '/home'
        ? '/auth/login'
        : Uri(path: '/auth/login', queryParameters: {'from': wanted}).toString();
  }
  if (inAuth || path == '/') {
    final from = location.queryParameters['from'];
    // Only app paths: never a URL to somewhere else.
    return from != null && from.startsWith('/') && !from.startsWith('//') && !from.startsWith('/auth/')
        ? from
        : '/home';
  }
  return null;
}

final routerProvider = Provider<GoRouter>((ref) {
  final refresh = ValueNotifier<SessionStatus>(ref.read(sessionProvider));
  ref.listen(sessionProvider, (_, next) => refresh.value = next);
  final router = GoRouter(
    navigatorKey: rootNavigatorKey,
    initialLocation: '/home',
    refreshListenable: refresh,
    redirect: (context, state) => guard(refresh.value, state.uri),
    routes: [
      GoRoute(path: '/', redirect: (_, _) => '/home'),
      GoRoute(
        path: '/auth/login',
        builder: (_, _) => const AuthFlowScreen(mode: AuthMode.login, key: ValueKey('login')),
      ),
      GoRoute(
        path: '/auth/register',
        builder: (_, _) => const AuthFlowScreen(mode: AuthMode.register, key: ValueKey('register')),
      ),
      GoRoute(
        path: '/auth/reset',
        builder: (_, _) => const AuthFlowScreen(mode: AuthMode.reset, key: ValueKey('reset')),
      ),
      StatefulShellRoute.indexedStack(
        builder: (context, state, shell) => _Shell(shell),
        branches: [
          StatefulShellBranch(
            routes: [GoRoute(path: '/home', builder: (_, _) => const HomeScreen())],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/ekubs',
                builder: (_, _) => const EkubsScreen(),
                routes: [
                  // Before ':id', so "new" is never read as an Ekub id.
                  GoRoute(path: 'new', parentNavigatorKey: rootNavigatorKey, builder: (_, _) => const EkubFormScreen()),
                  GoRoute(
                    path: ':id',
                    builder: (_, s) => EkubScreen(id: s.pathParameters['id']!),
                    routes: [
                      GoRoute(
                        path: 'edit',
                        parentNavigatorKey: rootNavigatorKey,
                        builder: (_, s) => EkubFormScreen(id: s.pathParameters['id']),
                      ),
                      GoRoute(
                        path: 'featured',
                        parentNavigatorKey: rootNavigatorKey,
                        builder: (_, s) => FeaturedScreen(groupId: s.pathParameters['id']!),
                      ),
                      GoRoute(
                        path: 'rounds/:roundId',
                        parentNavigatorKey: rootNavigatorKey,
                        builder: (_, s) =>
                            RoundScreen(groupId: s.pathParameters['id']!, id: s.pathParameters['roundId']!),
                      ),
                    ],
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [GoRoute(path: '/inbox', builder: (_, _) => const InboxScreen())],
          ),
          StatefulShellBranch(
            routes: [GoRoute(path: '/profile', builder: (_, _) => const ProfileScreen())],
          ),
        ],
      ),
      GoRoute(
        path: '/contributions/:id',
        builder: (_, s) => ContributionScreen(id: s.pathParameters['id']!),
      ),
      GoRoute(
        path: '/payouts/:id',
        builder: (_, s) => PayoutScreen(id: s.pathParameters['id']!),
      ),
      GoRoute(
        path: '/join',
        builder: (_, s) => JoinScreen(initial: s.uri.queryParameters['code'] ?? s.uri.queryParameters['token']),
      ),
      GoRoute(path: '/security', builder: (_, _) => const SecurityScreen()),
      GoRoute(path: '/payout-accounts', builder: (_, _) => const PayoutAccountsScreen()),
      GoRoute(path: '/organizer', builder: (_, _) => const OrganizerScreen()),
      GoRoute(
        path: '/organizer/:id',
        builder: (_, s) => OrganizerEkubScreen(id: s.pathParameters['id']!),
      ),
      GoRoute(path: '/contributions', builder: (_, _) => const ContributionsScreen()),
      GoRoute(path: '/discover', builder: (_, _) => const DiscoverScreen()),
      GoRoute(
        path: '/discover/:id',
        builder: (_, s) => DiscoverDetailScreen(id: s.pathParameters['id']!),
      ),
      GoRoute(path: '/disputes', builder: (_, _) => const DisputesScreen()),
      GoRoute(
        path: '/disputes/:id',
        builder: (_, s) => DisputeScreen(id: s.pathParameters['id']!),
      ),
      GoRoute(path: '/verification', builder: (_, _) => const VerificationScreen()),
      GoRoute(path: '/certificates', builder: (_, _) => const CertificatesScreen()),
      GoRoute(path: '/helping', builder: (_, _) => const HelpingScreen()),
      GoRoute(path: '/referrals', builder: (_, _) => const ReferralsScreen()),
      GoRoute(path: '/profile/edit', builder: (_, _) => const EditProfileScreen()),
      GoRoute(path: '/notifications', builder: (_, _) => const NotificationPrefsScreen()),
      GoRoute(path: '/subscription', builder: (_, _) => const SubscriptionScreen()),
    ],
  );
  ref.onDispose(() {
    router.dispose();
    refresh.dispose();
  });
  return router;
});

class _Shell extends StatelessWidget {
  const _Shell(this.shell);

  final StatefulNavigationShell shell;

  @override
  Widget build(BuildContext context) => Scaffold(
    body: shell,
    bottomNavigationBar: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        const ActingBanner(),
        EkubNavBar(
          index: shell.currentIndex,
          onSelect: (i) => shell.goBranch(i, initialLocation: i == shell.currentIndex),
        ),
      ],
    ),
  );
}

/// The four tabs, with the app's own icons.
class EkubNavBar extends StatelessWidget {
  const EkubNavBar({super.key, required this.index, required this.onSelect});

  final int index;
  final ValueChanged<int> onSelect;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    return NavigationBar(
      selectedIndex: index,
      onDestinationSelected: onSelect,
      destinations: [
        for (final (glyph, label) in [
          (Glyph.home, l.navHome),
          (Glyph.ekubs, l.navEkubs),
          (Glyph.inbox, l.navInbox),
          (Glyph.profile, l.navProfile),
        ])
          NavigationDestination(icon: _NavGlyph(glyph), selectedIcon: _NavGlyph(glyph, active: true), label: label),
      ],
    );
  }
}

/// A tab's icon. The selected one is drawn solid and settles in with a small lift.
class _NavGlyph extends StatelessWidget {
  const _NavGlyph(this.glyph, {this.active = false});

  final Glyph glyph;
  final bool active;

  @override
  Widget build(BuildContext context) {
    final icon = GlyphIcon(glyph, active: active);
    if (!active || !Motion.on(context)) return icon;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0.82, end: 1),
      duration: Motion.slow,
      curve: Motion.answer,
      builder: (context, v, child) => Transform.scale(scale: v, child: child),
      child: icon,
    );
  }
}
