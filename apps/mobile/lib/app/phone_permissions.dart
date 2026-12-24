import 'dart:io' show Platform;

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:permission_handler/permission_handler.dart';

import '../core/push/push.dart';
import '../l10n/app_localizations.dart';
import '../shared/theme/tokens.dart';
import 'providers.dart';

/// What the app asks the phone for. Each is optional: saying no leaves the rest of the app as is.
enum PhoneAccess { notifications, camera, photos }

/// The phone's answer for one [PhoneAccess].
enum AccessState {
  granted,
  denied,

  /// Nothing to ask in this build or on this platform (tests, no push configured).
  unavailable,
}

/// The phone's permissions, behind an interface so tests and builds without push stay quiet.
abstract interface class DevicePermissions {
  Future<AccessState> status(PhoneAccess access);

  /// Shows the phone's own prompt where it still will, and returns the answer.
  Future<AccessState> request(PhoneAccess access);

  /// Opens this app's page in the phone's settings, for an access the phone will not ask again.
  Future<void> openSettings(PhoneAccess access);
}

/// Tests and embedded uses: nothing is asked.
class NoDevicePermissions implements DevicePermissions {
  const NoDevicePermissions();

  @override
  Future<AccessState> status(PhoneAccess access) async => AccessState.unavailable;

  @override
  Future<AccessState> request(PhoneAccess access) async => AccessState.unavailable;

  @override
  Future<void> openSettings(PhoneAccess access) async {}
}

/// The real phone: notifications through Firebase Messaging (it owns that prompt), camera and
/// photos through permission_handler. Photos are READ_MEDIA_IMAGES on Android 13 and later and
/// storage before that; either answer counts.
class PluginDevicePermissions implements DevicePermissions {
  const PluginDevicePermissions(this.push);

  final PushService push;

  static AccessState _push(PushPermission p) => switch (p) {
    PushPermission.granted => AccessState.granted,
    PushPermission.denied => AccessState.denied,
    PushPermission.unavailable => AccessState.unavailable,
  };

  static bool _ok(PermissionStatus s) => s.isGranted || s.isLimited;

  List<Permission> _plugin(PhoneAccess access) => switch (access) {
    PhoneAccess.camera => [Permission.camera],
    PhoneAccess.photos => Platform.isAndroid ? [Permission.photos, Permission.storage] : [Permission.photos],
    PhoneAccess.notifications => const [],
  };

  @override
  Future<AccessState> status(PhoneAccess access) async {
    if (access == PhoneAccess.notifications) return _push(await push.permission());
    for (final p in _plugin(access)) {
      if (_ok(await p.status)) return AccessState.granted;
    }
    return AccessState.denied;
  }

  @override
  Future<AccessState> request(PhoneAccess access) async {
    if (access == PhoneAccess.notifications) return _push(await push.requestPermission());
    final answers = await _plugin(access).request();
    return answers.values.any(_ok) ? AccessState.granted : AccessState.denied;
  }

  @override
  Future<void> openSettings(PhoneAccess access) async {
    if (access == PhoneAccess.notifications) return push.openSettings();
    await openAppSettings();
  }
}

final devicePermissionsProvider = Provider<DevicePermissions>((ref) => const NoDevicePermissions());

/// The phone's current answer for one access. Invalidate after asking, or when the app comes back
/// to the front (the member may have changed it in the phone's settings).
final accessStateProvider = FutureProvider.autoDispose.family<AccessState, PhoneAccess>(
  (ref, access) => ref.watch(devicePermissionsProvider).status(access),
);

/// Whether this install has had the set-up question; true unless main() reads otherwise, so tests
/// and embedded uses never see it.
final initialPermissionsAskedProvider = Provider<bool>((ref) => true);

final permissionsAskedProvider = NotifierProvider<PermissionsAskedController, bool>(PermissionsAskedController.new);

class PermissionsAskedController extends Notifier<bool> {
  static const storageKey = 'ekub.permissions_asked';

  @override
  bool build() => ref.read(initialPermissionsAskedProvider);

  Future<void> markAsked() async {
    state = true;
    await ref.read(secretStoreProvider).write(storageKey, '1');
  }
}

