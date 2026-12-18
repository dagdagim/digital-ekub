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
    return Scaffold(
      appBar: AppBar(title: Text(l.profileTitle)),
      body: ListView(
        children: [
          const OfflineBanner(),
          AsyncBody(
            value: ref.watch(meProvider),
            onRetry: () => ref.invalidate(meProvider),
            data: (me) => ListTile(
              title: Text(
                me.profile?.displayName ?? [me.profile?.givenName, me.profile?.fatherName].nonNulls.join(' '),
              ),
              subtitle: Text('${me.phoneMasked ?? ''}\n${l.kycLevel(humanize(me.kycLevel))}'),
              isThreeLine: true,
            ),
          ),
          ListTile(
            title: Text(l.language),
            trailing: SegmentedButton<String>(
              segments: const [
                ButtonSegment(value: 'am', label: Text('አማ')),
                ButtonSegment(value: 'en', label: Text('EN')),
              ],
              selected: {locale},
              onSelectionChanged: (s) => ref.read(localeProvider.notifier).set(Locale(s.first)),
            ),
          ),
          ListTile(
            leading: const Icon(Icons.account_balance_wallet_outlined),
            title: Text(l.payoutAccounts),
            onTap: () => context.push('/payout-accounts'),
          ),
          ListTile(
            leading: const Icon(Icons.security),
            title: Text(l.sessions),
            onTap: () => context.push('/security'),
          ),
          if (ref.watch(meProvider).value?.capabilities.canOrganize ?? false)
            ListTile(
              leading: const Icon(Icons.dashboard_outlined),
              title: Text(l.organizerDashboard),
              onTap: () => context.push('/organizer'),
            ),
          const Divider(),
          ListTile(
            key: const Key('profile.signOut'),
            leading: const Icon(Icons.logout),
            title: Text(l.signOut),
            onTap: () => ref.read(sessionProvider.notifier).signOut(),
          ),
          ListTile(
            leading: const Icon(Icons.devices),
            title: Text(l.signOutEverywhere),
            onTap: () => ref.read(sessionProvider.notifier).signOut(everywhere: true),
          ),
        ],
      ),
    );
  }
}
