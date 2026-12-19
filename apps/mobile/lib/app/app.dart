import 'dart:async';

import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../features/auth/step_up_dialog.dart';
import '../features/data.dart';
import '../l10n/app_localizations.dart';
import '../shared/theme/theme.dart';
import 'providers.dart';
import 'router.dart';
import 'session.dart';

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

  @override
  Widget build(BuildContext context) {
    ref.listen(sessionProvider, (previous, next) {
      if (next == SessionStatus.signedIn && previous != SessionStatus.signedIn) _startPush();
    });
    return MaterialApp.router(
      onGenerateTitle: (context) => AppLocalizations.of(context).appTitle,
      routerConfig: ref.watch(routerProvider),
      locale: ref.watch(localeProvider),
      supportedLocales: AppLocalizations.supportedLocales,
      localizationsDelegates: [AppLocalizations.delegate, ...GlobalMaterialLocalizations.delegates],
      localeResolutionCallback: (locale, supported) =>
          supported.firstWhere((s) => s.languageCode == locale?.languageCode, orElse: () => const Locale('am')),
      theme: buildTheme(Brightness.light),
      darkTheme: buildTheme(Brightness.dark),
    );
  }
}
