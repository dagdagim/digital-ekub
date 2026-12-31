import 'package:api_client/api_client.dart';
import 'package:flutter/services.dart' show HapticFeedback;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart' show DateFormat;
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../shared/format.dart';
import '../../shared/theme/theme.dart' show wideFont;
import '../../shared/widgets.dart';
import '../contributions/contribution_screen.dart' show RoundState, RoundTag, roundState;
import '../data.dart';
import '../ekubs/ekub_pass.dart';

/// What needs the customer's attention, set out like a good wallet: the day and a greeting, the
/// pot card for what to pay now (the Ekub drawn as a ring of coins that can be turned), payments
/// to confirm, the Ekubs as passes to swipe through, and the things people do most as coins.
class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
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
        body: Stack(
          children: [
            const _Glow(),
            RefreshIndicator(
              edgeOffset: MediaQuery.paddingOf(context).top,
              onRefresh: () async {
                await HapticFeedback.mediumImpact();
                ref
                  ..invalidate(contributionsByStatusProvider)
                  ..invalidate(pendingAttestationsProvider)
                  ..invalidate(myEkubsProvider);
              },
              child: CustomScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                slivers: [
                  SliverToBoxAdapter(child: _Header(name: name)),
                  const SliverToBoxAdapter(child: OfflineBanner()),
                  const SliverToBoxAdapter(
                    child: GuideTarget(id: 'now', child: _Now()),
                  ),
                  const SliverToBoxAdapter(child: _ToConfirm()),
                  const SliverToBoxAdapter(
                    child: GuideTarget(id: 'ekubs', child: _MyEkubs()),
                  ),
                  const SliverToBoxAdapter(child: _Quick()),
                  const SliverToBoxAdapter(child: SizedBox(height: Space.s10)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Warm light from the top of the page, as if the pot card were lit from above.
class _Glow extends StatelessWidget {
  const _Glow();

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final gold = context.colors.gold;
    return Positioned(
      top: 0,
      left: 0,
      right: 0,
      height: 420,
      child: IgnorePointer(
        child: DecoratedBox(
          decoration: BoxDecoration(
            gradient: RadialGradient(
              center: const Alignment(0.75, -1.15),
              radius: 1.25,
              colors: [
                gold.withValues(alpha: dark ? 0.11 : 0.24),
                gold.withValues(alpha: 0),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.name});

  final String? name;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    final now = DateTime.now();
    final day = locale == 'om' ? formatDate(now, locale) : DateFormat.MMMMEEEEd(locale).format(now);
    return SafeArea(
      bottom: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(Space.s5, Space.s2, Space.s2, Space.s1),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Row(children: [BrandMark(size: 28), Spacer(), GuideButton()]),
            const SizedBox(height: Space.s4),
            EnterUp(
              child: Text(
                day,
                style: t.labelLarge?.copyWith(
                  color: Theme.of(context).brightness == Brightness.dark ? c.goldText : const Color(0xFF8A6400),
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
            const SizedBox(height: Space.s1),
            EnterUp(
              index: 1,
              child: Text(
                name == null ? l.homeGreetingNoName : l.homeGreeting(name!),
                style: t.headlineMedium?.copyWith(fontSize: 32, height: 1.08, letterSpacing: -0.9),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// What to pay now: the most urgent contribution as the pot card; the rest as rows.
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
    final ekubs = ref.watch(myEkubsProvider).value?.data;
    final late = overdue.value!.data, now = due.value!.data;
    if (late.isEmpty && now.isEmpty) {
      // Someone without an Ekub has nothing to be up to date with; the list below says what to do.
      if (ekubs?.isEmpty ?? true) return const SizedBox.shrink();
      return const Padding(
        padding: EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, 0),
        child: EnterUp(child: _AllClear()),
      );
    }
    final first = late.isNotEmpty ? late.first : now.first;
    final group = ekubs?.where((g) => g.id == first.group.id).firstOrNull;
    final restLate = late.where((o) => o.id != first.id).toList();
    final restNow = now.where((o) => o.id != first.id).toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, 0),
          child: EnterUp(distance: 24, child: _PotCard(first, group)),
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

class _PotCard extends StatelessWidget {
  const _PotCard(this.o, this.group);

  final ObligationResponse o;
  final GroupListItem? group;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    const ink = EkubColors.sunInk;
    final round = o.roundNumber.toInt();
    final members = (group?.maxMembers.toInt() ?? 0) >= round ? group!.maxMembers.toInt() : (round < 6 ? 6 : round + 1);
    final mine = group?.myMembership.position?.toInt();
    return SunPanel(
      padding: const EdgeInsets.fromLTRB(Space.s5, Space.s5, Space.s5, Space.s5),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Semantics(
                  header: true,
                  child: Text(
                    // The pill beside it says when it's due, or how late it is.
                    l.roundNumber('$round'),
                    style: t.labelLarge?.copyWith(color: ink, fontWeight: FontWeight.w800),
                  ),
                ),
              ),
              _DuePill(o),
            ],
          ),
          EkubOrbit(
            members: members,
            current: round - 1,
            mine: mine == null ? null : mine - 1,
            ground: context.colors.gold,
            height: 124,
            semanticLabel: l.trackNow('$round', '$members'),
          ),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: RollingMoney(o.totalDue, color: ink, fontSize: 46),
          ),
          const SizedBox(height: Space.s1),
          Text(
            o.group.name,
            style: t.titleMedium?.copyWith(color: ink, fontFamily: wideFont, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 2),
          Text(
            ['${l.dueAt}: ${formatDate(o.dueAt, locale)}', if (mine != null) l.trackMine('$mine')].join('\n'),
            style: t.bodyMedium?.copyWith(color: ink.withValues(alpha: 0.78)),
          ),
          const SizedBox(height: Space.s5),
          FilledButton(
            key: const Key('home.pay'),
            style: FilledButton.styleFrom(
              backgroundColor: ink,
              foregroundColor: Colors.white,
              minimumSize: const Size.fromHeight(58),
              elevation: 0,
            ),
            onPressed: () {
              HapticFeedback.lightImpact();
              context.push('/contributions/${o.id}');
            },
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Text(l.payNow),
                const SizedBox(width: Space.s3),
                Container(
                  width: 28,
                  height: 28,
                  decoration: BoxDecoration(color: context.colors.gold, shape: BoxShape.circle),
                  child: const Icon(Icons.arrow_forward_rounded, size: 17, color: ink),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// How long is left, as a small ink tag on the pot card.
class _DuePill extends StatelessWidget {
  const _DuePill(this.o);

  final ObligationResponse o;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final today = DateUtils.dateOnly(DateTime.now());
    final days = DateUtils.dateOnly(o.dueAt.toLocal()).difference(today).inDays;
    final text = days < 0
        ? l.daysLate(-days)
        : days == 0
        ? l.homeDueToday
        : days == 1
        ? l.homeDueTomorrow
        : l.homeDueInDays('$days');
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(color: EkubColors.sunInk, borderRadius: BorderRadius.circular(99)),
      child: Text(
        text,
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w700,
          color: days < 0 ? const Color(0xFFFF9B90) : Colors.white,
        ),
      ),
    );
  }
}

/// Nothing due: a quiet card with a coin that carries a tick.
class _AllClear extends StatelessWidget {
  const _AllClear();

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    return Panel(
      padding: const EdgeInsets.all(Space.s5),
      divided: false,
      children: [
        Row(
          children: [
            Container(
              width: 52,
              height: 52,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: RadialGradient(
                  center: const Alignment(-0.4, -0.5),
                  colors: [Color.lerp(c.gold, Colors.white, 0.4)!, c.gold],
                ),
                boxShadow: [
                  BoxShadow(
                    color: const Color(0xFFB07F00).withValues(alpha: 0.3),
                    blurRadius: 12,
                    offset: const Offset(0, 5),
                  ),
                ],
              ),
              child: const Icon(Icons.check_rounded, color: EkubColors.sunInk, size: 28),
            ),
            const SizedBox(width: Space.s4),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    l.homeAllClear,
                    style: t.titleMedium?.copyWith(fontFamily: wideFont, fontWeight: FontWeight.w800),
                  ),
                  const SizedBox(height: 2),
                  Text(l.nothingToPay, style: t.bodyMedium),
                ],
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _MyEkubs extends ConsumerWidget {
  const _MyEkubs();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    return Section(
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
        data: (p) => _Passes(p.data.take(8).toList()),
      ),
    );
  }
}

/// The Ekubs as passes in a row: swipe through them; the ones to the side turn away on a curve.
/// Tap opens one; a long press shows its code to share.
class _Passes extends StatefulWidget {
  const _Passes(this.items);

  final List<GroupListItem> items;

  @override
  State<_Passes> createState() => _PassesState();
}

class _PassesState extends State<_Passes> {
  final _pages = PageController(viewportFraction: 0.9);
  double _page = 0;

  @override
  void initState() {
    super.initState();
    _pages.addListener(() => setState(() => _page = _pages.page ?? 0));
  }

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final items = widget.items;
    final motion = Motion.on(context);
    return Column(
      children: [
        SizedBox(
          height: 204,
          child: PageView.builder(
            controller: _pages,
            clipBehavior: Clip.none,
            padEnds: false,
            itemCount: items.length,
            onPageChanged: (_) => HapticFeedback.selectionClick(),
            itemBuilder: (context, i) {
              final pass = Padding(
                padding: const EdgeInsets.only(right: Space.s3, bottom: Space.s2),
                child: EnterUp(index: i, child: EkubPass(items[i])),
              );
              if (!motion) return pass;
              final d = (i - _page).clamp(-1.0, 1.0);
              return Opacity(
                opacity: 1 - d.abs() * 0.35,
                child: Transform(
                  alignment: d < 0 ? Alignment.centerRight : Alignment.centerLeft,
                  transform: Matrix4.identity()
                    ..setEntry(3, 2, 0.0012)
                    ..rotateY(d * -0.42)
                    ..scaleByDouble(1 - d.abs() * 0.08, 1 - d.abs() * 0.08, 1.0, 1.0),
                  child: pass,
                ),
              );
            },
          ),
        ),
        if (items.length > 1) ...[const SizedBox(height: Space.s2), _Segments(count: items.length, page: _page)],
      ],
    );
  }
}

class _Segments extends StatelessWidget {
  const _Segments({required this.count, required this.page});

  final int count;
  final double page;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return ExcludeSemantics(
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          for (var i = 0; i < count; i++)
            Builder(
              builder: (context) {
                final near = (1 - (i - page).abs()).clamp(0.0, 1.0);
                return Container(
                  width: 8 + 18 * near,
                  height: 4,
                  margin: const EdgeInsets.symmetric(horizontal: 3),
                  decoration: BoxDecoration(
                    color: Color.lerp(c.lineStrong, c.gold, near),
                    borderRadius: BorderRadius.circular(2),
                  ),
                );
              },
            ),
        ],
      ),
    );
  }
}

/// The things people do most, as coins.
class _Quick extends StatelessWidget {
  const _Quick();

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    return Padding(
      padding: const EdgeInsets.fromLTRB(Space.s4, Space.s6, Space.s4, 0),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: CoinButton(
              glyph: Glyph.pay,
              label: l.contributionsTitle,
              primary: true,
              onTap: () => context.push('/contributions'),
            ),
          ),
          Expanded(
            child: CoinButton(glyph: Glyph.discover, label: l.discoverTitle, onTap: () => context.push('/discover')),
          ),
          Expanded(
            child: CoinButton(glyph: Glyph.code, label: l.joinShort, onTap: () => context.push('/join')),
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
    final t = Theme.of(context).textTheme;
    final state = roundState(o);
    final day = (state == RoundState.paid ? o.settledAt : null) ?? o.dueAt;
    final local = day.toLocal();
    final (leafFg, leafBg) = switch (state) {
      RoundState.due => (EkubColors.sunInk, c.gold),
      RoundState.late || RoundState.refused => (c.bad, c.badSoft),
      _ => (c.ink, c.sunken),
    };
    final when = state == RoundState.paid
        ? formatDate(day, locale)
        : '${state == RoundState.late ? l.roundWasDue : l.roundPayBy} ${formatDate(o.dueAt, locale)}';
    return ListRow(
      leading: Container(
        width: 44,
        height: 46,
        alignment: Alignment.center,
        decoration: BoxDecoration(color: leafBg, borderRadius: BorderRadius.circular(Radii.md)),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              '${local.day}',
              style: t.titleMedium?.copyWith(color: leafFg, fontWeight: FontWeight.w800, height: 1),
            ),
            Text(
              locale == 'om'
                  ? formatDate(local, 'om').split(' ')[1].substring(0, 3)
                  : DateFormat.MMM(locale).format(local),
              style: t.labelSmall?.copyWith(color: leafFg.withValues(alpha: 0.75), height: 1.2),
            ),
          ],
        ),
      ),
      title: Text(o.group.name),
      subtitle: Text(
        '${l.roundNumber('${o.roundNumber}')} · $when',
        style: state == RoundState.late ? TextStyle(color: c.bad) : null,
      ),
      trailing: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [MoneyText(o.totalDue), const SizedBox(height: 4), RoundTag(state, small: true)],
      ),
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
