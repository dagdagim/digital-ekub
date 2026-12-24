import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/phone_permissions.dart';
import '../../app/providers.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/widgets.dart';
import '../data.dart';

const _order = ['SECURITY', 'PAYMENT', 'ROUND', 'GROUP', 'MARKETING'];

/// The channels the API lets a customer switch.
const _switchable = {'PUSH', 'SMS'};

/// Who tells you what, and how: one card per kind of message, one switch per channel. Messages
/// that protect the account and money are always on.
class NotificationPrefsScreen extends ConsumerWidget {
  const NotificationPrefsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final prefs = ref.watch(preferencesProvider);
    return ScreenGuide(
      id: 'notifications',
      ready: prefs.hasValue,
      steps: (l) => [
        GuideStep(l.guidePrefsTitle, l.guidePrefsBody, target: 'first'),
        GuideStep(l.guidePrefsLockedTitle, l.guidePrefsLockedBody),
      ],
      child: Scaffold(
        appBar: AppBar(title: Text(l.prefsTitle), actions: const [GuideButton()]),
        body: AsyncBody(
          value: prefs,
          onRetry: () => ref.invalidate(preferencesProvider),
          data: (p) {
            final categories = {for (final v in p.data) v.category}.toList()
              ..sort((a, b) => _rank(a).compareTo(_rank(b)));
            return ListView(
              padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, Space.s8),
              children: [
                // Whether this phone shows them at all comes first: the switches below need it.
                const PhonePermissionsPanel(only: [PhoneAccess.notifications]),
                const SizedBox(height: Space.s4),
                NoticeBox(text: l.prefsLockedNote, icon: Icons.lock_outline),
                const SizedBox(height: Space.s4),
                for (final (i, cat) in categories.indexed)
                  Padding(
                    padding: const EdgeInsets.only(bottom: Space.s3),
                    child: i == 0 ? GuideTarget(id: 'first', child: _Category(cat, p.data)) : _Category(cat, p.data),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }

  static int _rank(String c) {
    final i = _order.indexOf(c);
    return i < 0 ? 99 : i;
  }
}

class _Category extends ConsumerWidget {
  const _Category(this.category, this.all);

  final String category;
  final List<PreferenceView> all;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final (name, body, icon) = _words(l, category);
    final rows = all.where((p) => p.category == category).toList();
    return Panel(
      padding: const EdgeInsets.fromLTRB(Space.s4, Space.s3, Space.s2, Space.s2),
      divided: false,
      children: [
        Row(
          children: [
            LeadIcon(icon),
            const SizedBox(width: Space.s3),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(name, style: t.titleSmall),
                  Text(body, style: t.bodySmall),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: Space.s2),
        for (final p in rows)
          if (p.locked || !_switchable.contains(p.channel))
            ListTile(
              dense: true,
              contentPadding: const EdgeInsets.only(left: 52, right: Space.s2),
              title: Text(_channel(l, p.channel)),
              trailing: Icon(
                p.locked ? Icons.lock_outline : (p.enabled ? Icons.check : Icons.remove),
                size: 18,
                color: c.ink3,
              ),
            )
          else
            SwitchListTile(
              dense: true,
              contentPadding: const EdgeInsets.only(left: 52, right: Space.s2),
              title: Text(_channel(l, p.channel)),
              value: p.enabled,
              onChanged: (on) async {
                final ok = await runCommand(
                  context,
                  () => ref
                      .read(apiProvider)
                      .notifications
                      .updatePreferences(
                        body: UpdatePreferencesDto(
                          items: [PreferenceItem(category: p.category, channel: p.channel, enabled: on)],
                        ),
                      ),
                );
                if (ok) ref.invalidate(preferencesProvider);
              },
            ),
      ],
    );
  }

  static String _channel(AppLocalizations l, String ch) => switch (ch) {
    'PUSH' => l.channelPush,
    'SMS' => l.channelSms,
    'IN_APP' => l.channelInbox,
    _ => ch,
  };

  static (String, String, IconData) _words(AppLocalizations l, String c) => switch (c) {
    'SECURITY' => (l.catSecurity, l.catSecurityBody, Icons.shield_outlined),
    'PAYMENT' => (l.catPayment, l.catPaymentBody, Icons.payments_outlined),
    'ROUND' => (l.catRound, l.catRoundBody, Icons.donut_large_outlined),
    'GROUP' => (l.catGroup, l.catGroupBody, Icons.groups_outlined),
    'MARKETING' => (l.catNews, l.catNewsBody, Icons.campaign_outlined),
    _ => (c, '', Icons.notifications_none),
  };
}
