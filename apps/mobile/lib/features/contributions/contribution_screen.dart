import 'dart:async';

import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../data.dart';

/// One contribution: what is due, how to pay it (in-app providers or, for tracking Ekubs, a
/// record of a payment made outside the app), and the receipt once it is settled.
class ContributionScreen extends ConsumerStatefulWidget {
  const ContributionScreen({super.key, required this.id});

  final String id;

  @override
  ConsumerState<ContributionScreen> createState() => _ContributionScreenState();
}

class _ContributionScreenState extends ConsumerState<ContributionScreen> {
  Timer? _poll;
  NextActionResponse? _next;

  @override
  void dispose() {
    _poll?.cancel();
    super.dispose();
  }

  /// While a payment is processing the screen refetches until it settles or fails; a push
  /// message usually gets there first.
  void _watchProcessing(ObligationResponse o) {
    final processing = o.status == 'PROCESSING';
    if (processing && _poll == null) {
      _poll = Timer.periodic(const Duration(seconds: 5), (_) => ref.invalidate(contributionProvider(widget.id)));
    } else if (!processing && _poll != null) {
      _poll!.cancel();
      _poll = null;
    }
  }

  Future<void> _pay(ObligationResponse o, PaymentOption option, String? payerAccount) async {
    final body = PayContributionDto(providerCode: option.providerCode, payerAccount: payerAccount);
    PaymentStartedResponse? started;
    final ok = await runCommand(context, () async {
      started = await ref.read(commandsProvider).run('Contributions_pay', {
        'id': o.id,
        'body': body.toJson(),
      }, (key) => ref.read(apiProvider).contributions.pay(id: o.id, body: body, idempotencyKey: key));
    }, done: context.l10n.paymentStarted);
    if (!ok) return;
    setState(() => _next = started?.nextAction);
    ref.invalidate(contributionProvider(o.id));
  }

  Future<void> _recordOffPlatform(ObligationResponse o) async {
    final dto = await showModalBottomSheet<OffPlatformDto>(
      context: context,
      isScrollControlled: true,
      builder: (_) => const _OffPlatformForm(),
    );
    if (dto == null || !mounted) return;
    final ok = await runCommand(
      context,
      () => ref.read(commandsProvider).run('Contributions_offPlatform', {
        'id': o.id,
        'body': dto.toJson(),
      }, (key) => ref.read(apiProvider).contributions.offPlatform(id: o.id, body: dto, idempotencyKey: key)),
      done: context.l10n.paymentRecorded,
    );
    if (ok) {
      ref
        ..invalidate(contributionProvider(o.id))
        ..invalidate(contributionsByStatusProvider);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final value = ref.watch(contributionProvider(widget.id));
    final o = value.value;
    if (o != null) _watchProcessing(o);
    return Scaffold(
      appBar: AppBar(title: Text(o == null ? '' : l.contributionTitle('${o.roundNumber}'))),
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(contributionProvider(widget.id)),
        child: ListView(
          children: [
            const OfflineBanner(),
            AsyncBody(
              value: value,
              onRetry: () => ref.invalidate(contributionProvider(widget.id)),
              data: (o) => _body(context, o),
            ),
          ],
        ),
      ),
    );
  }

  Widget _body(BuildContext context, ObligationResponse o) {
    final l = context.l10n;
    final locale = Localizations.localeOf(context).languageCode;
    final actions = o.allowedActions.toSet();
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final overdue = o.status == 'OVERDUE';
    return Padding(
      padding: const EdgeInsets.fromLTRB(Space.s4, Space.s5, Space.s4, Space.s8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(child: Text(o.group.name, style: t.titleMedium)),
              Semantics(label: l.statusLabel, child: StatusChip(o.status)),
            ],
          ),
          const SizedBox(height: Space.s4),
          StatTile(
            label: l.totalDue,
            value: MoneyText(o.totalDue, size: MoneySize.xl, color: overdue ? c.bad : null),
            note: '${l.dueAt}: ${formatDateTime(o.dueAt, locale)}',
          ),
          const SizedBox(height: Space.s4),
          Facts([
            (l.amountDue, formatMoney(o.amountDue, locale)),
            if (o.lateFeeDue.amount != '0' && o.lateFeeDue.amount != '0.00')
              (l.lateFee, formatMoney(o.lateFeeDue, locale)),
            (l.graceEndsAt, formatDateTime(o.graceEndsAt, locale)),
            if (o.settlement != null) (l.paidAt, formatDate(o.settlement!.paidAt, locale)),
            if (o.settlement != null) (l.statusLabel, humanize(o.settlement!.status)),
          ]),
          const SizedBox(height: Space.s4),
          if (_next != null) _NextAction(_next!),
          if (actions.contains('PAY'))
            for (final option in o.paymentOptions) _PayButton(option: option, onPay: (acct) => _pay(o, option, acct)),
          if (actions.contains('RECORD_OFF_PLATFORM_PAYMENT')) ...[
            const SizedBox(height: Space.s4),
            NoticeBox(text: l.offPlatformHint),
            const SizedBox(height: Space.s3),
            OutlinedButton(
              key: const Key('contribution.offPlatform'),
              onPressed: () => _recordOffPlatform(o),
              child: Text(l.recordOffPlatform),
            ),
          ],
          if (actions.contains('VIEW_RECEIPT')) _Receipt(o.id),
        ],
      ),
    );
  }
}

