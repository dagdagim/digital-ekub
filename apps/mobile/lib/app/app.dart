import 'dart:async';

import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../features/auth/step_up_dialog.dart';
import '../features/data.dart';
import '../features/launch/onboarding_screen.dart';
import '../features/launch/splash.dart';
import '../l10n/app_localizations.dart';
import 'oromo_localizations.dart';
import '../shared/theme/theme.dart';
import 'launch.dart';
import 'lite_mode.dart';
import 'phone_permissions.dart';
import 'providers.dart';
import 'router.dart';
import 'session.dart';
import 'theme_mode.dart';

/// The app: the Digital Ekub theme (shared/theme, the same tokens as the web), Amharic and English,
/// routing by session, the step-up PIN prompt and push while signed in.
class EkubApp extends ConsumerStatefulWidget {
  const EkubApp({super.key});

  @override
  ConsumerState<EkubApp> createState() => _EkubAppState();
}

class _EkubAppState extends ConsumerState<EkubApp> {
  @override
  void initState() {
    super.initState();
    ref.read(apiStackProvider).auth.stepUpPrompt = (verify) async {
      final context = rootNavigatorKey.currentContext;
      if (context == null || !context.mounted) return false;
      return showStepUpDialog(context, verify);
    };
    if (ref.read(sessionProvider) == SessionStatus.signedIn) _startPush();
    // Already past the welcome pages (an update, or a later start): ask once, after the splash.
    if (ref.read(onboardingProvider)) _askPermissionsSoon(ref.read(showSplashProvider) ? 2600 : 0);
  }

  /// The permission question comes after the welcome pages, on the screen they lead to.
  void _askPermissionsSoon(int afterMs) {
    if (ref.read(permissionsAskedProvider)) return;
    Future<void>.delayed(Duration(milliseconds: afterMs), () {
      final context = rootNavigatorKey.currentContext;
      if (!mounted || context == null || !context.mounted) return;
      unawaited(askPermissionsOnce(context, ref));
    });
  }

  void _startPush() {
    final api = ref.read(apiProvider);
    unawaited(
      ref
          .read(pushServiceProvider)
          .start(
            register: (token) => api.notifications.pushToken(body: PushTokenDto(fcmToken: token)),
            onMessage: (data) => refreshAfterPush(ref.invalidate, data),
          )
          .catchError((Object _) {
            // Push is a convenience: without it screens refresh when opened.
          }),
    );
  }

  /// Leaves the welcome pages for sign-in or registration; they are not shown again.
  void _finishOnboarding(String path) {
    unawaited(ref.read(onboardingProvider.notifier).complete());
    ref.read(routerProvider).go(path);
    _askPermissionsSoon(450); // Once the welcome pages have faded out.
  }

  /// Above the router: the start-up splash, and the welcome pages before the first sign-in.
  Widget _launch(BuildContext context, Widget? child) {
    final welcome = !ref.watch(onboardingProvider) && ref.watch(sessionProvider) == SessionStatus.signedOut;
    final lite = ref.watch(liteModeProvider);
    Widget body = AnimatedSwitcher(
      duration: lite ? Duration.zero : const Duration(milliseconds: 360),
      switchInCurve: Curves.easeOutCubic,
      child: welcome
          ? OnboardingScreen(
              key: const ValueKey('onboarding'),
              onCreateAccount: () => _finishOnboarding('/auth/register'),
              onSignIn: () => _finishOnboarding('/auth/login'),
            )
          : KeyedSubtree(key: const ValueKey('app'), child: child ?? const SizedBox.shrink()),
    );
    if (ref.read(showSplashProvider)) body = LaunchSplash(child: body);
    // Lite mode: every widget that honours the system's "remove animations" setting goes still.
    if (lite) body = MediaQuery(data: MediaQuery.of(context).copyWith(disableAnimations: true), child: body);
    return body;
  }

  /// Lite mode: pages switch without a transition.
  ThemeData _lite(ThemeData theme) => ref.watch(liteModeProvider)
      ? theme.copyWith(
          pageTransitionsTheme: const PageTransitionsTheme(
            builders: {TargetPlatform.android: _InstantTransitions(), TargetPlatform.iOS: _InstantTransitions()},
          ),
        )
      : theme;

  @override
  Widget build(BuildContext context) {
    ref.listen(sessionProvider, (previous, next) {
      if (next == SessionStatus.signedIn && previous != SessionStatus.signedIn) _startPush();
    });
    return MaterialApp.router(
      onGenerateTitle: (context) => AppLocalizations.of(context).appTitle,
      routerConfig: ref.watch(routerProvider),
      builder: _launch,
      locale: ref.watch(localeProvider),
      supportedLocales: AppLocalizations.supportedLocales,
      localizationsDelegates: [
        AppLocalizations.delegate,
        ...GlobalMaterialLocalizations.delegates,
        ...oromoFallbackDelegates,
      ],
      localeResolutionCallback: (locale, supported) =>
          supported.firstWhere((s) => s.languageCode == locale?.languageCode, orElse: () => const Locale('am')),
      theme: _lite(buildTheme(Brightness.light)),
      darkTheme: _lite(buildTheme(Brightness.dark)),
      // Light unless the member picked dark in Profile (not the phone's setting).
      themeMode: ref.watch(themeModeProvider),
    );
  }
}

class _InstantTransitions extends PageTransitionsBuilder {
  const _InstantTransitions();

  @override
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) => child;
}
