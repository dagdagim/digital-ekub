import 'dart:async';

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
              Section(
                title: l.discoverOpen,
                child: GuideTarget(
                  id: 'results',
                  child: AsyncBody(
                    value: results,
                    onRetry: () => ref.invalidate(discoverProvider(_f)),
                    isEmpty: (p) => p.data.isEmpty,
                    empty: Panel(
                      children: [
                        EmptyState(icon: Icons.travel_explore, text: l.discoverNone, body: l.discoverNoneBody),
                      ],
                    ),
                    data: (p) => Column(children: [for (final g in p.data) _Card(g)]),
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

class _Card extends StatelessWidget {
  const _Card(this.g);

  final DiscoveryItem g;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final locale = Localizations.localeOf(context).languageCode;
    return Padding(
      padding: const EdgeInsets.only(bottom: Space.s3),
      child: Card(
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => context.push('/discover/${g.id}'),
          child: Padding(
            padding: const EdgeInsets.all(Space.s4),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Avatar(g.name, size: 40, square: true),
                    const SizedBox(width: Space.s3),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(g.name, style: t.titleSmall),
                          Row(
                            children: [
                              Flexible(
                                child: Text(
                                  l.organizedBy(g.organizer.displayName),
                                  style: t.bodySmall,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                              if (g.organizer.verified) ...[
                                const SizedBox(width: 4),
                                Icon(Icons.verified, size: 14, color: c.info),
                              ],
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: Space.s3),
                Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(l.youPay, style: t.bodySmall),
                          MoneyText(g.contribution),
                          Text(frequencyName(l, g.frequency), style: t.bodySmall),
                        ],
                      ),
                    ),
                    Expanded(
                      child: Container(
                        padding: const EdgeInsets.all(Space.s2),
                        decoration: BoxDecoration(color: c.gold, borderRadius: BorderRadius.circular(Radii.md)),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(l.potLabel, style: t.bodySmall?.copyWith(color: EkubColors.sunInk)),
                            FittedBox(child: MoneyText(g.payoutPerRound, color: EkubColors.sunInk)),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: Space.s3),
                Wrap(
                  spacing: Space.s2,
                  runSpacing: Space.s1,
                  children: [
                    Pill(l.placesLeft('${g.availableSlots}', '${g.maxMembers}'), icon: Icons.event_seat_outlined),
                    Pill(l.startsOn(formatDate(DateTime.parse(g.startDate), locale)), icon: Icons.event_outlined),
                    Pill(levelName(l, g.minKycLevel), icon: Icons.badge_outlined),
                  ],
                ),
              ],
            ),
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
        appBar: AppBar(title: Text(value.value?.name ?? ''), actions: const [GuideButton()]),
        body: AsyncBody(
          value: value,
          onRetry: () => ref.invalidate(discoveryDetailProvider(id)),
          data: (g) => ListView(
            padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, Space.s8),
            children: [
              Text(l.organizedBy(g.organizer.displayName), style: t.bodyMedium),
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
    final agreement = r.agreement is Map ? (r.agreement as Map)['text'] : null;
    return Panel(
      padding: const EdgeInsets.symmetric(horizontal: Space.s4, vertical: Space.s2),
      divided: false,
      children: [
        Facts([
          (l.amountDue, formatMoney(r.contribution, locale)),
          (l.ruleFrequency, frequencyName(l, r.frequency)),
          (l.ruleMaxMembers, '${r.maxMembers}'),
          (l.rounds, '${r.numberOfRounds}'),
          (l.ruleStart, formatDate(DateTime.parse(r.startDate), locale)),
          (l.ruleGrace, l.ruleGraceHours('${r.gracePeriodHours}')),
          (
            l.rulePayoutOrder,
            switch (r.payoutAllocationMethod) {
              'PREDETERMINED_ROTATION' => l.orderJoin,
              'ORGANIZER_MANAGED' => l.orderMine,
              'MEMBER_AGREED' => l.orderAgreed,
              _ => humanize(r.payoutAllocationMethod),
            },
          ),
          (
            l.ruleCollector,
            switch (r.contributionCollector) {
              'RECIPIENT_DIRECT' => l.collectTurn,
              'ORGANIZER' => l.collectOrganizer,
              'PLATFORM' => l.appTitle,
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
          const SizedBox(height: Space.s2),
        ],
      ],
    );
  }
}
