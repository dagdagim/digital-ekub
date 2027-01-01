import 'dart:async';

import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../shared/cadence.dart';
import '../../shared/errors.dart';
import '../../shared/format.dart';
import '../../shared/share.dart';
import '../../shared/widgets.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/words.dart';
import '../data.dart';
import '../ekubs/turns.dart' show TrustChip;
import 'ekub_deck.dart';
import 'how_to_videos.dart';

/// Public Ekubs to join: search, a few filters, and the customer's own join requests.
class DiscoverScreen extends ConsumerStatefulWidget {
  const DiscoverScreen({super.key});

  @override
  ConsumerState<DiscoverScreen> createState() => _DiscoverScreenState();
}

class _DiscoverScreenState extends ConsumerState<DiscoverScreen> {
  DiscoverFilter _f = (q: '', frequency: null, verifiedOnly: false, sort: 'startDate');
  final _search = TextEditingController();
  Timer? _debounce;

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final results = ref.watch(discoverProvider(_f));
    final requests = ref.watch(myApplicationsProvider).value?.data ?? const <ApplicationResponse>[];
    final waiting = requests
        .where((a) => const {'SUBMITTED', 'UNDER_REVIEW', 'WAITLISTED'}.contains(a.status))
        .toList();
    return ScreenGuide(
      id: 'discover',
      ready: results.hasValue,
      steps: (l) => [
        GuideStep(l.guideDiscoverTitle, l.guideDiscoverBody, target: 'search'),
        GuideStep(l.guideDiscoverCardTitle, l.guideDiscoverCardBody, target: 'results'),
      ],
      child: Scaffold(
        appBar: AppBar(title: Text(l.discoverTitle), actions: const [GuideButton()]),
        body: RefreshIndicator(
          onRefresh: () async => ref
            ..invalidate(discoverProvider)
            ..invalidate(myApplicationsProvider),
          child: ListView(
            padding: const EdgeInsets.only(bottom: Space.s8),
            children: [
              const OfflineBanner(),
              GuideTarget(
                id: 'search',
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, 0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      TextField(
                        controller: _search,
                        textInputAction: TextInputAction.search,
                        decoration: InputDecoration(prefixIcon: const Icon(Icons.search), hintText: l.discoverSearch),
                        onChanged: (v) {
                          _debounce?.cancel();
                          _debounce = Timer(
                            const Duration(milliseconds: 400),
                            () => setState(
                              () => _f = (q: v, frequency: _f.frequency, verifiedOnly: _f.verifiedOnly, sort: _f.sort),
                            ),
                          );
                        },
                      ),
                      const SizedBox(height: Space.s2),
                      SingleChildScrollView(
                        scrollDirection: Axis.horizontal,
                        child: Row(
                          children: [
                            FilterChip(
                              label: Text(l.discoverVerified),
                              selected: _f.verifiedOnly,
                              onSelected: (v) => setState(
                                () => _f = (q: _f.q, frequency: _f.frequency, verifiedOnly: v, sort: _f.sort),
                              ),
                            ),
                            const SizedBox(width: Space.s2),
                            for (final fr in const ['WEEKLY', 'BIWEEKLY', 'MONTHLY', 'DAILY']) ...[
                              ChoiceChip(
                                label: Text(frequencyName(l, fr)),
                                selected: _f.frequency == fr,
                                onSelected: (on) => setState(
                                  () => _f = (
                                    q: _f.q,
                                    frequency: on ? fr : null,
                                    verifiedOnly: _f.verifiedOnly,
                                    sort: _f.sort,
                                  ),
                                ),
                              ),
                              const SizedBox(width: Space.s2),
                            ],
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              if (waiting.isNotEmpty)
                Section(
                  title: l.myRequests,
                  child: Panel(
                    children: [
                      for (final a in waiting)
                        ListRow(
                          leading: LeadIcon(Icons.hourglass_top, tone: (context.colors.warn, context.colors.warnSoft)),
                          title: Text(a.groupName),
                          subtitle: Text(
                            a.waitlistPosition == null ? l.requestWaiting : l.requestWaitlist('${a.waitlistPosition}'),
                          ),
                          trailing: TextButton(
                            onPressed: () async {
                              final ok = await runCommand(
                                context,
                                () => ref.read(apiProvider).applications.withdraw(id: a.id),
                                done: l.requestWithdrawn,
                              );
                              if (ok) ref.invalidate(myApplicationsProvider);
                            },
                            child: Text(l.requestWithdraw),
                          ),
                        ),
                    ],
                  ),
                ),
              // Stuck? A short video for each thing people do in the app.
              const HowToVideosStrip(),
              // The deck runs edge to edge, so the next card peeks in from the side.
              Padding(
                padding: const EdgeInsets.fromLTRB(Space.s4, Space.s6, Space.s4, Space.s2),
                child: Semantics(
                  header: true,
                  child: Text(l.discoverOpen, style: Theme.of(context).textTheme.titleMedium),
                ),
              ),
              GuideTarget(
                id: 'results',
                child: AsyncBody(
                  value: results,
                  onRetry: () => ref.invalidate(discoverProvider(_f)),
                  isEmpty: (p) => p.data.isEmpty,
                  empty: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: Space.s4),
                    child: Panel(
                      children: [
                        EmptyState(icon: Icons.travel_explore, text: l.discoverNone, body: l.discoverNoneBody),
                      ],
                    ),
                  ),
                  // Paid featured Ekubs first (they carry their own badge), then the rest once.
                  data: (p) => EkubDeck(
                    items: [...p.featured, ...p.data.where((g) => !p.featured.any((f) => f.id == g.id))],
                    onOpen: (g) => context.push('/discover/${g.id}'),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// A public Ekub from outside: what it asks, the agreement, and whether the customer can join.
class DiscoverDetailScreen extends ConsumerWidget {
  const DiscoverDetailScreen({super.key, required this.id});

  final String id;

  /// Pass this public Ekub on; the link carries the member's referral code when there is one.
  Future<void> _share(BuildContext context, WidgetRef ref, String name) async {
    final l = context.l10n;
    final web = ref.read(envProvider).webUrl;
    String? code;
    try {
      code = (await ref.read(apiProvider).referrals.summary()).code;
    } on Object {
      code = null; // Shared without a code: it still works.
    }
    if (!context.mounted) return;
    final link = ekubShareLink(web, id, code);
    await showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      builder: (_) => Padding(
        padding: const EdgeInsets.fromLTRB(Space.s4, 0, Space.s4, Space.s6),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(l.shareEkub, style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: Space.s2),
            Text(l.shareEkubHint, textAlign: TextAlign.center),
            const SizedBox(height: Space.s4),
            SharePanel(link: link, telegram: telegramShare(link, l.shareEkubText(name)), qrLabel: l.qrLabel),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final locale = Localizations.localeOf(context).languageCode;
    final value = ref.watch(discoveryDetailProvider(id));
    return ScreenGuide(
      id: 'discover-detail',
      ready: value.hasValue,
      steps: (l) => [
        GuideStep(l.guideJoinPotTitle, l.guideJoinPotBody, target: 'pot'),
        GuideStep(l.guideJoinRulesTitle, l.guideJoinRulesBody, target: 'rules'),
        GuideStep(l.guideJoinCheckTitle, l.guideJoinCheckBody, target: 'checks'),
      ],
      child: Scaffold(
        appBar: AppBar(
          title: Text(value.value?.name ?? ''),
          actions: [
            if (value.value != null)
              IconButton(
                key: const Key('discover.share'),
                tooltip: l.shareEkub,
                icon: const Icon(Icons.ios_share),
                onPressed: () => _share(context, ref, value.value!.name),
              ),
            const GuideButton(),
          ],
        ),
        body: AsyncBody(
          value: value,
          onRetry: () => ref.invalidate(discoveryDetailProvider(id)),
          data: (g) => ListView(
            padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, Space.s8),
            children: [
              Text(l.organizedBy(g.organizer.displayName), style: t.bodyMedium),
              const SizedBox(height: Space.s1),
              Row(
                children: [
                  Text(l.organizerRecord, style: t.bodySmall),
                  const SizedBox(width: Space.s2),
                  Flexible(child: TrustChip(g.organizer.trust)),
                ],
              ),
              if (g.description != null) ...[
                const SizedBox(height: Space.s2),
                Text(g.description!, style: t.bodyMedium),
              ],
              const SizedBox(height: Space.s4),
              GuideTarget(
                id: 'pot',
                child: SunPanel(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(l.payoutPerRound, style: t.titleSmall?.copyWith(color: EkubColors.sunInk)),
                      FittedBox(
                        fit: BoxFit.scaleDown,
                        alignment: Alignment.centerLeft,
                        child: MoneyText(g.payoutPerRound, size: MoneySize.xl, color: EkubColors.sunInk),
                      ),
                      const SizedBox(height: Space.s2),
                      Text(
                        '${l.youPay}: ${formatMoney(g.contribution, locale)} · ${frequencyName(l, g.frequency)}\n'
                        '${l.placesLeft('${g.availableSlots}', '${g.maxMembers}')} · '
                        '${l.startsOn(formatDate(DateTime.parse(g.startDate), locale))}',
                        style: t.bodySmall?.copyWith(color: EkubColors.sunInk),
                      ),
                    ],
                  ),
                ),
              ),
              Section(
                title: l.agreementTitle,
                child: GuideTarget(id: 'rules', child: RulesPanel(g.rules)),
              ),
              Section(
                title: l.canIJoin,
                child: GuideTarget(
                  id: 'checks',
                  child: AsyncBody(
                    value: ref.watch(eligibilityProvider(id)),
                    onRetry: () => ref.invalidate(eligibilityProvider(id)),
                    data: (e) => Panel(
                      padding: const EdgeInsets.all(Space.s4),
                      divided: false,
                      children: [
                        for (final check in e.checks)
                          Padding(
                            padding: const EdgeInsets.only(bottom: Space.s2),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Icon(
                                  check.passed ? Icons.check_circle : Icons.cancel_outlined,
                                  size: 20,
                                  color: check.passed ? c.good : c.bad,
                                ),
                                const SizedBox(width: Space.s2),
                                Expanded(child: Text(check.message, style: t.bodyMedium)),
                              ],
                            ),
                          ),
                        const SizedBox(height: Space.s2),
                        if (e.eligible)
                          FilledButton(
                            key: const Key('discover.apply'),
                            onPressed: () => _apply(context, ref, g),
                            child: Text(l.askToJoin),
                          )
                        else if (e.checks.any((c) => c.code.contains('KYC')))
                          OutlinedButton(onPressed: () => context.push('/verification'), child: Text(l.verifyId)),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _apply(BuildContext context, WidgetRef ref, DiscoveryDetail g) async {
    final l = context.l10n;
    final agreement = g.rules.agreement;
    final hash = agreement is Map ? agreement['hash'] : null;
    if (hash is! String) return;
    final message = await askText(
      context,
      title: l.askToJoin,
      body: l.applyHint,
      label: '${l.applyMessage} (${l.optional})',
      optional: true,
      action: l.askToJoin,
    );
    if (message == null || !context.mounted) return;
    final body = ApplyDto(agreementHash: hash, message: message.isEmpty ? null : message);
    try {
      await ref.read(commandsProvider).run('EkubMembers_apply', {
        'id': g.id,
        'body': body.toJson(),
      }, (key) => ref.read(apiProvider).ekubMembers.apply(id: g.id, body: body, idempotencyKey: key));
      ref
        ..invalidate(myApplicationsProvider)
        ..invalidate(eligibilityProvider(g.id));
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.applySent)));
    } on Object catch (e) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(problemText(l, e))));
    }
  }
}

/// An Ekub's rules in plain words, and the agreement members accept.
class RulesPanel extends StatelessWidget {
  const RulesPanel(this.r, {super.key});

  final RulesResponse r;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    // The standard text comes in every language, so each member reads it in theirs; text the
    // organiser wrote is shown as written, with the language it is in.
    final a = r.agreement is Map ? r.agreement as Map : const {};
    final own = a['locale'] is String ? a['locale'] as String : 'en';
    final translations = a['translations'] is Map ? a['translations'] as Map : null;
    final translated = translations?[locale];
    final agreement = translated is String ? translated : a['text'];
    final languageName = switch (own) {
      'am' => l.langAmharic,
      'om' => l.langOromo,
      _ => l.langEnglish,
    };
    return Panel(
      padding: const EdgeInsets.symmetric(horizontal: Space.s4, vertical: Space.s2),
      divided: false,
      children: [
        Facts([
          (l.amountDue, formatMoney(r.contribution, locale)),
          (l.ruleFrequency, frequencyName(l, r.frequency)),
          if (r.paymentsPerRound > 1) (l.whenPotGoesOut, potCycle(l, r.frequency, r.paymentsPerRound.toInt())),
          (l.ruleMaxMembers, '${r.maxMembers}'),
          (l.rounds, '${r.numberOfRounds}'),
          (l.ruleStart, formatDate(DateTime.parse(r.startDate), locale)),
          if (r.deadline.localTime case final time?)
            (l.ruleDeadline, deadlineText(l, r.deadline.offsetDays ?? 0, time)),
          (l.roundLateAfter, graceText(l, r.gracePeriodHours)),
          (l.lateFee, lateFeeText(l, r.lateFee, locale)),
          (
            l.rulePayoutOrder,
            switch (r.payoutAllocationMethod) {
              'PREDETERMINED_ROTATION' => l.orderJoin,
              'ORGANIZER_MANAGED' => l.orderMine,
              'MEMBER_AGREED' => l.orderAgreed,
              'RANDOM_DRAW' => l.orderDraw,
              _ => humanize(r.payoutAllocationMethod),
            },
          ),
          (
            l.ruleCollector,
            switch (r.contributionCollector) {
              'RECIPIENT_DIRECT' => l.collectTurn,
              'ORGANIZER' => l.collectOrganizer,
              'PLATFORM' => l.appTitle,
              'COMPANY' => l.collectCompany,
              _ => humanize(r.contributionCollector),
            },
          ),
          (
            l.ruleShortfall,
            switch (r.shortfallPolicy) {
              'BLOCK_UNTIL_SETTLED' => l.shortWait,
              'PAY_PRO_RATA_WITH_CONSENT' => l.shortPart,
              'ORGANIZER_GUARANTEE' => l.shortCover,
              _ => humanize(r.shortfallPolicy),
            },
          ),
          (l.ruleMinKyc, levelName(l, r.minKycLevel)),
        ]),
        if (agreement is String && agreement.isNotEmpty) ...[
          const SizedBox(height: Space.s3),
          Container(
            padding: const EdgeInsets.all(Space.s3),
            decoration: BoxDecoration(
              color: context.colors.surface2,
              borderRadius: BorderRadius.circular(Radii.md),
              border: Border(left: BorderSide(color: context.colors.gold, width: 3)),
            ),
            child: Text(agreement, style: t.bodyMedium),
          ),
          if (own != locale)
            Padding(
              padding: const EdgeInsets.only(top: Space.s1),
              child: Text(
                translated is String ? l.agreementTranslated(languageName) : l.agreementWrittenIn(languageName),
                style: t.bodySmall?.copyWith(color: context.colors.ink3),
              ),
            ),
          const SizedBox(height: Space.s2),
        ],
        if (r.platformFees != null) PlatformFeesView(r.platformFees!),
      ],
    );
  }
}

/// Company-run Ekubs: every charge Digital Ekub takes, with what it means for one full round.
class PlatformFeesView extends StatelessWidget {
  const PlatformFeesView(this.fees, {super.key});

  final PlatformFeesResponse fees;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    String said(PlatformFeeItem f) {
      final d = f.disclosure;
      final text = switch (locale) {
        'am' => d.am,
        'om' => d.om ?? d.en,
        _ => d.en,
      };
      return text.isEmpty ? f.label : text;
    }

    final rows = [
      (l.feeService, fees.payoutServiceFee),
      (l.feeGuarantee, fees.guaranteeFund),
      (l.feeLateShare, fees.lateFeeShare),
    ].where((r) => r.$2 != null).toList();
    return Padding(
      key: const Key('rules.fees'),
      padding: const EdgeInsets.symmetric(vertical: Space.s3),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(l.feesTitle, style: t.titleSmall),
          const SizedBox(height: Space.s2),
          if (rows.isEmpty) Text(l.feeNone, style: t.bodyMedium),
          for (final (name, f) in rows)
            Padding(
              padding: const EdgeInsets.only(bottom: Space.s2),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(name, style: t.bodySmall),
                  Text(
                    [
                      said(f!),
                      if (f.exampleAmount != null) l.feeOnRound(formatMoney(f.exampleAmount!, locale)),
                    ].join(' · '),
                    style: t.bodyMedium,
                  ),
                ],
              ),
            ),
          Text(
            l.feeExample(formatMoney(fees.example.pot, locale), formatMoney(fees.example.youReceive, locale)),
            style: t.bodySmall,
          ),
        ],
      ),
    );
  }
}

/// When each round's payment is due, counted from the day the round opens.
String deadlineText(AppLocalizations l, num days, String time) => switch (days) {
  <= 0 => l.ruleDeadlineSameDay(time),
  1 => l.ruleDeadlineNextDay(time),
  _ => l.ruleDeadlineDays('$days', time),
};

/// How long after the deadline a payment still counts as on time.
String graceText(AppLocalizations l, num hours) => switch (hours) {
  <= 0 => l.ruleGraceNone,
  1 => l.ruleGraceOne,
  _ => l.ruleGraceAfter('$hours'),
};

/// The late fee in plain words: an amount, a share of the payment, or none.
String lateFeeText(AppLocalizations l, Object fee, String locale) {
  if (fee is! Map) return l.ruleLateFeeNone;
  final amount = fee['amount'];
  final points = fee['basisPoints'];
  if (fee['type'] == 'FIXED' && amount is Map) {
    return l.ruleLateFeeFixed(formatMoney(MoneyResponse.fromJson(asJsonMap(amount)), locale));
  }
  if (fee['type'] == 'BASIS_POINTS' && points is num && points > 0) {
    final percent = points / 100;
    return l.ruleLateFeePercent(percent == percent.roundToDouble() ? '${percent.toInt()}' : '$percent');
  }
  return l.ruleLateFeeNone;
}
