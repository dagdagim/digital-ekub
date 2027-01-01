import 'dart:async';

import 'package:api_client/api_client.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/cadence.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../data.dart';
import '../disputes/disputes_screen.dart' show OpenDisputeSheet;
import '../profile/transfer_pay.dart' show cleanReference, transferProblemText;
import '../profile/verification_screen.dart' show PhotoSlot;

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
    final sent = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => SentItSheet(o: o),
    );
    if (sent == true && mounted) {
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
          title: Text(
            o == null
                ? ''
                : roundAndPayment(
                    l,
                    o.roundNumber,
                    payment: o.installmentNumber,
                    paymentsPerRound: o.paymentsPerRound,
                    frequency: o.frequency,
                  ),
          ),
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
    final actions = o.allowedActions.toSet();
    final t = Theme.of(context).textTheme;
    final state = roundState(o);
    final outside = o.operatingMode == 'TRACKING';
    final checker = checkerFor(l, o);
    return Padding(
      padding: const EdgeInsets.fromLTRB(Space.s4, Space.s3, Space.s4, Space.s8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(o.group.name, style: t.titleMedium),
          const SizedBox(height: Space.s3),
          GuideTarget(
            id: 'amount',
            child: RoundBill(o, state: state, checker: checker),
          ),
          if (actions.contains('VIEW_RECEIPT')) _Receipt(o.id),
          if (outside && !o.ownShare && state != RoundState.paid && state != RoundState.soon) ...[
            const SizedBox(height: Space.s5),
            _Steps(state: state, checker: checker),
          ],
          if (_next != null) ...[const SizedBox(height: Space.s4), _NextAction(_next!)],
          if (actions.contains('PAY') && o.paymentOptions.isNotEmpty) ...[
            const SizedBox(height: Space.s5),
            Text(l.roundWalletHint, style: t.bodyMedium),
            const SizedBox(height: Space.s3),
            GuideTarget(
              id: 'pay',
              child: _PayChoice(options: o.paymentOptions, onPay: (option, acct) => _pay(o, option, acct)),
            ),
          ],
          if (actions.contains('RECORD_OFF_PLATFORM_PAYMENT')) ...[
            const SizedBox(height: Space.s5),
            GuideTarget(
              id: actions.contains('PAY') ? 'offPlatform' : 'pay',
              child: o.ownShare
                  ? _OwnShare(o, onDone: () => ref.invalidate(contributionProvider(o.id)))
                  : _SendTo(o, checker: checker, onSent: () => _recordOffPlatform(o)),
            ),
          ],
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

/// Where a round's payment stands, in the member's words. The website has the same states.
enum RoundState { soon, due, late, paying, checking, refused, paid }

RoundState roundState(ObligationResponse o) {
  if (o.settledAt != null || o.status == 'SETTLED' || o.status == 'WAIVED') return RoundState.paid;
  if (o.status == 'SCHEDULED') return RoundState.soon;
  if (o.settlement?.status == 'PENDING_ATTESTATION') return RoundState.checking;
  if (o.status == 'PROCESSING') return RoundState.paying;
  if (o.settlement?.status == 'REJECTED') return RoundState.refused;
  return o.isLate || o.status == 'OVERDUE' || o.status == 'DEFAULTED' ? RoundState.late : RoundState.due;
}

String roundStateName(AppLocalizations l, RoundState s) => switch (s) {
  RoundState.soon => l.roundStateSoon,
  RoundState.due => l.roundStateDue,
  RoundState.late => l.roundStateLate,
  RoundState.paying => l.roundStatePaying,
  RoundState.checking => l.roundStateChecking,
  RoundState.refused => l.roundStateRefused,
  RoundState.paid => l.roundStatePaid,
};

/// The colour that says where a payment stands: yellow to pay, red late, amber being checked,
/// green paid. Returns (band, tag text, tag background).
(Color, Color, Color) roundTone(EkubColors c, RoundState s) => switch (s) {
  RoundState.due => (c.gold, EkubColors.sunInk, c.gold),
  RoundState.late || RoundState.refused => (c.bad, c.bad, c.badSoft),
  RoundState.paying || RoundState.checking => (c.warn, c.warn, c.warnSoft),
  RoundState.paid => (c.good, c.good, c.goodSoft),
  RoundState.soon => (c.lineStrong, c.ink, c.sunken),
};

IconData roundIcon(RoundState s) => switch (s) {
  RoundState.soon => Icons.event_outlined,
  RoundState.due => Icons.payments_outlined,
  RoundState.late => Icons.error_outline,
  RoundState.paying || RoundState.checking => Icons.schedule,
  RoundState.refused => Icons.close,
  RoundState.paid => Icons.check,
};

/// Who looks at this payment and approves it, by name where it is one person: the organizer,
/// the member whose round it is, Digital Ekub staff, or another member when no one else can.
String checkerFor(AppLocalizations l, ObligationResponse o) {
  final who = o.checker;
  final name = who?.displayName;
  return switch (who?.role) {
    'PLATFORM' => l.checkerCompany,
    'MEMBER' => l.checkerMember,
    'ORGANIZER' when name != null => l.checkerOrganizerNamed(name),
    'RECIPIENT' when name != null => l.checkerRecipientNamed(name),
    _ => checkerName(l, o.collector),
  };
}

/// Who looks at a payment made outside the app and confirms it, by role.
String checkerName(AppLocalizations l, String collector) => switch (collector) {
  'RECIPIENT_DIRECT' => l.checkerRecipient,
  'COMPANY' => l.checkerCompany,
  'PLATFORM' => l.checkerPlatform,
  _ => l.checkerOrganizer,
};

bool _zero(String amount) => RegExp(r'^0+(\.0+)?$').hasMatch(amount);

/// A small pill naming where a payment stands.
class RoundTag extends StatelessWidget {
  const RoundTag(this.state, {super.key, this.small = false});

  final RoundState state;
  final bool small;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    var (_, fg, bg) = roundTone(c, state);
    // In a list the yellow is kept for the day leaf; the tag goes quieter.
    if (small && state == RoundState.due) (fg, bg) = (c.goldText, c.goldSoft);
    return Container(
      padding: EdgeInsets.symmetric(horizontal: small ? Space.s2 : Space.s3, vertical: small ? 2 : Space.s1),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(999)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (!small) ...[Icon(roundIcon(state), size: 14, color: fg), const SizedBox(width: Space.s1)],
          Text(
            roundStateName(context.l10n, state),
            style: (small ? Theme.of(context).textTheme.labelSmall : Theme.of(context).textTheme.labelMedium)?.copyWith(
              color: fg,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}

/// The bill for one round: where it stands, the amount, the dates, and one line on what next.
/// A band on top in the state's colour, like the current plan card.
class RoundBill extends StatelessWidget {
  const RoundBill(this.o, {super.key, required this.state, required this.checker});

  final ObligationResponse o;
  final RoundState state;
  final String checker;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    final (band, _, _) = roundTone(c, state);
    final late = state == RoundState.late;
    final facts = <(String, Widget, bool)>[
      if (state == RoundState.paid)
        (l.roundPaidOn, Text(formatDateTime(o.settledAt ?? o.settlement?.paidAt ?? o.dueAt, locale)), false)
      else ...[
        if (state == RoundState.soon) (l.roundPayFrom, Text(formatDateTime(o.opensAt, locale)), false),
        (late ? l.roundWasDue : l.roundPayBy, Text(formatDateTime(o.dueAt, locale)), late),
        if (!late) (l.roundLateAfter, Text(formatDateTime(o.graceEndsAt, locale)), false),
      ],
      if (!_zero(o.lateFeeDue.amount)) (l.roundLateFeeIncluded, Text(formatMoney(o.lateFeeDue, locale)), true),
    ];
    final note = switch (state) {
      RoundState.soon =>
        o.paymentsPerRound > 1 ? l.payOpensOn(formatDateTime(o.opensAt, locale)) : l.roundOpensNote('${o.roundNumber}'),
      RoundState.checking when o.settlement != null => l.roundWaitingNote(
        formatDateTime(o.settlement!.paidAt, locale),
        checker,
      ),
      RoundState.paying => l.roundPayingNote,
      RoundState.refused when o.settlement?.rejectionReason != null =>
        '${l.roundRefusedWhy} ${o.settlement!.rejectionReason}',
      _ => null,
    };
    return Container(
      key: const Key('round.bill'),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: BorderRadius.circular(Radii.lg),
        border: Border.all(color: c.line),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(height: 6, color: band),
          Padding(
            padding: const EdgeInsets.fromLTRB(Space.s5, Space.s4, Space.s5, Space.s5),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                RoundTag(state),
                if (o.paymentsPerRound > 1) ...[
                  const SizedBox(height: Space.s2),
                  Text(
                    paymentOfRound(l, o.frequency, o.installmentNumber.toInt(), o.paymentsPerRound.toInt()),
                    key: const Key('round.payment'),
                    style: t.titleSmall?.copyWith(fontWeight: FontWeight.w700),
                  ),
                ],
                const SizedBox(height: Space.s3),
                MoneyText(o.totalDue, size: MoneySize.xl),
                const SizedBox(height: Space.s4),
                Wrap(
                  spacing: Space.s5,
                  runSpacing: Space.s3,
                  children: [
                    for (final (label, value, bad) in facts)
                      ConstrainedBox(
                        constraints: const BoxConstraints(minWidth: 130),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(label, style: t.bodySmall?.copyWith(color: c.ink3)),
                            const SizedBox(height: 2),
                            DefaultTextStyle.merge(
                              style: t.titleSmall?.copyWith(color: bad ? c.bad : c.ink, fontWeight: FontWeight.w600),
                              child: value,
                            ),
                          ],
                        ),
                      ),
                  ],
                ),
                if (note != null) ...[
                  const SizedBox(height: Space.s4),
                  Divider(height: 1, color: c.line),
                  const SizedBox(height: Space.s3),
                  Text(note, style: t.bodyMedium?.copyWith(color: state == RoundState.refused ? c.bad : c.ink2)),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Send, say so, get it checked: where this payment is in those three steps.
class _Steps extends StatelessWidget {
  const _Steps({required this.state, required this.checker});

  final RoundState state;
  final String checker;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final at = state == RoundState.checking || state == RoundState.paying ? 2 : 0;
    final steps = [l.roundStepSend, l.roundStepTell, l.roundStepCheck(checker)];
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (var i = 0; i < steps.length; i++)
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      width: 24,
                      height: 24,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: i < at ? c.ink : (i == at ? c.gold : c.sunken),
                      ),
                      child: i < at
                          ? Icon(Icons.check, size: 14, color: c.surface)
                          : Text(
                              '${i + 1}',
                              style: t.labelSmall?.copyWith(
                                fontWeight: FontWeight.w700,
                                color: i == at ? EkubColors.sunInk : c.ink2,
                              ),
                            ),
                    ),
                    if (i < steps.length - 1)
                      Expanded(
                        child: Container(
                          height: 2,
                          margin: const EdgeInsets.symmetric(horizontal: Space.s2),
                          color: i < at ? c.ink : c.line,
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: Space.s1),
                Padding(
                  padding: const EdgeInsets.only(right: Space.s2),
                  child: Text(
                    steps[i],
                    style: t.bodySmall?.copyWith(
                      color: i == at ? c.ink : c.ink3,
                      fontWeight: i == at ? FontWeight.w600 : null,
                    ),
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

/// Where to send the money (the number to copy is the biggest thing), then "I sent it".
class _SendTo extends StatelessWidget {
  const _SendTo(this.o, {required this.checker, required this.onSent});

  final ObligationResponse o;
  final String checker;
  final VoidCallback onSent;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    final accounts = o.receivingAccounts;
    final payTo = o.collector == 'RECIPIENT_DIRECT' ? l.payToRecipient : l.payToOrganizer;
    String owner(String o) => switch (o) {
      'RECIPIENT' => l.accountOfRecipient,
      'COMPANY' => l.accountOfCompany,
      _ => l.accountOfOrganizer,
    };
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(accounts.isEmpty ? l.roundHowToPay : l.roundSendTo, style: t.titleMedium),
        const SizedBox(height: Space.s1),
        Text(
          accounts.isEmpty ? l.roundGiveTo(payTo) : l.roundSendExactly(formatMoney(o.totalDue, locale)),
          style: t.bodyMedium?.copyWith(color: c.ink2),
        ),
        const SizedBox(height: Space.s3),
        for (final a in accounts)
          Padding(
            padding: const EdgeInsets.only(bottom: Space.s2),
            child: Container(
              key: Key('round.account.${a.id}'),
              padding: const EdgeInsets.fromLTRB(Space.s3, Space.s3, Space.s2, Space.s3),
              decoration: BoxDecoration(
                color: c.surface,
                borderRadius: BorderRadius.circular(Radii.md),
                border: Border.all(color: c.line),
              ),
              child: Row(
                children: [
                  ProviderLogo(a.providerCode, size: 40),
                  const SizedBox(width: Space.s3),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${owner(a.owner)} · ${providerName(a.providerCode)}',
                          style: t.bodySmall?.copyWith(color: c.ink3),
                        ),
                        SelectableText(
                          a.accountNumber,
                          style: t.titleMedium?.copyWith(
                            fontWeight: FontWeight.w700,
                            letterSpacing: 0.4,
                            fontFeatures: const [FontFeature.tabularFigures()],
                          ),
                        ),
                        Text(a.accountName, style: t.bodySmall?.copyWith(color: c.ink2)),
                      ],
                    ),
                  ),
                  TextButton.icon(
                    key: Key('round.copy.${a.id}'),
                    onPressed: () {
                      Clipboard.setData(ClipboardData(text: a.accountNumber));
                      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.copied)));
                    },
                    icon: const Icon(Icons.copy_rounded, size: 18),
                    label: Text(l.copy),
                  ),
                ],
              ),
            ),
          ),
        const SizedBox(height: Space.s2),
        FilledButton.icon(
          key: const Key('contribution.offPlatform'),
          style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
          onPressed: onSent,
          icon: const Icon(Icons.send_outlined, size: 18),
          label: Text(l.transferSentIt),
        ),
        const SizedBox(height: Space.s3),
        Row(
          key: const Key('round.checker'),
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(Icons.verified_user_outlined, size: 18, color: c.ink2),
            const SizedBox(width: Space.s2),
            Expanded(
              child: Text(l.roundApprovedBy(checker), style: t.bodySmall?.copyWith(color: c.ink2)),
            ),
          ],
        ),
      ],
    );
  }
}

