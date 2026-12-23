import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../data.dart';

/// Signed-in sessions and trusted devices. Ending a session or forgetting a device needs the
/// PIN again (step-up, asked for by the interceptor).
class SecurityScreen extends ConsumerWidget {
  const SecurityScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final locale = Localizations.localeOf(context).languageCode;
    return ScreenGuide(
      id: 'security',
      steps: (l) => [
        GuideStep(l.guideSecurityTitle, l.guideSecurityBody),
        GuideStep(l.guideSecurityDevicesTitle, l.guideSecurityDevicesBody),
      ],
      child: Scaffold(
        appBar: AppBar(title: Text(l.sessions), actions: const [GuideButton()]),
        body: ListView(
          children: [
            Section(
              title: l.sessions,
              child: AsyncBody(
                value: ref.watch(sessionsProvider),
                onRetry: () => ref.invalidate(sessionsProvider),
                data: (sessions) => Panel(
                  children: [
                    for (final s in sessions)
                      ListTile(
                        leading: Icon(s.current ? Icons.smartphone : Icons.devices_other_outlined),
                        title: Text(s.current ? l.thisDevice : (s.deviceModel ?? s.platform ?? s.audience)),
                        subtitle: Text(formatDateTime(s.lastUsedAt, locale)),
                        trailing: s.current
                            ? null
                            : TextButton(
                                onPressed: () async {
                                  final ok = await runCommand(
                                    context,
                                    () => ref.read(apiProvider).auth.sessionRevoke(id: s.id),
                                  );
                                  if (ok) ref.invalidate(sessionsProvider);
                                },
                                style: TextButton.styleFrom(foregroundColor: context.colors.bad),
                                child: Text(l.endSession),
                              ),
                      ),
                  ],
                ),
              ),
            ),
            Section(
              title: l.devices,
              child: AsyncBody(
                value: ref.watch(devicesProvider),
                onRetry: () => ref.invalidate(devicesProvider),
                data: (devices) => Panel(
                  children: [
                    for (final d in devices)
                      ListTile(
                        leading: Icon(d.current ? Icons.smartphone : Icons.phone_android_outlined),
                        title: Text(d.current ? l.thisDevice : (d.model ?? d.platform)),
                        subtitle: Text(
                          d.lastSeenAt == null ? humanize(d.platform) : formatDateTime(d.lastSeenAt!, locale),
                        ),
                        trailing: d.current
                            ? null
                            : TextButton(
                                onPressed: () async {
                                  final ok = await runCommand(
                                    context,
                                    () => ref.read(apiProvider).auth.deviceRevoke(id: d.id),
                                  );
                                  if (ok) ref.invalidate(devicesProvider);
                                },
                                style: TextButton.styleFrom(foregroundColor: context.colors.bad),
                                child: Text(l.forgetDevice),
                              ),
                      ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
