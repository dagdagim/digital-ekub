import 'package:flutter/services.dart' show HapticFeedback;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../features/auth/auth_flow_screen.dart';
import '../features/contributions/contribution_screen.dart';
import '../features/contributions/contributions_screen.dart';
import '../features/discover/discover_screen.dart';
import '../features/discover/how_to_videos.dart';
import '../features/disputes/disputes_screen.dart';
import '../features/ekubs/chat_screen.dart';
import '../features/ekubs/featured_screen.dart';
import '../features/ekubs/live_draw_screen.dart';
import '../features/ekubs/my_goals_screen.dart';
import '../features/ekubs/payment_sheet_screen.dart';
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
import '../features/profile/telegram_screen.dart';
import '../features/profile/certificates_screen.dart';
import '../features/profile/helping_screen.dart';
import '../features/profile/referrals_screen.dart';
import '../features/profile/verification_screen.dart';
import '../shared/theme/theme.dart' show ethiopicFallback;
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
                        path: 'live-draw',
                        parentNavigatorKey: rootNavigatorKey,
                        builder: (_, s) => LiveDrawScreen(groupId: s.pathParameters['id']!),
                      ),
                      GoRoute(
                        path: 'chat',
                        parentNavigatorKey: rootNavigatorKey,
                        builder: (_, s) => ChatScreen(groupId: s.pathParameters['id']!),
                      ),
                      GoRoute(
                        path: 'sheet',
                        parentNavigatorKey: rootNavigatorKey,
                        builder: (_, s) => PaymentSheetScreen(groupId: s.pathParameters['id']!),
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
      GoRoute(path: '/videos', builder: (_, _) => const HowToVideosScreen()),
      GoRoute(
        path: '/videos/:id',
        builder: (_, s) => HowToPlayerScreen(id: s.pathParameters['id']!),
      ),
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
      GoRoute(path: '/goals', builder: (_, _) => const MyGoalsScreen()),
      GoRoute(path: '/telegram', builder: (_, _) => const TelegramScreen()),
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
    body: TabArrival(index: shell.currentIndex, child: shell),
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

/// The four tabs as a floating dock: an ink pill on paper (a raised one in the dark) with a yellow
/// marker that glides to the tab you choose. Each tab is a button with its name.
class EkubNavBar extends StatelessWidget {
  const EkubNavBar({super.key, required this.index, required this.onSelect});

  final int index;
  final ValueChanged<int> onSelect;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final tabs = [
      (Glyph.home, l.navHome),
      (Glyph.ekubs, l.navEkubs),
      (Glyph.inbox, l.navInbox),
      (Glyph.profile, l.navProfile),
    ];
    final rest = dark ? c.ink3 : Colors.white.withValues(alpha: 0.62);
    final bottom = MediaQuery.paddingOf(context).bottom;
    return ColoredBox(
      color: c.canvas,
      child: Padding(
        padding: EdgeInsets.fromLTRB(Space.s4, Space.s2, Space.s4, Space.s3 + bottom),
        child: Container(
          height: 68,
          decoration: BoxDecoration(
            color: dark ? c.surface2 : c.ink,
            borderRadius: BorderRadius.circular(26),
            border: dark ? Border.all(color: c.line) : null,
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: dark ? 0.5 : 0.22),
                blurRadius: 26,
                spreadRadius: -4,
                offset: const Offset(0, 12),
              ),
            ],
          ),
          child: LayoutBuilder(
            builder: (context, box) {
              final w = box.maxWidth / tabs.length;
              return Stack(
                children: [
                  AnimatedPositioned(
                    duration: Motion.of(context, const Duration(milliseconds: 420)),
                    curve: Curves.easeOutBack,
                    left: index * w + 5,
                    top: 6,
                    bottom: 6,
                    width: w - 10,
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(20),
                        gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: [Color.lerp(c.gold, Colors.white, 0.18)!, c.gold],
                        ),
                        boxShadow: [
                          BoxShadow(color: c.gold.withValues(alpha: 0.35), blurRadius: 14, offset: const Offset(0, 4)),
                        ],
                      ),
                    ),
                  ),
                  Row(
                    children: [
                      for (final (i, (glyph, label)) in tabs.indexed)
                        Expanded(
                          child: _DockTab(
                            glyph: glyph,
                            label: label,
                            active: i == index,
                            rest: rest,
                            onTap: () {
                              HapticFeedback.selectionClick();
                              onSelect(i);
                            },
                          ),
                        ),
                    ],
                  ),
                ],
              );
            },
          ),
        ),
      ),
    );
  }
}

class _DockTab extends StatelessWidget {
  const _DockTab({
    required this.glyph,
    required this.label,
    required this.active,
    required this.rest,
    required this.onTap,
  });

  final Glyph glyph;
  final String label;
  final bool active;
  final Color rest;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final color = active ? EkubColors.sunInk : rest;
    final icon = GlyphIcon(glyph, active: active, color: color, size: 22);
    return Semantics(
      button: true,
      selected: active,
      label: label,
      child: ExcludeSemantics(
        child: InkResponse(
          onTap: onTap,
          radius: 34,
          highlightColor: Colors.transparent,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              if (active && Motion.on(context))
                TweenAnimationBuilder<double>(
                  tween: Tween(begin: 0.7, end: 1),
                  duration: Motion.slow,
                  curve: Motion.answer,
                  builder: (context, v, child) => Transform.scale(scale: v, child: child),
                  child: icon,
                )
              else
                icon,
              const SizedBox(height: 3),
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.fade,
                softWrap: false,
                style: TextStyle(
                  fontSize: 11.5,
                  height: 1.2,
                  fontWeight: active ? FontWeight.w700 : FontWeight.w500,
                  color: color,
                  fontFamilyFallback: ethiopicFallback,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