/// The collector's own share: the money never leaves their hands, so nothing is sent and nobody
/// confirms it. One tap records it as paid, and every member sees it as paid.
class _OwnShare extends ConsumerStatefulWidget {
  const _OwnShare(this.o, {required this.onDone});

  final ObligationResponse o;
  final VoidCallback onDone;

  @override
  ConsumerState<_OwnShare> createState() => _OwnShareState();
}

class _OwnShareState extends ConsumerState<_OwnShare> {
  // Kept for the idempotency key: tapping again after a lost answer is the same command.
  final _paidAt = paidAtFor(DateTime.now(), DateTime.now());

  Future<void> _mark() async {
    final o = widget.o;
    final dto = OffPlatformDto(paidAt: _paidAt, method: 'OTHER');
    final ok = await runCommand(
      context,
      () => ref.read(commandsProvider).run('Contributions_offPlatform', {
        'id': o.id,
        'body': dto.toJson(),
      }, (key) => ref.read(apiProvider).contributions.offPlatform(id: o.id, body: dto, idempotencyKey: key)),
      done: context.l10n.ownShareDone,
    );
    if (ok) {
      ref.invalidate(contributionsByStatusProvider);
      widget.onDone();
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    return Container(
      key: const Key('round.ownShare'),
      padding: const EdgeInsets.all(Space.s4),
      decoration: BoxDecoration(
        color: c.goldSoft,
        borderRadius: BorderRadius.circular(Radii.lg),
        border: Border.all(color: c.gold),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(l.ownShareTitle, style: t.titleMedium),
          const SizedBox(height: Space.s1),
          Text(
            widget.o.collector == 'RECIPIENT_DIRECT' ? l.ownShareRecipient : l.ownShareOrganizer,
            style: t.bodyMedium?.copyWith(color: c.ink2),
          ),
          const SizedBox(height: Space.s4),
          FilledButton.icon(
            key: const Key('round.ownShare.mark'),
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
            onPressed: _mark,
            icon: const Icon(Icons.check_rounded, size: 18),
            label: Text(l.ownShareMark),
          ),
          const SizedBox(height: Space.s2),
          Text(
            l.ownShareNobody,
            style: t.bodySmall?.copyWith(color: c.ink2),
            textAlign: TextAlign.center,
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

/// "I sent it": where the money went (one of the receiving accounts, or cash where a person
/// collects), when, and the transaction ID or a screenshot. The organizer, the member whose turn
/// it is, or Digital Ekub staff then confirm it.
class SentItSheet extends ConsumerStatefulWidget {
  const SentItSheet({super.key, required this.o});

  final ObligationResponse o;

  @override
  ConsumerState<SentItSheet> createState() => _SentItSheetState();
}

class _SentItSheetState extends ConsumerState<SentItSheet> {
  static const _cash = 'CASH';
  late String? _account = widget.o.receivingAccounts.length == 1 ? widget.o.receivingAccounts.single.id : null;
  late String? _method = widget.o.receivingAccounts.isEmpty ? (_cashAllowed ? _cash : 'MOBILE_MONEY_P2P') : null;
  var _paidAt = DateTime.now();
  final _reference = TextEditingController();
  String? _fileId;
  var _busy = false;
  var _sent = false;
  String? _error;

  bool get _cashAllowed => widget.o.collector != 'COMPANY';
  ReceivingAccountResponse? get _picked => widget.o.receivingAccounts.where((a) => a.id == _account).firstOrNull;
  bool get _isCash => _picked == null && _method == _cash;
  bool get _ready =>
      (_picked != null || _method != null) &&
      (_isCash || cleanReference(_reference.text).length >= 4 || _fileId != null);

  @override
  void dispose() {
    _reference.dispose();
    super.dispose();
  }

  Future<void> _when() async {
    final now = DateTime.now();
    final day = await showDatePicker(
      context: context,
      initialDate: _paidAt,
      firstDate: now.subtract(const Duration(days: 60)),
      lastDate: now,
    );
    if (day != null && mounted) setState(() => _paidAt = paidAtFor(day, DateTime.now()));
  }

  Future<void> _send() async {
    final l = context.l10n;
    final o = widget.o;
    final ref0 = cleanReference(_reference.text);
    final picked = _picked;
    final dto = OffPlatformDto(
      paidAt: paidAtFor(_paidAt, DateTime.now()),
      providerCode: picked?.providerCode,
      amount: picked == null ? null : o.totalDue.amount,
      method: picked == null ? _method : null,
      externalReference: _isCash || ref0.isEmpty ? null : ref0,
      evidenceFileId: _isCash ? null : _fileId,
    );
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(commandsProvider).run('Contributions_offPlatform', {
        'id': o.id,
        'body': dto.toJson(),
      }, (key) => ref.read(apiProvider).contributions.offPlatform(id: o.id, body: dto, idempotencyKey: key));
      if (mounted) setState(() => _sent = true);
    } on Object catch (e) {
      if (mounted) setState(() => _error = transferProblemText(l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final locale = Localizations.localeOf(context).languageCode;
    final o = widget.o;
    final accounts = o.receivingAccounts;
    final checker = checkerFor(l, o);
    return Padding(
      padding: EdgeInsets.fromLTRB(Space.s4, 0, Space.s4, Space.s6 + MediaQuery.viewInsetsOf(context).bottom),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(l.transferSentIt, style: t.titleLarge),
            const SizedBox(height: Space.s1),
            MoneyText(o.totalDue),
            const SizedBox(height: Space.s4),
            if (_sent) ...[
              NoticeBox(text: l.roundSentThanks(checker), tone: NoticeTone.good),
              const SizedBox(height: Space.s4),
              FilledButton(
                key: const Key('sent.close'),
                onPressed: () => Navigator.of(context).pop(true),
                child: Text(l.close),
              ),
            ] else ...[
              Text(l.roundWhereSent, style: t.titleSmall),
              const SizedBox(height: Space.s2),
              Wrap(
                spacing: Space.s2,
                runSpacing: Space.s2,
                children: [
                  for (final a in accounts)
                    ChoiceChip(
                      key: Key('sent.account.${a.id}'),
                      avatar: ProviderLogo(a.providerCode, size: 22),
                      label: Text(providerName(a.providerCode)),
                      selected: _account == a.id,
                      onSelected: (_) => setState(() {
                        _account = a.id;
                        _method = null;
                      }),
                    ),
                  if (accounts.isEmpty)
                    for (final (m, label) in [
                      ('MOBILE_MONEY_P2P', l.methodMobileMoney),
                      ('BANK_TRANSFER', l.methodBank),
                    ])
                      ChoiceChip(
                        key: Key('sent.method.$m'),
                        label: Text(label),
                        selected: _method == m,
                        onSelected: (_) => setState(() => _method = m),
                      ),
                  if (_cashAllowed)
                    ChoiceChip(
                      key: const Key('sent.cash'),
                      avatar: const Icon(Icons.payments_outlined, size: 18),
                      label: Text(l.roundCash),
                      selected: _isCash,
                      onSelected: (_) => setState(() {
                        _account = null;
                        _method = _cash;
                      }),
                    ),
                ],
              ),
              const SizedBox(height: Space.s3),
              ListTile(
                key: const Key('sent.when'),
                contentPadding: EdgeInsets.zero,
                leading: Icon(Icons.schedule, color: c.ink3),
                title: Text(_isCash ? l.roundWhenGave : l.transferWhen),
                subtitle: Text(formatDate(_paidAt, locale)),
                onTap: _when,
              ),
              if (!_isCash) ...[
                TextField(
                  key: const Key('sent.reference'),
                  controller: _reference,
                  maxLength: 200,
                  autocorrect: false,
                  decoration: InputDecoration(
                    labelText: l.transferReference,
                    hintText: l.transferReferenceHint,
                    counterText: '',
                  ),
                  onChanged: (_) => setState(() {}),
                ),
                const SizedBox(height: Space.s3),
                PhotoSlot(
                  label: l.transferScreenshot,
                  purpose: 'ATTESTATION_EVIDENCE',
                  onReady: (id) => setState(() => _fileId = id),
                ),
                const SizedBox(height: Space.s2),
                Text(l.transferOneIsEnough, style: t.bodySmall),
              ],
              if (_error != null) ...[const SizedBox(height: Space.s3), NoticeBox(text: _error!, tone: NoticeTone.bad)],
              const SizedBox(height: Space.s4),
              FilledButton(
                key: const Key('offPlatform.save'),
                onPressed: _ready && !_busy ? _send : null,
                child: Text(_busy ? l.saving : l.roundSendForCheck),
              ),
            ],
          ],
        ),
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
