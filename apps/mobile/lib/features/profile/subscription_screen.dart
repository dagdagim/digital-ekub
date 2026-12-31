import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../core/net/problem.dart';
import '../../shared/errors.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../data.dart';
import 'transfer_pay.dart';

/// The organiser's plan: what it allows, the other plans (paid with a wallet), and invoices.
class SubscriptionScreen extends ConsumerWidget {
  const SubscriptionScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    final mine = ref.watch(mySubscriptionProvider);
    final invoices = ref.watch(invoicesProvider).value ?? const <InvoiceResponse>[];
    final checking = {
      for (final p in ref.watch(myTransfersProvider).value ?? const <ManualPaymentResponse>[])
        if (p.status == 'PENDING') p.targetId,
    };
    return ScreenGuide(
      id: 'subscription',
      ready: mine.hasValue,
      steps: (l) => [
        GuideStep(l.guidePlanTitle, l.guidePlanBody, target: 'plan'),
        GuideStep(l.guidePlansTitle, l.guidePlansBody, target: 'plans'),
      ],
      child: Scaffold(
        appBar: AppBar(title: Text(l.planTitle), actions: const [GuideButton()]),
        body: RefreshIndicator(
          onRefresh: () async => ref
            ..invalidate(mySubscriptionProvider)
            ..invalidate(plansProvider)
            ..invalidate(invoicesProvider)
            ..invalidate(myTransfersProvider),
          child: ListView(
            padding: const EdgeInsets.only(bottom: Space.s8),
            children: [
              const OfflineBanner(),
              AsyncBody(
                value: mine,
                onRetry: () => ref.invalidate(mySubscriptionProvider),
                data: (m) {
                  final s = m.subscription;
                  final e = m.entitlements;
                  return Padding(
                    padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, 0),
                    child: GuideTarget(
                      id: 'plan',
                      child: SunPanel(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Text(l.planYours, style: t.bodySmall?.copyWith(color: EkubColors.sunInk)),
                            Text(
                              s?.plan.name ?? humanize(e.tier),
                              style: t.headlineSmall?.copyWith(color: EkubColors.sunInk),
                            ),
                            const SizedBox(height: Space.s2),
                            Text(
                              l.planAllows('${e.maxActiveGroups}', '${e.maxMembersPerGroup}'),
                              style: t.bodyMedium?.copyWith(color: EkubColors.sunInk),
                            ),
                            if (e.maxPotPerRound != null)
                              Text(
                                l.planPotYours(formatMoney(e.maxPotPerRound!, locale)),
                                style: t.bodyMedium?.copyWith(color: EkubColors.sunInk),
                              ),
                            if (m.companyCommission != null)
                              Text(
                                l.planCommissionYours(m.companyCommission!.label),
                                style: t.bodyMedium?.copyWith(color: EkubColors.sunInk),
                              ),
                            if (s != null && s.status == 'PENDING') ...[
                              const SizedBox(height: Space.s3),
                              Text(
                                invoices.any((i) => i.subscriptionId == s.id && checking.contains(i.id))
                                    ? l.planWaitingChecking(s.plan.name)
                                    : l.planWaitingPay(s.plan.name),
                                key: const Key('plan.waiting'),
                                style: t.bodyMedium?.copyWith(color: EkubColors.sunInk, fontWeight: FontWeight.w600),
                              ),
                            ],
                            if (s != null && s.status != 'PENDING') ...[
                              const SizedBox(height: Space.s2),
                              Text(
                                s.cancelAtPeriodEnd
                                    ? l.planEnds(formatDate(s.currentPeriodEnd, locale))
                                    : l.planRenews(formatDate(s.currentPeriodEnd, locale)),
                                style: t.bodySmall?.copyWith(color: EkubColors.sunInk),
                              ),
                              if (!s.cancelAtPeriodEnd) ...[
                                const SizedBox(height: Space.s3),
                                Align(
                                  alignment: Alignment.centerLeft,
                                  child: OutlinedButton(
                                    style: OutlinedButton.styleFrom(
                                      foregroundColor: EkubColors.sunInk,
                                      side: const BorderSide(color: EkubColors.sunInk),
                                    ),
                                    onPressed: () => _cancel(context, ref),
                                    child: Text(l.planCancel),
                                  ),
                                ),
                              ],
                            ],
                          ],
                        ),
                      ),
                    ),
                  );
                },
              ),
              Section(
                title: l.plansTitle,
                child: GuideTarget(
                  id: 'plans',
                  child: AsyncBody(
                    value: ref.watch(plansProvider),
                    onRetry: () => ref.invalidate(plansProvider),
                    isEmpty: (p) => p.isEmpty,
                    empty: Panel(
                      children: [EmptyState(icon: Icons.workspace_premium_outlined, text: l.plansNone)],
                    ),
                    data: (plans) {
                      final sub = mine.value?.subscription;
                      final live = _live(sub);
                      final sorted = [...plans]..sort((a, b) => _perYear(a).compareTo(_perYear(b)));
                      final next = live == null
                          ? null
                          : sorted.where((p) => _perYear(p) > _perYear(live.plan)).firstOrNull;
                      final biggest = sorted.fold<double>(0, (m, p) {
                        final v = double.tryParse('${_limits(p)['maxPotPerRound'] ?? ''}') ?? 0;
                        return v > m ? v : m;
                      });
                      return Column(
                        children: [
                          for (final p in sorted)
                            Padding(
                              padding: const EdgeInsets.only(bottom: Space.s3),
                              child: _PlanCard(
                                p,
                                current: sub?.plan.id == p.id,
                                waiting: sub?.plan.id == p.id && sub?.status == 'PENDING',
                                next: next?.id == p.id,
                                biggestPot: biggest,
                                live: live,
                              ),
                            ),
                        ],
                      );
                    },
                  ),
                ),
              ),
              if (invoices.isNotEmpty)
                Section(
                  title: l.invoicesTitle,
                  child: Panel(
                    children: [
                      for (final i in invoices)
                        ListRow(
                          leading: const LeadIcon(Icons.receipt_long_outlined),
                          title: Text(i.number),
                          subtitle: Text(
                            i.paidAt != null
                                ? l.invoicePaid(formatDate(i.paidAt!, locale))
                                : l.invoiceDue(formatDate(i.dueAt, locale)),
                          ),
                          below: i.status != 'OPEN'
                              ? null
                              : checking.contains(i.id)
                              ? Text(l.transferChecking, style: TextStyle(color: context.colors.warn))
                              : Align(
                                  alignment: Alignment.centerLeft,
                                  child: TextButton(
                                    key: Key('invoice.transfer.${i.id}'),
                                    onPressed: () => _paidByTransfer(context, ref, i),
                                    child: Text(l.transferPaidBy),
                                  ),
                                ),
                          trailing: MoneyText(i.total, size: MoneySize.sm),
                        ),
                    ],
                  ),
                ),
              const MyTransfers(),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _paidByTransfer(BuildContext context, WidgetRef ref, InvoiceResponse i) async {
    final sent = await payByTransfer(context, purpose: 'SUBSCRIPTION_INVOICE', targetId: i.id, amount: i.total);
    if (sent) {
      ref
        ..invalidate(myTransfersProvider)
        ..invalidate(invoicesProvider);
    }
  }

  Future<void> _cancel(BuildContext context, WidgetRef ref) async {
    final l = context.l10n;
    final yes = await confirmDialog(context, l.planCancel, l.planCancelHint, danger: true, action: l.planCancel);
    if (!yes || !context.mounted) return;
    final ok = await runCommand(
      context,
      () => ref.read(apiProvider).subscriptions.cancel(body: CancelSubscriptionDto(atPeriodEnd: true)),
    );
    if (ok) ref.invalidate(mySubscriptionProvider);
  }
}

const _months = {'MONTHLY': 1, 'QUARTERLY': 3, 'YEARLY': 12};

/// The running plan, if any (a checkout still being paid is not one).
SubscriptionResponse? _live(SubscriptionResponse? s) =>
    s != null && const {'TRIALING', 'ACTIVE', 'PAST_DUE'}.contains(s.status) ? s : null;

/// Price over a year in santim: a bigger plan costs more over a year, whatever its interval.
BigInt _perYear(PlanResponse p) {
  final parts = p.price.amount.split('.');
  final cents = (parts.length > 1 ? parts[1] : '').padRight(2, '0').substring(0, 2);
  final santim = BigInt.parse(parts[0]) * BigInt.from(100) + BigInt.parse(cents);
  return santim * BigInt.from(12 ~/ (_months[p.billingInterval] ?? 1));
}

Map<dynamic, dynamic> _limits(PlanResponse p) => p.limits is Map ? p.limits as Map : const {};

/// One plan: the price, then what it gives, one row each in the same order on every card so plans
/// compare across. The biggest pot a round has a bar, against the largest plan's. Your plan wears
/// the pot's yellow; the next step up is outlined.
class _PlanCard extends ConsumerWidget {
  const _PlanCard(
    this.p, {
    required this.current,
    this.waiting = false,
    this.next = false,
    this.biggestPot = 0,
    this.live,
  });

  final PlanResponse p;
  final bool current;

  /// The organiser chose this plan and it waits for the payment.
  final bool waiting;

  /// The first plan bigger than the running one.
  final bool next;
  final double biggestPot;

  /// The organiser's running plan: a bigger one is an upgrade, a smaller one waits until it ends.
  final SubscriptionResponse? live;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final limits = _limits(p);
    final locale = Localizations.localeOf(context).languageCode;
    final bigger = live == null || _perYear(p) > _perYear(live!.plan);
    final pot = limits['maxPotPerRound'];
    final potValue = pot is String ? double.tryParse(pot) : null;
    final ink = current ? EkubColors.sunInk : c.ink;
    final soft = current ? EkubColors.sunInk.withValues(alpha: 0.74) : c.ink2;
    final rule = current ? EkubColors.sunInk.withValues(alpha: 0.18) : c.line;
    final every = switch (p.billingInterval) {
      'MONTHLY' => l.perMonth,
      'QUARTERLY' => l.perQuarter,
      'YEARLY' => l.perYear,
      _ => '',
    };
    final tag = waiting
        ? l.planTagWaiting
        : current
        ? l.planYours
        : next
        ? l.planTagNext
        : null;

    Widget row(String label, String value, {Key? key, Widget? below}) => Container(
      key: key,
      padding: const EdgeInsets.symmetric(vertical: Space.s2),
      decoration: BoxDecoration(
        border: Border(bottom: BorderSide(color: rule)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Text(label, style: t.bodyMedium?.copyWith(color: soft)),
              ),
              const SizedBox(width: Space.s3),
              Text(
                value,
                style: t.bodyMedium?.copyWith(color: ink, fontWeight: FontWeight.w700),
              ),
            ],
          ),
          ?below,
        ],
      ),
    );

    final body = Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                p.name,
                style: t.titleLarge?.copyWith(color: ink, fontWeight: FontWeight.w700),
              ),
            ),
            if (tag != null)
              Container(
                key: Key('plan.tag.${p.id}'),
                padding: const EdgeInsets.symmetric(horizontal: Space.s3, vertical: 3),
                decoration: BoxDecoration(
                  color: current ? EkubColors.sunInk : c.ink,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  tag,
                  style: t.labelMedium?.copyWith(color: current ? c.gold : c.surface, fontWeight: FontWeight.w600),
                ),
              ),
          ],
        ),
        const SizedBox(height: Space.s1),
        Row(
          crossAxisAlignment: CrossAxisAlignment.baseline,
          textBaseline: TextBaseline.alphabetic,
          children: [
            DefaultTextStyle.merge(
              style: TextStyle(color: ink),
              child: MoneyText(p.price, size: MoneySize.lg),
            ),
            const SizedBox(width: Space.s2),
            Text(every, style: t.bodySmall?.copyWith(color: soft)),
          ],
        ),
        const SizedBox(height: Space.s3),
        Container(height: 1, color: rule),
        if (limits['maxActiveGroups'] != null) row(l.planRowGroups, '${limits['maxActiveGroups']}'),
        if (limits['maxMembersPerGroup'] != null) row(l.planRowMembers, '${limits['maxMembersPerGroup']}'),
        row(
          l.planRowPot,
          potValue == null ? l.planNoLimit : formatMoney(MoneyResponse(amount: pot as String, currency: 'ETB'), locale),
          key: Key('plan.pot.${p.id}'),
          below: Padding(
            padding: const EdgeInsets.only(top: Space.s2),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(999),
              child: Stack(
                children: [
                  Container(height: 6, color: current ? EkubColors.sunInk.withValues(alpha: 0.12) : c.sunken),
                  FractionallySizedBox(
                    widthFactor: potValue == null || biggestPot <= 0 ? 1 : (potValue / biggestPot).clamp(0.06, 1.0),
                    child: Container(height: 6, color: current ? EkubColors.sunInk : c.gold),
                  ),
                ],
              ),
            ),
          ),
        ),
        if (p.companyCommission != null)
          row(l.planRowCommission, p.companyCommission!.label, key: Key('plan.commission.${p.id}')),
        if (limits['publicGroups'] is bool) row(l.planRowPublic, limits['publicGroups'] == true ? l.yes : l.no),
        if (limits['reports'] is bool) row(l.planRowReports, limits['reports'] == true ? l.yes : l.no),
        if (!current && !bigger) ...[
          const SizedBox(height: Space.s3),
          Text(l.planLater, style: t.bodySmall?.copyWith(color: c.ink3)),
        ],
        if (!current && bigger) ...[
          if (live != null) ...[const SizedBox(height: Space.s3), Text(l.planUpgradeCredit, style: t.bodySmall)],
          const SizedBox(height: Space.s4),
          FilledButton(
            onPressed: () => showModalBottomSheet<void>(
              context: context,
              isScrollControlled: true,
              showDragHandle: true,
              builder: (_) => _Subscribe(p),
            ),
            child: Text(live != null ? l.planUpgrade(p.name) : l.planChoose(p.name)),
          ),
          TextButton(
            key: Key('plan.transfer.${p.id}'),
            onPressed: () => _byTransfer(context, ref),
            child: Text(l.transferInstead),
          ),
        ],
      ],
    );

    final radius = BorderRadius.circular(Radii.lg);
    return Container(
      key: Key('plan.card.${p.id}'),
      padding: const EdgeInsets.all(Space.s4),
      decoration: BoxDecoration(
        borderRadius: radius,
        color: current ? c.gold : c.surface,
        border: Border.all(color: current ? c.gold : (next ? c.ink : c.line), width: next ? 2 : 1),
        boxShadow: Depth.rest(context),
      ),
      child: body,
    );
  }

  /// Starts the plan to be paid by transfer: the API makes the invoice and says where to send it.
  Future<void> _byTransfer(BuildContext context, WidgetRef ref) async {
    final body = SubscribeByTransferDto(planId: p.id);
    SubscriptionByTransfer? started;
    final messenger = ScaffoldMessenger.of(context);
    final l = context.l10n;
    var ok = true;
    try {
      started = await ref.read(commandsProvider).run('ManualPayments_subscribeByTransfer', {
        'body': body.toJson(),
      }, (key) => ref.read(apiProvider).manualPayments.subscribeByTransfer(body: body, idempotencyKey: key));
    } on Object catch (e) {
      ok = false;
      final closed = ApiProblem.from(e).code == 'OPERATING_MODE_NOT_AVAILABLE';
      messenger.showSnackBar(SnackBar(content: Text(closed ? l.transferNotOpen : problemText(l, e))));
    }
    ref
      ..invalidate(invoicesProvider)
      ..invalidate(mySubscriptionProvider);
    if (!ok || started == null || !context.mounted) return;
    final sent = await payByTransfer(
      context,
      purpose: 'SUBSCRIPTION_INVOICE',
      targetId: started.invoice.id,
      amount: started.invoice.total,
      accounts: started.payTo,
    );
    if (sent) ref.invalidate(myTransfersProvider);
  }
}

