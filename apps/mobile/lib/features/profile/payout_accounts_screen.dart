import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/security/secure_screen.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../data.dart';

/// Where the customer's payouts go (docs/10 §9: screenshots blocked). Accounts are added in the
/// web app for now, where the name check and cool-down are explained in full.
class PayoutAccountsScreen extends ConsumerWidget {
  const PayoutAccountsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    return SecureScreen(
      child: Scaffold(
        appBar: AppBar(title: Text(l.payoutAccounts)),
        body: ListView(
          children: [
            AsyncBody(
              value: ref.watch(payoutAccountsProvider),
              onRetry: () => ref.invalidate(payoutAccountsProvider),
              isEmpty: (a) => a.isEmpty,
              empty: EmptyState(icon: Icons.account_balance_outlined, text: l.emptyList),
              data: (accounts) => Padding(
                padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, 0),
                child: Panel(
                  children: [
                    for (final a in accounts)
                      ListRow(
                        leading: LeadIcon(
                          a.isDefault ? Icons.star_outline : Icons.account_balance_outlined,
                          tone: a.isDefault ? (context.colors.goldText, context.colors.goldSoft) : null,
                        ),
                        title: Text('${a.providerCode} · ${a.accountIdentifierMasked}'),
                        subtitle: Text(
                          '${a.accountHolderName} · ${humanize(a.status)} · ${humanize(a.nameMatchStatus)}',
                        ),
                      ),
                  ],
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(Space.s4),
              child: Text(l.moreOnWeb, style: Theme.of(context).textTheme.bodySmall),
            ),
          ],
        ),
      ),
    );
  }
}
