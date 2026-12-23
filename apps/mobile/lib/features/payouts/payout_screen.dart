import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../data.dart';
import '../disputes/disputes_screen.dart' show OpenDisputeSheet;

/// One payout; its recipient confirms that the money arrived, or reports that it did not.
class PayoutScreen extends ConsumerWidget {
  const PayoutScreen({super.key, required this.id});

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final value = ref.watch(payoutProvider(id));
    final locale = Localizations.localeOf(context).languageCode;
    return ScreenGuide(
      id: 'payout',
      ready: value.hasValue,
      steps: (l) => [
        GuideStep(l.guidePayoutTitle, l.guidePayoutBody, target: 'amount'),
        GuideStep(l.guidePayoutConfirmTitle, l.guidePayoutConfirmBody, target: 'actions'),
      ],
      child: Scaffold(
        appBar: AppBar(
          title: Text(value.value == null ? '' : l.payoutTitle('${value.value!.roundNumber}')),
          actions: const [GuideButton()],
        ),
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
                    GuideTarget(
                      id: 'amount',
                      child: StatTile(
                        label: l.potLabel,
                        value: MoneyText(p.amount, size: MoneySize.xl, color: EkubColors.sunInk),
                        note: p.recipient.displayName,
                        highlight: true,
                      ),
                    ),
                    const SizedBox(height: Space.s4),
                    Facts([
                      (l.recipient, p.recipient.displayName),
                      (l.statusLabel, humanize(p.status)),
                      (l.dateLabel, formatDateTime(p.createdAt, locale)),
                      if (p.requiredApprovals > 0) (l.approvals, '${p.approvals.length} / ${p.requiredApprovals}'),
                      if (p.decisionNote != null) (l.noteLabel, p.decisionNote!),
                    ]),
                    for (final a in p.attempts.where((a) => a.failureCode != null))
                      Padding(
                        padding: const EdgeInsets.only(top: Space.s3),
                        child: NoticeBox(text: l.payoutAttemptFailed('${a.attemptNumber}'), tone: NoticeTone.bad),
                      ),
                    GuideTarget(
                      id: 'actions',
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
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
                          if (p.allowedActions.contains('CANCEL')) ...[
                            const SizedBox(height: Space.s4),
                            OutlinedButton(
                              key: const Key('payout.cancel'),
                              onPressed: () => _cancel(context, ref, p),
                              child: Text(l.payoutCancel),
                            ),
                          ],
                          const SizedBox(height: Space.s4),
                          TextButton.icon(
                            onPressed: () => showModalBottomSheet<String>(
                              context: context,
                              isScrollControlled: true,
                              showDragHandle: true,
                              builder: (_) =>
                                  OpenDisputeSheet(groupId: p.groupId, payoutId: p.id, category: 'PAYOUT_NOT_RECEIVED'),
                            ),
                            icon: const Icon(Icons.report_outlined, size: 18),
                            label: Text(l.reportProblem),
                          ),
                        ],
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

  Future<void> _cancel(BuildContext context, WidgetRef ref, PayoutRequestResponse p) async {
    final l = context.l10n;
    final yes = await confirmDialog(context, l.payoutCancel, l.payoutCancelHint, danger: true);
    if (!yes || !context.mounted) return;
    final ok = await runCommand(context, () => ref.read(apiProvider).payouts.cancel(id: p.id), done: l.cancelled);
    if (ok) {
      ref
        ..invalidate(payoutProvider(p.id))
        ..invalidate(groupPayoutsProvider(p.groupId));
    }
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