class _PayButton extends StatefulWidget {
  const _PayButton({required this.option, required this.onPay});

  final PaymentOption option;
  final Future<void> Function(String? payerAccount) onPay;

  @override
  State<_PayButton> createState() => _PayButtonState();
}

class _PayButtonState extends State<_PayButton> {
  final _account = TextEditingController();
  var _busy = false;

  @override
  void dispose() {
    _account.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          TextField(
            controller: _account,
            keyboardType: TextInputType.phone,
            decoration: InputDecoration(labelText: l.payerAccount),
          ),
          const SizedBox(height: Space.s3),
          FilledButton(
            key: Key('contribution.pay.${widget.option.providerCode}'),
            onPressed: _busy
                ? null
                : () async {
                    setState(() => _busy = true);
                    final acct = _account.text.trim();
                    await widget.onPay(acct.isEmpty ? null : acct);
                    if (mounted) setState(() => _busy = false);
                  },
            child: Text(l.payWith(widget.option.displayName)),
          ),
        ],
      ),
    );
  }
}

/// What the payment provider needs next (approve on the phone, open a page, dial a code).
class _NextAction extends StatelessWidget {
  const _NextAction(this.next);

  final NextActionResponse next;

  @override
  Widget build(BuildContext context) => Card(
    color: context.colors.infoSoft,
    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.md)),
    child: Padding(
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [Text(next.instructions), if (next.url != null) SelectableText(next.url!)],
      ),
    ),
  );
}

class _Receipt extends ConsumerWidget {
  const _Receipt(this.id);

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final locale = Localizations.localeOf(context).languageCode;
    return Section(
      title: l.receipt,
      child: AsyncBody(
        value: ref.watch(receiptProvider(id)),
        onRetry: () => ref.invalidate(receiptProvider(id)),
        data: (r) => Facts([
          (l.receiptNumber, r.receiptNumber),
          (l.paidAt, r.paidAtEthiopian),
          (l.totalDue, formatMoney(r.amount, locale)),
          (l.recipient, r.payer),
          if (r.method != null) (l.methodLabel, humanize(r.method!)),
          if (r.paymentReference != null) (l.referenceLabel, r.paymentReference!),
        ]),
      ),
    );
  }
}

class _OffPlatformForm extends StatefulWidget {
  const _OffPlatformForm();

  @override
  State<_OffPlatformForm> createState() => _OffPlatformFormState();
}

class _OffPlatformFormState extends State<_OffPlatformForm> {
  var _method = 'CASH';
  var _paidAt = DateTime.now();
  final _reference = TextEditingController();

  @override
  void dispose() {
    _reference.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final locale = Localizations.localeOf(context).languageCode;
    return Padding(
      padding: EdgeInsets.fromLTRB(Space.s4, 0, Space.s4, Space.s6 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(l.recordOffPlatform, style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: Space.s4),
          DropdownButtonFormField<String>(
            initialValue: _method,
            decoration: InputDecoration(labelText: l.methodLabel),
            items: [
              DropdownMenuItem(value: 'CASH', child: Text(l.methodCash)),
              DropdownMenuItem(value: 'BANK_TRANSFER', child: Text(l.methodBank)),
              DropdownMenuItem(value: 'MOBILE_MONEY_P2P', child: Text(l.methodMobileMoney)),
            ],
            onChanged: (v) => setState(() => _method = v ?? 'CASH'),
          ),
          const SizedBox(height: Space.s2),
          ListTile(
            contentPadding: EdgeInsets.zero,
            trailing: const Icon(Icons.calendar_today_outlined, size: 20),
            title: Text(l.paidAt),
            subtitle: Text(formatDate(_paidAt, locale)),
            onTap: () async {
              final now = DateTime.now();
              final picked = await showDatePicker(
                context: context,
                initialDate: _paidAt,
                firstDate: now.subtract(const Duration(days: 60)),
                lastDate: now,
              );
              if (picked != null) setState(() => _paidAt = picked);
            },
          ),
          TextField(
            controller: _reference,
            decoration: InputDecoration(labelText: l.referenceLabel),
            maxLength: 64,
          ),
          const SizedBox(height: Space.s2),
          FilledButton(
            key: const Key('offPlatform.save'),
            onPressed: () {
              final ref = _reference.text.trim();
              Navigator.of(context).pop(
                OffPlatformDto(
                  method: _method,
                  paidAt: paidAtFor(_paidAt, DateTime.now()),
                  externalReference: ref.isEmpty ? null : ref,
                ),
              );
            },
            child: Text(l.save),
          ),
        ],
      ),
    );
  }
}

/// The time recorded for a payment made on [day]. It is stable, so tapping "save" again after
/// a lost answer is the same command with the same idempotency key, never a second record:
/// today gives the start of the current hour (never in the future), an earlier day its midday.
DateTime paidAtFor(DateTime day, DateTime now) {
  final today = day.year == now.year && day.month == now.month && day.day == now.day;
  return today ? DateTime(now.year, now.month, now.day, now.hour) : DateTime(day.year, day.month, day.day, 12);
}