/// The words for one access: its name and why the app wants it.
(String, String, IconData) accessWords(AppLocalizations l, PhoneAccess access) => switch (access) {
  PhoneAccess.notifications => (l.permNotifications, l.permNotificationsWhy, Icons.notifications_active_outlined),
  PhoneAccess.camera => (l.permCamera, l.permCameraWhy, Icons.photo_camera_outlined),
  PhoneAccess.photos => (l.permPhotos, l.permPhotosWhy, Icons.photo_library_outlined),
};

/// Once per install, after the welcome pages: our own explanation of the three accesses first,
/// then the phone's prompts one after another, only for "Allow". "Not now" is a full answer.
Future<void> askPermissionsOnce(BuildContext context, WidgetRef ref) async {
  if (ref.read(permissionsAskedProvider)) return;
  final device = ref.read(devicePermissionsProvider);
  final missing = <PhoneAccess>[];
  for (final a in PhoneAccess.values) {
    try {
      if (await device.status(a) == AccessState.denied) missing.add(a);
    } on Object {
      // This access cannot be checked here (no Google services): leave it out.
    }
  }
  if (missing.isEmpty) {
    await ref.read(permissionsAskedProvider.notifier).markAsked();
    return;
  }
  if (!context.mounted) return;
  final allow = await showModalBottomSheet<bool>(
    context: context,
    showDragHandle: true,
    isScrollControlled: true,
    builder: (_) => _AskSheet(missing),
  );
  await ref.read(permissionsAskedProvider.notifier).markAsked();
  if (allow == true) {
    for (final a in missing) {
      try {
        await device.request(a);
      } on Object {
        // The phone would not show its prompt: the switch in Profile, This phone still can.
      }
    }
  }
  for (final a in PhoneAccess.values) {
    ref.invalidate(accessStateProvider(a));
  }
}

/// Before the camera or the photo picker opens: asks if needed; when the phone will not ask any
/// more, explains and offers its settings. True when the access may be used.
Future<bool> ensureAccess(BuildContext context, WidgetRef ref, PhoneAccess access) async {
  final device = ref.read(devicePermissionsProvider);
  try {
    final now = await device.status(access);
    if (now != AccessState.denied) return true;
    if (await device.request(access) != AccessState.denied) return true;
  } on Object {
    return true; // Cannot check here: let the picker ask for itself.
  } finally {
    ref.invalidate(accessStateProvider(access));
  }
  if (!context.mounted) return false;
  final l = AppLocalizations.of(context);
  final (name, _, icon) = accessWords(l, access);
  final open = await showModalBottomSheet<bool>(
    context: context,
    showDragHandle: true,
    isScrollControlled: true,
    builder: (context) => _BlockedSheet(name: name, icon: icon),
  );
  if (open == true) await device.openSettings(access);
  return false;
}

class _AskSheet extends StatelessWidget {
  const _AskSheet(this.accesses);