/// Pays for a plan with a wallet: pick it by its logo, give its phone number.
class _Subscribe extends ConsumerStatefulWidget {
  const _Subscribe(this.plan);

  final PlanResponse plan;

  @override
  ConsumerState<_Subscribe> createState() => _SubscribeState();
}

class _SubscribeState extends ConsumerState<_Subscribe> {
  var _provider = 'TELEBIRR';

  /// A saved account's id, 'other' for a typed number, or null for the first saved one.
  String? _from;
  final _payer = TextEditingController();
  var _busy = false;
  String? _error;
  SubscriptionStartedResponse? _started;

  @override
  void dispose() {
    _payer.dispose();
    super.dispose();
  }

  List<PayoutAccountResponse> get _saved => (ref.read(payoutAccountsProvider).value ?? const <PayoutAccountResponse>[])
      .where((a) => a.providerCode == _provider)
      .toList();

  String _chosen(List<PayoutAccountResponse> saved) =>
      _from != null && (_from == 'other' || saved.any((a) => a.id == _from))
      ? _from!
      : (saved.isNotEmpty ? saved.first.id : 'other');

  Future<void> _pay() async {
    final l = context.l10n;
    final chosen = _chosen(_saved);
    if (chosen == 'other' && !isEthiopianMobile(_payer.text)) {
      setState(() => _error = l.invalidPhone);
      return;
    }
    final body = SubscribeDto(
      planId: widget.plan.id,
      providerCode: _provider,
      payerAccount: chosen == 'other' ? cleanAccountNumber(_payer.text) : null,
      payoutAccountId: chosen == 'other' ? null : chosen,
    );
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final r = await ref.read(commandsProvider).run('Subscriptions_subscribe', {
        'body': body.toJson(),
      }, (key) => ref.read(apiProvider).subscriptions.subscribe(body: body, idempotencyKey: key));
      ref
        ..invalidate(mySubscriptionProvider)
        ..invalidate(invoicesProvider);
      setState(() => _started = r);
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
    ref.watch(payoutAccountsProvider);
    final saved = _saved;
    final chosen = _chosen(saved);
    final next = _started?.payment.nextAction;
    final instructions = next is Map ? next['instructions'] as String? : null;
    final url = next is Map ? next['url'] as String? : null;
    return Padding(
      padding: EdgeInsets.fromLTRB(Space.s4, 0, Space.s4, Space.s6 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(l.planChoose(widget.plan.name), style: t.titleLarge),
          const SizedBox(height: Space.s1),
          MoneyText(widget.plan.price, size: MoneySize.lg),
          const SizedBox(height: Space.s4),
          if (_started != null) ...[
            NoticeBox(title: l.paymentStartedTitle, text: instructions ?? l.paymentStarted, tone: NoticeTone.good),
            if (url != null) ...[
              const SizedBox(height: Space.s3),
              FilledButton.icon(
                onPressed: () => openLink(context, url),
                icon: const Icon(Icons.open_in_new, size: 18),
                label: Text(l.openPaymentPage),
              ),
            ],
            const SizedBox(height: Space.s3),
            OutlinedButton(onPressed: () => Navigator.of(context).pop(), child: Text(l.close)),
          ] else ...[
            Text(l.payWithWhich, style: t.titleSmall),
            const SizedBox(height: Space.s2),
            Wrap(
              spacing: Space.s2,
              runSpacing: Space.s2,
              children: [
                for (final p in payProviders.where((p) => !p.isBank))
                  ChoiceChip(
                    avatar: ProviderLogo(p.code, size: 22),
                    label: Text(p.name),
                    selected: _provider == p.code,
                    onSelected: (_) => setState(() {
                      _provider = p.code;
                      _from = null;
                    }),
                  ),
              ],
            ),
            const SizedBox(height: Space.s4),
            Text(l.payFromWhich, style: t.titleSmall),
            const SizedBox(height: Space.s2),
            RadioGroup<String>(
              groupValue: chosen,
              onChanged: (v) => setState(() => _from = v),
              child: Column(
                children: [
                  for (final a in saved)
                    RadioListTile<String>(
                      key: Key('pay.from.${a.id}'),
                      contentPadding: EdgeInsets.zero,
                      value: a.id,
                      title: Text(a.accountIdentifierMasked),
                      subtitle: Text(a.accountHolderName),
                    ),
                  RadioListTile<String>(
                    key: const Key('pay.from.other'),
                    contentPadding: EdgeInsets.zero,
                    value: 'other',
                    title: Text(l.payAnotherNumber),
                  ),
                ],
              ),
            ),
            if (chosen == 'other')
              TextField(
                controller: _payer,
                keyboardType: TextInputType.phone,
                decoration: InputDecoration(labelText: l.payerAccount, hintText: l.phoneHint),
              ),
            if (_error != null) ...[
              const SizedBox(height: Space.s2),
              Text(_error!, style: t.bodySmall?.copyWith(color: context.colors.bad)),
            ],
            const SizedBox(height: Space.s4),
            FilledButton(
              onPressed: _busy ? null : _pay,
              child: Text(_busy ? l.saving : l.payWith(providerName(_provider))),
            ),
          ],
        ],
      ),
    );
  }
}
