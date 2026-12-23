import 'dart:async';

import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../data.dart';
import '../disputes/disputes_screen.dart' show OpenDisputeSheet;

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
    return ScreenGuide(
      id: 'contribution',
      ready: value.hasValue,
      steps: (l) => [
        GuideStep(l.guidePayTitle, l.guidePayBody, target: 'amount'),
        GuideStep(l.guidePayHowTitle, l.guidePayHowBody, target: 'pay'),
        GuideStep(l.guidePayReceiptTitle, l.guidePayReceiptBody),
      ],
      child: Scaffold(
        appBar: AppBar(
          title: Text(o == null ? '' : l.contributionTitle('${o.roundNumber}')),
          actions: const [GuideButton()],
        ),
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
          GuideTarget(
            id: 'amount',
            child: StatTile(
              label: l.totalDue,
              value: MoneyText(o.totalDue, size: MoneySize.xl, color: overdue ? c.bad : null),
              note: '${l.dueAt}: ${formatDateTime(o.dueAt, locale)}',
            ),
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
          if (actions.contains('PAY') && o.paymentOptions.isNotEmpty)
            GuideTarget(
              id: 'pay',
              child: _PayChoice(options: o.paymentOptions, onPay: (option, acct) => _pay(o, option, acct)),
            ),
          if (actions.contains('RECORD_OFF_PLATFORM_PAYMENT'))
            GuideTarget(
              id: actions.contains('PAY') ? 'offPlatform' : 'pay',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const SizedBox(height: Space.s4),
                  NoticeBox(text: l.offPlatformHint),
                  const SizedBox(height: Space.s3),
                  OutlinedButton(
                    key: const Key('contribution.offPlatform'),
                    onPressed: () => _recordOffPlatform(o),
                    child: Text(l.recordOffPlatform),
                  ),
                ],
              ),
            ),
          if (actions.contains('VIEW_RECEIPT')) _Receipt(o.id),
          const SizedBox(height: Space.s4),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(
              onPressed: () => showModalBottomSheet<String>(
                context: context,
                isScrollControlled: true,
                showDragHandle: true,
                builder: (_) => OpenDisputeSheet(
                  groupId: o.group.id,
                  contributionId: o.settlement?.contributionId,
                  category: 'PAYMENT_NOT_RECORDED',
                ),
              ),
              icon: const Icon(Icons.report_outlined, size: 18),
              label: Text(l.reportProblem),
            ),
          ),
        ],
      ),
    );
  }
}

/// How to pay: each wallet by its logo, then the phone number that pays.
class _PayChoice extends StatefulWidget {
  const _PayChoice({required this.options, required this.onPay});

  final List<PaymentOption> options;
  final Future<void> Function(PaymentOption option, String? payerAccount) onPay;

  @override
  State<_PayChoice> createState() => _PayChoiceState();
}

class _PayChoiceState extends State<_PayChoice> {
  late var _picked = widget.options.first;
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
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final locale = Localizations.localeOf(context).languageCode;
    final fee = _picked.customerFee.amount;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(l.payWithWhich, style: t.titleSmall),
        const SizedBox(height: Space.s2),
        for (final option in widget.options)
          Padding(
            padding: const EdgeInsets.only(bottom: Space.s2),
            child: Material(
              color: option == _picked ? c.goldSoft : c.surface,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(Radii.md),
                side: BorderSide(color: option == _picked ? c.gold : c.line, width: option == _picked ? 2 : 1),
              ),
              child: InkWell(
                key: Key('contribution.provider.${option.providerCode}'),
                borderRadius: BorderRadius.circular(Radii.md),
                onTap: () => setState(() => _picked = option),
                child: Padding(
                  padding: const EdgeInsets.all(Space.s3),
                  child: Row(
                    children: [
                      ProviderLogo(option.providerCode, size: 40),
                      const SizedBox(width: Space.s3),
                      Expanded(child: Text(option.displayName, style: t.titleSmall)),
                      if (option.customerFee.amount != '0.00' && option.customerFee.amount != '0')
                        Text('+${formatMoney(option.customerFee, locale)}', style: t.bodySmall),
                      const SizedBox(width: Space.s2),
                      Icon(
                        option == _picked ? Icons.radio_button_checked : Icons.radio_button_off,
                        color: option == _picked ? c.ink : c.ink3,
                        size: 20,
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        const SizedBox(height: Space.s2),
        TextField(
          controller: _account,
          keyboardType: TextInputType.phone,
          decoration: InputDecoration(
            labelText: l.payerAccount,
            hintText: l.phoneHint,
            prefixIcon: Padding(
              padding: const EdgeInsets.all(Space.s2),
              child: ProviderLogo(_picked.providerCode, size: 28),
            ),
          ),
        ),
        if (fee != '0.00' && fee != '0')
          Padding(
            padding: const EdgeInsets.only(top: Space.s1),
            child: Text(l.feeNote(formatMoney(_picked.customerFee, locale)), style: t.bodySmall),
          ),
        const SizedBox(height: Space.s3),
        FilledButton(
          key: Key('contribution.pay.${_picked.providerCode}'),
          onPressed: _busy
              ? null
              : () async {
                  setState(() => _busy = true);
                  final acct = _account.text.trim();
                  await widget.onPay(_picked, acct.isEmpty ? null : acct);
                  if (mounted) setState(() => _busy = false);
                },
          child: Text(l.payWith(_picked.displayName)),
        ),
      ],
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
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(next.instructions),
          if (next.url != null) ...[
            const SizedBox(height: Space.s2),
            FilledButton.icon(
              onPressed: () => openLink(context, next.url!),
              icon: const Icon(Icons.open_in_new, size: 18),
              label: Text(context.l10n.openPaymentPage),
            ),
          ],
        ],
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
