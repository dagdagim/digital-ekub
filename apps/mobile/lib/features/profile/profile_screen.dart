import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/session.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../data.dart';

class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final locale = ref.watch(localeProvider)?.languageCode ?? Localizations.localeOf(context).languageCode;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final canOrganize = ref.watch(meProvider).value?.capabilities.canOrganize ?? false;
    return Scaffold(
      appBar: AppBar(title: Text(l.profileTitle)),
      body: ListView(
        padding: const EdgeInsets.only(bottom: Space.s8),
        children: [
          const OfflineBanner(),
          AsyncBody(
            value: ref.watch(meProvider),
            onRetry: () => ref.invalidate(meProvider),
            data: (me) {
              final name =
                  me.profile?.displayName ?? [me.profile?.givenName, me.profile?.fatherName].nonNulls.join(' ');
              return Padding(
                padding: const EdgeInsets.fromLTRB(Space.s4, Space.s5, Space.s4, 0),
                child: Row(
                  children: [
                    Avatar(name, size: 56),
                    const SizedBox(width: Space.s4),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(name, style: t.titleLarge),
                          if (me.phoneMasked != null) Text(me.phoneMasked!, style: t.bodyMedium),
                          const SizedBox(height: Space.s2),
                          Wrap(
                            spacing: Space.s2,
                            runSpacing: Space.s1,
                            children: [
                              _Pill(text: l.kycLevel(humanize(me.kycLevel)), icon: Icons.verified_user_outlined),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
          const SizedBox(height: Space.s5),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: Space.s4),
            child: Panel(
              children: [
                ListRow(
                  leading: const LeadIcon(Icons.translate),
                  title: Text(l.language),
                  trailing: SegmentedButton<String>(
                    showSelectedIcon: false,
                    style: const ButtonStyle(visualDensity: VisualDensity.compact),
                    segments: const [
                      ButtonSegment(value: 'am', label: Text('አማ')),
                      ButtonSegment(value: 'en', label: Text('EN')),
                    ],
                    selected: {locale},
                    onSelectionChanged: (s) => ref.read(localeProvider.notifier).set(Locale(s.first)),
                  ),
                ),
                ListRow(
                  leading: const LeadIcon(Icons.account_balance_outlined),
                  title: Text(l.payoutAccounts),
                  onTap: () => context.push('/payout-accounts'),
                ),
                ListRow(
                  leading: const LeadIcon(Icons.shield_outlined),
                  title: Text(l.sessions),
                  onTap: () => context.push('/security'),
                ),
                if (canOrganize)
                  ListRow(
                    leading: const LeadIcon(Icons.work_outline),
                    title: Text(l.organizerDashboard),
                    onTap: () => context.push('/organizer'),
                  ),
              ],
            ),
          ),
          const SizedBox(height: Space.s4),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: Space.s4),
            child: Panel(
              children: [
                ListRow(
                  key: const Key('profile.signOut'),
                  leading: LeadIcon(Icons.logout, tone: (c.ink2, c.sunken)),
                  title: Text(l.signOut),
                  onTap: () => ref.read(sessionProvider.notifier).signOut(),
                ),
                ListRow(
                  leading: LeadIcon(Icons.devices_outlined, tone: (c.bad, c.badSoft)),
                  title: Text(l.signOutEverywhere, style: TextStyle(color: c.bad)),
                  onTap: () => ref.read(sessionProvider.notifier).signOut(everywhere: true),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Pill extends StatelessWidget {
  const _Pill({required this.text, required this.icon});

  final String text;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: Space.s2, vertical: 3),
      decoration: BoxDecoration(color: c.accentSoft, borderRadius: BorderRadius.circular(99)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 14, color: c.accentText),
          const SizedBox(width: 4),
          Text(
            text,
            style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: c.accentText),
          ),
        ],
      ),
    );
  }
}
