import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../../shared/cadence.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../data.dart';
import '../home/home_screen.dart' show EvidenceView;

/// "Confirmed by Abebe K., the organizer": who checked a payment, in the reader's language.
String? confirmedByText(AppLocalizations l, ConfirmedByResponse? c) => switch (c?.role) {
  null => null,
  'PLATFORM' => l.moneyConfirmedStaff,
  'PROVIDER' => l.moneyConfirmedProvider,
  'OWN_SHARE' => l.moneyConfirmedOwn,
  'RECIPIENT' => l.moneyConfirmedRecipient(c?.displayName ?? ''),
  _ => l.moneyConfirmedOrganizer(c?.displayName ?? ''),
};

/// Everyone's payments in this Ekub, round by round, newest round first. The organizer also gets
/// the way into the payment table. The one who collects sees transaction IDs and screenshots.
class EveryonesPayments extends ConsumerWidget {
  const EveryonesPayments(this.id, {super.key, required this.organizer});

  final String id;
  final bool organizer;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (organizer) ...[_SheetEntry(id), const SizedBox(height: Space.s5)],
        AsyncBody(
          value: ref.watch(moneyRecordProvider(id)),
          onRetry: () => ref.invalidate(moneyRecordProvider(id)),
          data: (d) {
            final rounds = {for (final p in d.payments) p.roundNumber.toInt()}.toList()..sort((a, b) => b - a);
            if (rounds.isEmpty) return const SizedBox.shrink();
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(l.moneyEveryone, style: t.titleSmall),
                for (final n in rounds) ...[
                  const SizedBox(height: Space.s3),
                  _RoundBlock(
                    number: n,
                    rows: [
                      for (final p in d.payments)
                        if (p.roundNumber.toInt() == n) p,
                    ],
                    locale: locale,
                    group: d.group,
                  ),
                ],
              ],
            );
          },
        ),
      ],
    );
  }
}

class _RoundBlock extends StatelessWidget {
  const _RoundBlock({required this.number, required this.rows, required this.locale, required this.group});

  final int number;
  final List<MemberPaymentRecord> rows;
  final String locale;
  final MoneyRecordGroup group;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final confirmed = rows.where((p) => p.status == 'CONFIRMED').toList();
    final total = _sum(confirmed.map((p) => p.amount));
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Text(l.roundNumber('$number'), style: t.labelLarge),
            const Spacer(),
            Text(l.moneyRoundConfirmed(formatMoney(total, locale)), style: t.bodySmall?.copyWith(color: c.ink3)),
          ],
        ),
        const SizedBox(height: Space.s2),
        Panel(
          children: [for (final p in rows) _PaymentRow(p, locale: locale, group: group)],
        ),
      ],
    );
  }
}

/// Adds amounts in santim (integers), never in floating point.
MoneyResponse _sum(Iterable<MoneyResponse> items) {
  var cents = 0;
  for (final m in items) {
    final parts = m.amount.split('.');
    final whole = int.tryParse(parts[0]) ?? 0;
    final frac = int.tryParse('${parts.length > 1 ? parts[1] : ''}00'.substring(0, 2)) ?? 0;
    cents += whole * 100 + frac;
  }
  return MoneyResponse(amount: '${cents ~/ 100}.${(cents % 100).toString().padLeft(2, '0')}', currency: 'ETB');
}

class _PaymentRow extends StatelessWidget {
  const _PaymentRow(this.p, {required this.locale, this.group});

  final MemberPaymentRecord p;
  final String locale;
  final MoneyRecordGroup? group;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final (label, tone, icon) = switch (p.status) {
      'CONFIRMED' => (l.moneyStatusConfirmed, c.good, Icons.check_circle_rounded),
      'REJECTED' => (l.moneyStatusRejected, c.bad, Icons.cancel_outlined),
      'REVERSED' => (l.moneyStatusReversed, c.bad, Icons.undo_rounded),
      _ => (l.moneyStatusPending, c.warn, Icons.schedule_rounded),
    };
    final by = p.status == 'CONFIRMED' ? confirmedByText(l, p.confirmedBy) : null;
    return ListRow(
      key: Key('money.payment.${p.id}'),
      onTap: p.canOpenEvidence ? () => _shot(context, p.id) : null,
      leading: p.providerCode != null
          ? ProviderLogo(p.providerCode!, size: 36)
          : const LeadIcon(Icons.payments_outlined),
      title: Text(p.payer.displayName),
      subtitle: Text(
        [
          if ((group?.paymentsPerRound ?? 1) > 1)
            paymentOfRound(l, group!.frequency, p.installmentNumber.toInt(), group!.paymentsPerRound.toInt()),
          formatDateTime(p.paidAt, locale),
          if (p.externalReference != null) p.externalReference!.toUpperCase(),
          ?by,
          if (p.status == 'REJECTED' && p.rejectionReason != null) l.moneyNotReceived(p.rejectionReason!),
        ].join('\n'),
      ),
      below: Wrap(
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          Icon(icon, size: 14, color: tone),
          const SizedBox(width: 4),
          Text(label, style: t.labelSmall?.copyWith(color: tone)),
          if (p.canOpenEvidence) ...[
            const SizedBox(width: Space.s3),
            Icon(Icons.image_outlined, size: 14, color: c.ink3),
            const SizedBox(width: 2),
            Text(l.moneyScreenshot, style: t.labelSmall?.copyWith(color: c.ink3)),
          ],
        ],
      ),
      trailing: MoneyText(p.amount, size: MoneySize.sm),
    );
  }
}

