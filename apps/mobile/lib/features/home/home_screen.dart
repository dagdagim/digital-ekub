import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../data.dart';

/// What needs the customer's attention: overdue and due contributions, payments recorded
/// outside the app that they must confirm, and their Ekubs.
class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final me = ref.watch(meProvider);
    final name = me.value?.profile?.displayName ?? me.value?.profile?.givenName;
    return ScreenGuide(
      id: 'home',
      steps: (l) => [
        GuideStep(l.guideHomeWelcomeTitle, l.guideHomeWelcomeBody),
        GuideStep(l.guideHomePayTitle, l.guideHomePayBody, target: 'now'),
        GuideStep(l.guideHomeEkubsTitle, l.guideHomeEkubsBody, target: 'ekubs'),
        GuideStep(l.guideHomeNavTitle, l.guideHomeNavBody),
      ],
      ready: me.hasValue,
      child: Scaffold(
        appBar: AppBar(
          titleSpacing: Space.s4,
          title: Row(
            children: [
              const BrandMark(size: 26),
              const SizedBox(width: Space.s3),
              Flexible(child: Text(name == null ? l.homeGreetingNoName : l.homeGreeting(name))),
            ],
          ),
          shape: const Border(),
          actions: const [GuideButton()],
        ),
        body: RefreshIndicator(
          onRefresh: () async {
            ref
              ..invalidate(contributionsByStatusProvider)
              ..invalidate(pendingAttestationsProvider)
              ..invalidate(myEkubsProvider);
          },
          child: ListView(
            children: [
              const OfflineBanner(),
              const GuideTarget(id: 'now', child: _Now()),
              const _ToConfirm(),
              GuideTarget(
                id: 'ekubs',
                child: Section(
                  title: l.myEkubs,
                  trailing: TextButton(onPressed: () => context.go('/ekubs'), child: Text(l.seeAll)),
                  child: AsyncBody(
                    value: ref.watch(myEkubsProvider),
                    onRetry: () => ref.invalidate(myEkubsProvider),
                    isEmpty: (p) => p.data.isEmpty,
                    empty: Panel(
                      children: [
                        EmptyState(
                          icon: Icons.groups_outlined,
                          text: l.emptyList,
                          action: FilledButton.icon(
                            onPressed: () => context.push('/join'),
                            icon: const Icon(Icons.group_add_outlined, size: 18),
                            label: Text(l.joinWithCode),
                          ),
                        ),
                      ],
                    ),
                    data: (p) => Panel(
                      children: [for (final (i, g) in p.data.take(5).indexed) EnterUp(index: i, child: EkubTile(g))],
                    ),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, 0),
                child: Row(
                  children: [
                    Expanded(
                      child: _Shortcut(
                        glyph: Glyph.pay,
                        label: l.contributionsTitle,
                        onTap: () => context.push('/contributions'),
                      ),
                    ),
                    const SizedBox(width: Space.s2),
                    Expanded(
                      child: _Shortcut(
                        glyph: Glyph.discover,
                        label: l.discoverTitle,
                        onTap: () => context.push('/discover'),
                      ),
                    ),
                    const SizedBox(width: Space.s2),
                    Expanded(
                      child: _Shortcut(glyph: Glyph.code, label: l.joinShort, onTap: () => context.push('/join')),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: Space.s8),
            ],
          ),
        ),
      ),
    );
  }
}

/// What to pay now: the most urgent contribution large, with its button; the rest as rows.
class _Now extends ConsumerWidget {
  const _Now();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final overdue = ref.watch(contributionsByStatusProvider('OVERDUE'));
    final due = ref.watch(contributionsByStatusProvider('DUE'));
    final failed = overdue.hasError && !overdue.hasValue ? overdue : due;
    if (!overdue.hasValue || !due.hasValue) {
      return AsyncBody(
        value: failed,
        onRetry: () => ref.invalidate(contributionsByStatusProvider),
        data: (_) => const SizedBox.shrink(),
      );
    }
    final late = overdue.value!.data, now = due.value!.data;
    if (late.isEmpty && now.isEmpty) {
      // Someone without an Ekub has nothing to be up to date with; the list below says what to do.
      if (ref.watch(myEkubsProvider).value?.data.isEmpty ?? true) return const SizedBox.shrink();
      return Padding(
        padding: const EdgeInsets.fromLTRB(Space.s4, Space.s3, Space.s4, 0),
        child: NoticeBox(text: l.nothingToPay, tone: NoticeTone.good),
      );
    }
    final first = late.isNotEmpty ? late.first : now.first;
    final restLate = late.where((o) => o.id != first.id).toList();
    final restNow = now.where((o) => o.id != first.id).toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(Space.s4, Space.s3, Space.s4, 0),
          child: EnterUp(child: _NowCard(first)),
        ),
        for (final (title, rows) in [(l.overdue, restLate), (l.dueNow, restNow)])
          if (rows.isNotEmpty)
            Section(
              title: title,
              child: Panel(children: [for (final o in rows) ObligationTile(o)]),
            ),
      ],
    );
  }
}

class _NowCard extends StatelessWidget {
  const _NowCard(this.o);

