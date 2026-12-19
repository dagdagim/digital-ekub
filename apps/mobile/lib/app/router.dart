import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../features/auth/auth_flow_screen.dart';
import '../features/contributions/contribution_screen.dart';
import '../features/ekubs/ekub_screen.dart';
import '../features/ekubs/ekubs_screen.dart';
import '../features/home/home_screen.dart';
import '../features/inbox/inbox_screen.dart';
import '../features/join/join_screen.dart';
import '../features/organizer/organizer_screen.dart';
import '../features/payouts/payout_screen.dart';
import '../features/profile/payout_accounts_screen.dart';
import '../features/profile/profile_screen.dart';
import '../features/profile/security_screen.dart';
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
                  GoRoute(
                    path: ':id',
                    builder: (_, s) => EkubScreen(id: s.pathParameters['id']!),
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
  Widget build(BuildContext context) {
    final l = context.l10n;
    return Scaffold(
      body: shell,
      bottomNavigationBar: NavigationBar(
        selectedIndex: shell.currentIndex,
        onDestinationSelected: (i) => shell.goBranch(i, initialLocation: i == shell.currentIndex),
        destinations: [
          NavigationDestination(
            icon: const Icon(Icons.home_outlined),
            selectedIcon: const Icon(Icons.home),
            label: l.navHome,
          ),
          NavigationDestination(
            icon: const Icon(Icons.donut_large_outlined),
            selectedIcon: const Icon(Icons.donut_large),
            label: l.navEkubs,
          ),
          NavigationDestination(
            icon: const Icon(Icons.notifications_none),
            selectedIcon: const Icon(Icons.notifications),
            label: l.navInbox,
          ),
          NavigationDestination(
            icon: const Icon(Icons.person_outline),
            selectedIcon: const Icon(Icons.person),
            label: l.navProfile,
          ),
        ],
      ),
    );
  }
}