void _shot(BuildContext context, String contributionId) => showModalBottomSheet<void>(
  context: context,
  showDragHandle: true,
  builder: (_) =>
      Padding(padding: const EdgeInsets.fromLTRB(Space.s5, 0, Space.s5, Space.s8), child: EvidenceView(contributionId)),
);

/// The way into the table: a little grid of boxes, most of them ticked green.
class _SheetEntry extends StatelessWidget {
  const _SheetEntry(this.id);

  final String id;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    return Material(
      color: c.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.lg),
        side: BorderSide(color: c.lineStrong),
      ),
      child: InkWell(
        key: const Key('money.sheet'),
        borderRadius: BorderRadius.circular(Radii.lg),
        onTap: () => context.push('/ekubs/$id/sheet'),
        child: Padding(
          padding: const EdgeInsets.all(Space.s4),
          child: Row(
            children: [
              SizedBox(
                width: 57,
                child: Wrap(
                  spacing: 3,
                  runSpacing: 3,
                  children: [
                    for (var i = 0; i < 12; i++)
                      Container(
                        width: 12,
                        height: 12,
                        decoration: BoxDecoration(
                          color: i > 8 ? null : (i % 5 == 3 ? c.gold : c.good),
                          border: i > 8 ? Border.all(color: c.lineStrong) : null,
                          borderRadius: BorderRadius.circular(2),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(width: Space.s4),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(l.sheetTitle, style: t.titleSmall),
                    const SizedBox(height: 2),
                    Text(l.sheetEntryBody, style: t.bodySmall?.copyWith(color: c.ink2)),
                  ],
                ),
              ),
              Icon(Icons.chevron_right_rounded, color: c.ink3),
            ],
          ),
        ),
      ),
    );
  }
}

/// Every pot handed over in this Ekub, kept apart from the members' payments.
class PotsHandedOver extends ConsumerWidget {
  const PotsHandedOver(this.id, {super.key});

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    return AsyncBody(
      value: ref.watch(moneyRecordProvider(id)),
      onRetry: () => ref.invalidate(moneyRecordProvider(id)),
      data: (d) => d.payouts.isEmpty
          ? const SizedBox.shrink()
          : Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(l.moneyPotsTitle, style: t.titleSmall),
                const SizedBox(height: Space.s2),
                Panel(
                  children: [
                    for (final p in d.payouts)
                      ListRow(
                        key: Key('money.pot.${p.id}'),
                        onTap: p.kind == 'HANDOVER' ? () => context.push('/payouts/${p.id}') : null,
                        leading: Container(
                          width: 40,
                          height: 40,
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            color: p.status == 'CONFIRMED' ? c.ink : c.sunken,
                            borderRadius: BorderRadius.circular(Radii.md),
                          ),
                          child: Text(
                            '${p.roundNumber}',
                            style: t.titleSmall?.copyWith(color: p.status == 'CONFIRMED' ? c.canvas : null),
                          ),
                        ),
                        title: Text(p.receiver ?? l.roundNumber('${p.roundNumber}')),
                        subtitle: Text(
                          [
                            if (p.kind == 'DIRECT')
                              l.potDirect
                            else if (p.sentAt != null)
                              l.potSentOn(formatDateTime(p.sentAt!, locale))
                            else
                              l.potAskedOn(formatDateTime(p.requestedAt, locale)),
                            if (p.externalReference != null) p.externalReference!.toUpperCase(),
                            if (p.kind == 'HANDOVER' && p.receiverConfirmedAt != null)
                              l.potReceiverConfirmed(formatDateTime(p.receiverConfirmedAt!, locale)),
                          ].join('\n'),
                        ),
                        below: Text(
                          switch (p.status) {
                            'CONFIRMED' => l.potStatusReceived,
                            'SENT' => l.potStatusSent,
                            'REJECTED' => l.potStatusRefused,
                            'FAILED' => l.potStatusFailed,
                            _ => l.potStatusWaiting,
                          },
                          style: t.labelSmall?.copyWith(
                            color: switch (p.status) {
                              'CONFIRMED' => c.good,
                              'REJECTED' || 'FAILED' => c.bad,
                              _ => c.warn,
                            },
                          ),
                        ),
                        trailing: MoneyText(p.amount, size: MoneySize.sm),
                      ),
                  ],
                ),
              ],
            ),
    );
  }
}