  final ObligationResponse o;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    const ink = EkubColors.sunInk;
    final overdue = o.status == 'OVERDUE';
    return SunPanel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Semantics(
            header: true,
            child: Text(
              '${overdue ? l.overdue : l.dueNow} · ${l.roundNumber('${o.roundNumber}')}',
              style: t.titleSmall?.copyWith(color: ink),
            ),
          ),
          const SizedBox(height: Space.s2),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: CountUpMoney(o.totalDue, color: ink),
          ),
          const SizedBox(height: Space.s1),
          Text(
            '${o.group.name}\n${l.dueAt}: ${formatDate(o.dueAt, locale)}',
            style: t.bodyMedium?.copyWith(color: ink),
          ),
          const SizedBox(height: Space.s5),
          FilledButton(
            key: const Key('home.pay'),
            style: FilledButton.styleFrom(backgroundColor: ink, foregroundColor: Colors.white),
            onPressed: () => context.push('/contributions/${o.id}'),
            child: Text(l.payNow),
          ),
        ],
      ),
    );
  }
}

class ObligationTile extends StatelessWidget {
  const ObligationTile(this.o, {super.key});

  final ObligationResponse o;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final locale = Localizations.localeOf(context).languageCode;
    final c = context.colors;
    final overdue = o.status == 'OVERDUE';
    return ListRow(
      leading: LeadIcon(
        overdue ? Icons.error_outline : Icons.event_outlined,
        tone: overdue ? (c.bad, c.badSoft) : (c.warn, c.warnSoft),
      ),
      title: Text('${o.group.name} · ${l.roundNumber('${o.roundNumber}')}'),
      subtitle: Text(
        // "Due: 21 Dec" already says a contribution is due; other states are named.
        ['${l.dueAt}: ${formatDate(o.dueAt, locale)}', if (o.status != 'DUE') humanize(o.status)].join(' · '),
      ),
      trailing: MoneyText(o.totalDue, color: overdue ? c.bad : null),
      onTap: () => context.push('/contributions/${o.id}'),
    );
  }
}

class _ToConfirm extends ConsumerWidget {
  const _ToConfirm();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final value = ref.watch(pendingAttestationsProvider);
    if (value.value?.isEmpty ?? false) return const SizedBox.shrink();
    final locale = Localizations.localeOf(context).languageCode;
    return Section(
      title: l.toConfirm,
      child: AsyncBody(
        value: value,
        onRetry: () => ref.invalidate(pendingAttestationsProvider),
        data: (rows) => Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(l.toConfirmHint, style: Theme.of(context).textTheme.bodyMedium),
            for (final r in rows)
              Padding(
                padding: const EdgeInsets.only(top: Space.s3),
                child: Panel(
                  padding: const EdgeInsets.all(Space.s4),
                  divided: false,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            '${r.group.name} · ${l.roundNumber('${r.roundNumber}')}',
                            style: Theme.of(context).textTheme.titleSmall,
                          ),
                        ),
                        MoneyText(r.amount),
                      ],
                    ),
                    const SizedBox(height: Space.s2),
                    Facts([
                      (l.recipient, r.payer),
                      (l.totalDue, formatMoney(r.amount, locale)),
                      (l.paidAt, formatDate(r.paidAt, locale)),
                      if (r.method != null) (l.methodLabel, humanize(r.method!)),
                      if (r.externalReference != null) (l.referenceLabel, r.externalReference!),
                    ]),
                    const SizedBox(height: Space.s3),
                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton(
                            onPressed: () => _attest(context, ref, r, 'DENY'),
                            child: Text(l.denyReceived),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: FilledButton(
                            onPressed: () => _attest(context, ref, r, 'CONFIRM'),
                            child: Text(l.confirmReceived),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }

  Future<void> _attest(BuildContext context, WidgetRef ref, PendingAttestationResponse r, String decision) async {
    // Saying "it did not reach me" always says why: the payer reads it and can fix it.
    String? reason;
    if (decision == 'DENY') {
      final l = context.l10n;
      reason = await askText(
        context,
        title: l.denyWhyTitle,
        body: l.denyWhyHint,
        label: l.reason,
        minLength: 3,
        action: l.denyReceived,
      );
      if (reason == null || !context.mounted) return;
    }
    final body = AttestDto(decision: decision, reason: reason);
    final ok = await runCommand(
      context,
      () => ref.read(commandsProvider).run('ContributionRecords_attest', {
        'id': r.id,
        'body': body.toJson(),
      }, (key) => ref.read(apiProvider).contributionRecords.attest(id: r.id, body: body, idempotencyKey: key)),
    );
    if (ok) {
      ref
        ..invalidate(pendingAttestationsProvider)
        ..invalidate(contributionsByStatusProvider);
    }
  }
}

class EkubTile extends StatelessWidget {
  const EkubTile(this.g, {super.key});

  final GroupListItem g;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    return ListRow(
      leading: Avatar(g.name, size: 44, square: true),
      title: Text(g.name),
      subtitle: Text('${humanize(g.status)} · ${l.membersCount(g.memberCount)}'),
      trailing: MoneyText(g.contribution),
      onTap: () => context.go('/ekubs/${g.id}'),
    );
  }
}

/// A big, plain button for something people do often.
class _Shortcut extends StatelessWidget {
  const _Shortcut({required this.glyph, required this.label, required this.onTap});

  final Glyph glyph;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Pressable(
      borderRadius: BorderRadius.circular(Radii.md),
      shadow: true,
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: Space.s3, horizontal: Space.s2),
        child: Column(
          children: [
            GlyphIcon(glyph, color: c.ink2),
            const SizedBox(height: Space.s1),
            Text(label, textAlign: TextAlign.center, maxLines: 2, style: Theme.of(context).textTheme.labelMedium),
          ],
        ),
      ),
    );
  }
}