  final List<PhoneAccess> accesses;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    return SafeArea(
      child: SingleChildScrollView(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(Space.s5, 0, Space.s5, Space.s5),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(l.permAskTitle, style: t.headlineSmall),
              const SizedBox(height: Space.s2),
              Text(l.permAskBody, style: t.bodyMedium?.copyWith(color: c.ink2)),
              const SizedBox(height: Space.s4),
              for (final a in accesses) _AccessRow(access: a),
              const SizedBox(height: Space.s4),
              FilledButton(
                key: const Key('permissions.allow'),
                onPressed: () => Navigator.of(context).pop(true),
                child: Text(l.permAllow),
              ),
              const SizedBox(height: Space.s1),
              TextButton(
                key: const Key('permissions.later'),
                onPressed: () => Navigator.of(context).pop(false),
                child: Text(l.permLater),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _AccessRow extends StatelessWidget {
  const _AccessRow({required this.access});

  final PhoneAccess access;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final (name, why, icon) = accessWords(l, access);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: Space.s2),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(color: c.goldSoft, borderRadius: BorderRadius.circular(12)),
            child: Icon(icon, size: 22, color: c.goldText),
          ),
          const SizedBox(width: Space.s3),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(name, style: t.titleSmall),
                const SizedBox(height: 2),
                Text(why, style: t.bodySmall?.copyWith(color: c.ink2)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _BlockedSheet extends StatelessWidget {
  const _BlockedSheet({required this.name, required this.icon});

  final String name;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    return SafeArea(
      child: SingleChildScrollView(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(Space.s5, 0, Space.s5, Space.s5),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Icon(icon, size: 36, color: c.ink2),
              const SizedBox(height: Space.s3),
              Text(l.permBlockedTitle(name), style: t.titleLarge, textAlign: TextAlign.center),
              const SizedBox(height: Space.s2),
              Text(
                l.permBlockedBody,
                style: t.bodyMedium?.copyWith(color: c.ink2),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: Space.s5),
              FilledButton(
                key: const Key('permissions.settings'),
                onPressed: () => Navigator.of(context).pop(true),
                child: Text(l.permOpenSettings),
              ),
              const SizedBox(height: Space.s1),
              TextButton(onPressed: () => Navigator.of(context).pop(false), child: Text(l.cancel)),
            ],
          ),
        ),
      ),
    );
  }
}

/// Profile, This phone: each access with its state, and a way to turn it on. Rechecks when the
/// app comes back from the phone's settings.
class PhonePermissionsPanel extends ConsumerStatefulWidget {
  const PhonePermissionsPanel({super.key, this.only});

  /// Shows just these (the notification settings screen shows notifications only).
  final List<PhoneAccess>? only;

  @override
  ConsumerState<PhonePermissionsPanel> createState() => _PhonePermissionsPanelState();
}

class _PhonePermissionsPanelState extends ConsumerState<PhonePermissionsPanel> {
  late final AppLifecycleListener _life = AppLifecycleListener(
    onResume: () {
      for (final a in PhoneAccess.values) {
        ref.invalidate(accessStateProvider(a));
      }
    },
  );

  @override
  void initState() {
    super.initState();
    _life; // Start listening.
  }

  @override
  void dispose() {
    _life.dispose();
    super.dispose();
  }

  Future<void> _turnOn(PhoneAccess a) async {
    final device = ref.read(devicePermissionsProvider);
    final answer = await device.request(a);
    ref.invalidate(accessStateProvider(a));
    if (answer == AccessState.denied) await device.openSettings(a);
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final shown = [
      for (final a in widget.only ?? PhoneAccess.values)
        if (ref.watch(accessStateProvider(a)).value case final s? when s != AccessState.unavailable) (a, s),
    ];
    if (shown.isEmpty) return const SizedBox.shrink();
    return Container(
      key: const Key('phone-permissions'),
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: BorderRadius.circular(Radii.lg),
        border: Border.all(color: c.line),
      ),
      padding: const EdgeInsets.fromLTRB(Space.s4, Space.s3, Space.s3, Space.s2),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(l.permPanelTitle, style: t.titleSmall),
          const SizedBox(height: Space.s1),
          for (final (a, s) in shown)
            Builder(
              builder: (context) {
                final (name, why, icon) = accessWords(l, a);
                final on = s == AccessState.granted;
                return Padding(
                  padding: const EdgeInsets.symmetric(vertical: Space.s2),
                  child: Row(
                    children: [
                      Icon(icon, size: 22, color: on ? c.ink : c.ink3),
                      const SizedBox(width: Space.s3),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(name, style: t.bodyLarge),
                            Text(why, style: t.bodySmall?.copyWith(color: c.ink2)),
                          ],
                        ),
                      ),
                      const SizedBox(width: Space.s2),
                      on
                          ? Padding(
                              padding: const EdgeInsets.only(right: Space.s2),
                              child: Text(l.permOn, style: t.labelLarge?.copyWith(color: c.good)),
                            )
                          : TextButton(
                              key: Key('permissions.turn-on.${a.name}'),
                              onPressed: () => _turnOn(a),
                              child: Text(l.permTurnOn),
                            ),
                    ],
                  ),
                );
              },
            ),
        ],
      ),
    );
  }
}
