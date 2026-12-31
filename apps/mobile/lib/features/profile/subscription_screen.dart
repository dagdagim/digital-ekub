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
                                      backgroundColor: Colors.transparent,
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
                      return Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          if (live != null && next != null)
                            Padding(
                              padding: const EdgeInsets.only(bottom: Space.s3),
                              child: Text(
                                l.planUpgradeCredit,
                                style: t.bodySmall?.copyWith(color: context.colors.ink3),
                              ),
                            ),
                          for (final p in sorted)
                            Padding(
                              padding: const EdgeInsets.only(bottom: Space.s4),
                              child: _PlanCard(
                                p,
                                current: sub?.plan.id == p.id,
                                waiting: sub?.plan.id == p.id && sub?.status == 'PENDING',
                                next: next?.id == p.id,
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

/// One plan, read top to bottom: its name, the price, the pot it allows (the one figure that tells
/// plans apart, on the pot's yellow), then what else it gives, each with its icon. Extras a plan
/// lacks are left out rather than marked "No". Your plan carries a yellow band; the next step up
/// is outlined and its button is the filled one.
class _PlanCard extends ConsumerWidget {
  const _PlanCard(this.p, {required this.current, this.waiting = false, this.next = false, this.live});

  final PlanResponse p;
  final bool current;

  /// The organiser chose this plan and it waits for the payment.
  final bool waiting;

  /// The first plan bigger than the running one.
  final bool next;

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
    final every = switch (p.billingInterval) {
      'MONTHLY' => l.perMonth,
      'QUARTERLY' => l.perQuarter,
      'YEARLY' => l.perYear,
      _ => '',
    };

    Widget gives(IconData icon, String text, {Key? key}) => Padding(
      key: key,
      padding: const EdgeInsets.only(top: Space.s3),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.only(top: 1),
            child: Icon(icon, size: 18, color: c.ink3),
          ),
          const SizedBox(width: Space.s3),
          Expanded(
            child: Text(text, style: t.bodyMedium?.copyWith(color: c.ink2, height: 1.35)),
          ),
        ],
      ),
    );

    final body = Padding(
      padding: const EdgeInsets.fromLTRB(Space.s5, Space.s5, Space.s5, Space.s4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(p.name, style: t.titleLarge?.copyWith(fontWeight: FontWeight.w700)),
              ),
              if (waiting || current || next) _Tag(p.id, waiting: waiting, current: current),
            ],
          ),
          const SizedBox(height: Space.s2),
          Row(
            crossAxisAlignment: CrossAxisAlignment.baseline,
            textBaseline: TextBaseline.alphabetic,
            children: [
              MoneyText(p.price, size: MoneySize.xl),
              const SizedBox(width: Space.s2),
              Text(every, style: t.bodyMedium?.copyWith(color: c.ink3)),
            ],
          ),
          const SizedBox(height: Space.s4),
          Container(
            key: Key('plan.pot.${p.id}'),
            padding: const EdgeInsets.symmetric(horizontal: Space.s3, vertical: Space.s3),
            decoration: BoxDecoration(color: c.goldSoft, borderRadius: BorderRadius.circular(Radii.md)),
            child: Row(
              children: [
                Container(
                  width: 36,
                  height: 36,
                  decoration: const BoxDecoration(color: EkubColors.sunInk, shape: BoxShape.circle),
                  child: Icon(Icons.savings_outlined, size: 19, color: c.gold),
                ),
                const SizedBox(width: Space.s3),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        pot is String && double.tryParse(pot) != null
                            ? l.planPotUpTo(formatMoney(MoneyResponse(amount: pot, currency: 'ETB'), locale))
                            : l.planPotAny,
                        style: t.titleMedium?.copyWith(fontWeight: FontWeight.w700),
                      ),
                      Text(l.planPotEachRound, style: t.bodySmall?.copyWith(color: c.goldText)),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: Space.s1),
          if (limits['maxActiveGroups'] != null)
            gives(Icons.grid_view_rounded, l.planGivesGroups('${limits['maxActiveGroups']}')),
          if (limits['maxMembersPerGroup'] != null)
            gives(Icons.group_outlined, l.planGivesMembers('${limits['maxMembersPerGroup']}')),
          if (p.companyCommission != null)
            gives(
              Icons.receipt_long_outlined,
              l.planGivesCommission(p.companyCommission!.label),
              key: Key('plan.commission.${p.id}'),
            ),
          if (limits['publicGroups'] == true) gives(Icons.explore_outlined, l.planRowPublic),
          if (limits['reports'] == true) gives(Icons.insights_outlined, l.planGivesReports),
          const SizedBox(height: Space.s4),
          if (current)
            _Note(waiting ? l.planStartsWhenPaid : l.planNow, icon: waiting ? Icons.schedule : Icons.check_circle)
          else if (!bigger)
            _Note(l.planLater, icon: Icons.schedule)
          else ...[
            _Pressable(
              child: next || live == null
                  ? FilledButton(
                      key: Key('plan.choose.${p.id}'),
                      onPressed: () => _subscribe(context),
                      child: Text(live != null ? l.planUpgrade(p.name) : l.planChoose(p.name)),
                    )
                  : OutlinedButton(
                      key: Key('plan.choose.${p.id}'),
                      onPressed: () => _subscribe(context),
                      child: Text(live != null ? l.planUpgrade(p.name) : l.planChoose(p.name)),
                    ),
            ),
            const SizedBox(height: Space.s1),
            TextButton(
              key: Key('plan.transfer.${p.id}'),
              style: TextButton.styleFrom(foregroundColor: c.ink2),
              onPressed: () => _byTransfer(context, ref),
              child: Text(l.transferInstead),
            ),
          ],
        ],
      ),
    );

    final radius = BorderRadius.circular(Radii.lg);
    return Container(
      key: Key('plan.card.${p.id}'),
      decoration: BoxDecoration(
        borderRadius: radius,
        color: c.surface,
        border: Border.all(color: next ? c.ink : c.line, width: next ? 2 : 1),
        boxShadow: Depth.rest(context),
      ),
      child: ClipRRect(
        borderRadius: radius,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (current) Container(height: 6, color: c.gold),
            body,
          ],
        ),
      ),
    );
  }

  void _subscribe(BuildContext context) => showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (_) => _Subscribe(p),
  );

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

