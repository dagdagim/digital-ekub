import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../shared/errors.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../../shared/words.dart';
import '../data.dart';
import 'turns.dart' show obligationStateText, stateLine;

/// Rounds whose pot can be handed over.
const _payable = {'COLLECTION_COMPLETE', 'PAYOUT_PENDING', 'OVERDUE'};

/// One round: who receives the pot, who has paid, and, for the organiser, requesting the payout.
class RoundScreen extends ConsumerWidget {
  const RoundScreen({super.key, required this.groupId, required this.id});

  final String groupId, id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final locale = Localizations.localeOf(context).languageCode;
    final value = ref.watch(roundDetailProvider(id));
    final g = ref.watch(ekubProvider(groupId)).value;
    final organizer = g?.myMembership?.role == 'ORGANIZER';
    final payouts = ref.watch(groupPayoutsProvider(groupId)).value ?? const <PayoutRequestResponse>[];
    final payout = payouts
        .where((p) => p.roundId == id && !const {'REJECTED', 'CANCELLED', 'FAILED'}.contains(p.status))
        .firstOrNull;
    return ScreenGuide(
      id: 'round',
      ready: value.hasValue,
      steps: (l) => [
        GuideStep(l.guideRoundTitle, l.guideRoundBody, target: 'pot'),
        GuideStep(l.guideRoundPaidTitle, l.guideRoundPaidBody, target: 'who'),
      ],
      child: Scaffold(
        appBar: AppBar(
          title: Text(value.value == null ? '' : l.roundNumber('${value.value!.roundNumber}')),
          actions: const [GuideButton()],
        ),
        body: RefreshIndicator(
          onRefresh: () async => ref
            ..invalidate(roundDetailProvider(id))
            ..invalidate(groupPayoutsProvider(groupId)),
          child: AsyncBody(
            value: value,
            onRetry: () => ref.invalidate(roundDetailProvider(id)),
            data: (r) => ListView(
              padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, Space.s8),
              children: [
                GuideTarget(
                  id: 'pot',
                  child: SunPanel(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text(
                          r.recipient == null ? l.potGoesTo('…') : l.potGoesTo(r.recipient!.displayName),
                          style: t.titleSmall?.copyWith(color: EkubColors.sunInk),
                        ),
                        const SizedBox(height: Space.s1),
                        FittedBox(
                          fit: BoxFit.scaleDown,
                          alignment: Alignment.centerLeft,
                          child: MoneyText(r.collected, size: MoneySize.xl, color: EkubColors.sunInk),
                        ),
                        Text(
                          l.collectedOf(formatMoney(r.expectedPool, locale)),
                          style: t.bodySmall?.copyWith(color: EkubColors.sunInk),
                        ),
                        const SizedBox(height: Space.s3),
                        ClipRRect(
                          borderRadius: BorderRadius.circular(99),
                          child: LinearProgressIndicator(
                            value: (r.settledCount + r.outstandingCount) == 0
                                ? 0
                                : r.settledCount / (r.settledCount + r.outstandingCount),
                            minHeight: 10,
                            color: EkubColors.sunInk,
                            backgroundColor: EkubColors.sunInk.withValues(alpha: 0.14),
                          ),
                        ),
                        const SizedBox(height: Space.s2),
                        Text(
                          '${stateLine(l, r.states).isEmpty ? l.paidCount('${r.settledCount}', '${r.settledCount + r.outstandingCount}') : stateLine(l, r.states)} · '
                          '${l.dueAt}: ${formatDate(r.contributionDeadline, locale)}',
                          style: t.bodySmall?.copyWith(color: EkubColors.sunInk),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: Space.s3),
                Wrap(spacing: Space.s2, children: [StatusChip(r.status)]),
                if (payout != null) ...[
                  const SizedBox(height: Space.s3),
                  Panel(
                    children: [
                      ListRow(
                        leading: const LeadIcon(Icons.account_balance_wallet_outlined),
                        title: Text(l.payoutTitle('${r.roundNumber}')),
                        subtitle: Text(payout.recipient.displayName),
                        below: StatusChip(payout.status),
                        trailing: MoneyText(payout.amount),
                        onTap: () => context.push('/payouts/${payout.id}'),
                      ),
                    ],
                  ),
                ] else if (organizer &&
                    _payable.contains(r.status) &&
                    g?.rules.contributionCollector != 'RECIPIENT_DIRECT') ...[
                  const SizedBox(height: Space.s3),
                  FilledButton.icon(
                    key: const Key('round.requestPayout'),
                    onPressed: () => _request(context, ref, r, g!),
                    icon: const Icon(Icons.outbox_outlined, size: 18),
                    label: Text(l.payoutRequest),
                  ),
                ],
                Section(
                  title: l.whoPaid,
                  child: GuideTarget(
                    id: 'who',
                    child: Panel(
                      children: [
                        for (final o in r.obligations)
                          ListRow(
                            leading: Avatar(o.displayName, size: 36),
                            title: Text(o.displayName),
                            subtitle: Text(
                              o.settledAt != null
                                  ? l.paidOn(formatDate(o.settledAt!, locale))
                                  : (obligationStateText(l, o.state) ?? (o.isLate ? l.lateWord : l.notYet)),
                            ),
                            trailing: Icon(
                              o.settledAt != null
                                  ? Icons.check_circle
                                  : o.state == 'CHECKING'
                                  ? Icons.hourglass_top_rounded
                                  : (o.isLate ? Icons.error_outline : Icons.schedule),
                              color: o.settledAt != null
                                  ? c.good
                                  : o.state == 'CHECKING'
                                  ? c.warn
                                  : (o.isLate ? c.bad : c.ink3),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _request(BuildContext context, WidgetRef ref, RoundDetailResponse r, GroupResponse g) async {
    final made = await showModalBottomSheet<PayoutRequestResponse>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _RequestPayout(round: r, group: g),
    );
    ref
      ..invalidate(groupPayoutsProvider(groupId))
      ..invalidate(roundDetailProvider(id));
    if (made != null && context.mounted) await context.push('/payouts/${made.id}');
  }
}

/// The organiser asks for the round's payout: the checks first, then, when the organiser
/// collected the money themselves, how the pot was handed over.
class _RequestPayout extends ConsumerStatefulWidget {
  const _RequestPayout({required this.round, required this.group});

  final RoundDetailResponse round;
  final GroupResponse group;

  @override
  ConsumerState<_RequestPayout> createState() => _RequestPayoutState();
}

class _RequestPayoutState extends ConsumerState<_RequestPayout> {
  var _method = 'CASH';
  final _note = TextEditingController();
  var _busy = false;
  String? _error;

  bool get _declare => widget.group.operatingMode == 'TRACKING';

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final l = context.l10n;
    final body = CreatePayoutDto(
      roundId: widget.round.id,
      declaration: _declare
          ? DeclarationDto(
              method: _method,
              handedOverAt: DateTime.now().toUtc(),
              note: _note.text.trim().isEmpty ? null : _note.text.trim(),
            )
          : null,
    );
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final p = await ref.read(commandsProvider).run('Payouts_create', {
        'roundId': widget.round.id,
      }, (key) => ref.read(apiProvider).payouts.create(body: body, idempotencyKey: key));
      if (mounted) Navigator.of(context).pop(p);
    } on Object catch (e) {
      if (mounted) setState(() => _error = problemText(l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final checks = ref.watch(payoutEligibilityProvider(widget.round.id));
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(Space.s4, 0, Space.s4, Space.s6),
        child: AsyncBody(
          value: checks,
          onRetry: () => ref.invalidate(payoutEligibilityProvider(widget.round.id)),
          data: (e) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(l.payoutRequest, style: t.titleLarge),
              const SizedBox(height: Space.s1),
              Row(
                children: [
                  MoneyText(e.amount, size: MoneySize.lg),
                  if (e.recipient != null) ...[
                    const SizedBox(width: Space.s2),
                    Expanded(child: Text('→ ${e.recipient!.displayName}', style: t.bodyMedium)),
                  ],
                ],
              ),
              const SizedBox(height: Space.s3),
              for (final check in e.checks)
                Padding(
                  padding: const EdgeInsets.only(bottom: Space.s2),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(
                        check.passed ? Icons.check_circle : Icons.cancel_outlined,
                        size: 18,
                        color: check.passed ? c.good : c.bad,
                      ),
                      const SizedBox(width: Space.s2),
                      Expanded(child: Text(check.detail, style: t.bodyMedium)),
                    ],
                  ),
                ),
              if (e.eligible && _declare) ...[
                const SizedBox(height: Space.s2),
                Text(l.handedOverHow, style: t.titleSmall),
                const SizedBox(height: Space.s2),
                Wrap(
                  spacing: Space.s2,
                  runSpacing: Space.s2,
                  children: [
                    for (final m in const ['CASH', 'MOBILE_MONEY_P2P', 'BANK_TRANSFER', 'OTHER'])
                      ChoiceChip(
                        label: Text(methodName(l, m)),
                        selected: _method == m,
                        onSelected: (_) => setState(() => _method = m),
                      ),
                  ],
                ),
                const SizedBox(height: Space.s3),
                TextField(
                  controller: _note,
                  maxLength: 500,
                  decoration: InputDecoration(labelText: l.noteLabel),
                ),
                Text(l.handedOverHint, style: t.bodySmall),
              ],
              if (_error != null) ...[const SizedBox(height: Space.s3), NoticeBox(text: _error!, tone: NoticeTone.bad)],
              const SizedBox(height: Space.s4),
              FilledButton(
                onPressed: e.eligible && !_busy ? _send : null,
                child: Text(_busy ? l.saving : l.payoutRequestSend),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
