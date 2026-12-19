import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../data.dart';

/// One payout; its recipient confirms that the money arrived, or reports that it did not.
class PayoutScreen extends ConsumerWidget {
  const PayoutScreen({super.key, required this.id});

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final value = ref.watch(payoutProvider(id));
    final locale = Localizations.localeOf(context).languageCode;
    return Scaffold(
      appBar: AppBar(title: Text(value.value == null ? '' : l.payoutTitle('${value.value!.roundNumber}'))),
      body: ListView(
        children: [
          const OfflineBanner(),
          AsyncBody(
            value: value,
            onRetry: () => ref.invalidate(payoutProvider(id)),
            data: (p) => Padding(
              padding: const EdgeInsets.fromLTRB(Space.s4, Space.s5, Space.s4, Space.s8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  StatTile(
                    label: l.totalDue,
                    value: MoneyText(p.amount, size: MoneySize.xl, color: context.colors.accentText),
                    note: p.recipient.displayName,
                    highlight: true,
                  ),
                  const SizedBox(height: Space.s4),
                  Facts([
                    (l.recipient, p.recipient.displayName),
                    (l.statusLabel, humanize(p.status)),
                    (l.dateLabel, formatDateTime(p.createdAt, locale)),
                  ]),
                  if (p.allowedActions.contains('CONFIRM_RECEIPT')) ...[
                    const SizedBox(height: Space.s6),
                    FilledButton(
                      key: const Key('payout.confirm'),
                      onPressed: () => _decide(context, ref, p, 'CONFIRM'),
                      child: Text(l.confirmPayout),
                    ),
                    const SizedBox(height: Space.s2),
                    OutlinedButton(
                      key: const Key('payout.deny'),
                      onPressed: () => _decide(context, ref, p, 'DENY'),
                      child: Text(l.reportPayoutMissing),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _decide(BuildContext context, WidgetRef ref, PayoutRequestResponse p, String decision) async {
    final body = ConfirmReceiptDto(decision: decision, receivedAmount: decision == 'CONFIRM' ? p.amount.amount : null);
    final ok = await runCommand(
      context,
      () => ref.read(commandsProvider).run('Payouts_confirmReceipt', {
        'id': p.id,
        'body': body.toJson(),
      }, (key) => ref.read(apiProvider).payouts.confirmReceipt(id: p.id, body: body, idempotencyKey: key)),
    );
    if (ok) {
      ref
        ..invalidate(payoutProvider(p.id))
        ..invalidate(groupPayoutsProvider(p.groupId));
    }
  }
}