/// The word on a plan's corner: yours (ink with the pot's yellow), waiting for payment, or the
/// next step up (yellow).
class _Tag extends StatelessWidget {
  const _Tag(this.id, {required this.waiting, required this.current});

  final String id;
  final bool waiting;
  final bool current;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final (text, fg, bg, icon) = waiting
        ? (l.planTagWaiting, c.warn, c.warnSoft, Icons.schedule)
        : current
        ? (l.planYours, c.gold, EkubColors.sunInk, Icons.check)
        : (l.planTagNext, EkubColors.sunInk, c.gold, null);
    return Container(
      key: Key('plan.tag.$id'),
      padding: const EdgeInsets.symmetric(horizontal: Space.s3, vertical: Space.s1),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(999)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[Icon(icon, size: 14, color: fg), const SizedBox(width: Space.s1)],
          Text(
            text,
            style: Theme.of(context).textTheme.labelMedium?.copyWith(color: fg, fontWeight: FontWeight.w700),
          ),
        ],
      ),
    );
  }
}

/// A quiet line at the foot of a card that has no button.
class _Note extends StatelessWidget {
  const _Note(this.text, {required this.icon});

  final String text;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Padding(
      padding: const EdgeInsets.only(bottom: Space.s1),
      child: Row(
        children: [
          Icon(icon, size: 18, color: c.ink3),
          const SizedBox(width: Space.s2),
          Expanded(
            child: Text(text, style: Theme.of(context).textTheme.bodySmall?.copyWith(color: c.ink3)),
          ),
        ],
      ),
    );
  }
}

/// Sinks a little under the finger, so a tap is felt before the sheet opens.
class _Pressable extends StatefulWidget {
  const _Pressable({required this.child});

  final Widget child;

  @override
  State<_Pressable> createState() => _PressableState();
}

class _PressableState extends State<_Pressable> {
  var _down = false;

  void _set(bool v) {
    if (_down != v) setState(() => _down = v);
  }

  @override
  Widget build(BuildContext context) {
    final still = MediaQuery.disableAnimationsOf(context);
    return Listener(
      onPointerDown: (_) => _set(true),
      onPointerUp: (_) => _set(false),
      onPointerCancel: (_) => _set(false),
      child: AnimatedScale(
        scale: _down && !still ? 0.97 : 1,
        duration: const Duration(milliseconds: 110),
        curve: Curves.easeOut,
        child: widget.child,
      ),
    );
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
