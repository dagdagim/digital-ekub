import 'package:api_client/api_client.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../core/auth/device.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../data.dart';
import '../home/home_screen.dart';

/// One Ekub: its state, rounds, my payments, payouts, members, announcements and rules. The
/// buttons come from `allowedActions` (the API decides what is possible, docs/07).
class EkubScreen extends ConsumerWidget {
  const EkubScreen({super.key, required this.id});

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final group = ref.watch(ekubProvider(id));
    return DefaultTabController(
      length: 5,
      child: Scaffold(
        appBar: AppBar(title: Text(group.value?.name ?? '')),
        // The pot scrolls away; the tabs stay, so long lists get the whole screen.
        body: NestedScrollView(
          headerSliverBuilder: (context, _) => [
            const SliverToBoxAdapter(child: OfflineBanner()),
            SliverToBoxAdapter(
              child: AsyncBody(value: group, onRetry: () => ref.invalidate(ekubProvider(id)), data: (g) => _Header(g)),
            ),
            SliverPersistentHeader(
              pinned: true,
              delegate: _PinnedTabs(
                color: context.colors.canvas,
                tabs: TabBar(
                  isScrollable: true,
                  tabs: [
                    Tab(text: l.rounds),
                    Tab(text: l.payments),
                    Tab(text: l.members),
                    Tab(text: l.announcements),
                    Tab(text: l.rules),
                  ],
                ),
              ),
            ),
          ],
          body: TabBarView(children: [_Rounds(id), _Payments(id), _Members(id), _Announcements(id), _Rules(group)]),
        ),
      ),
    );
  }
}

class _PinnedTabs extends SliverPersistentHeaderDelegate {
  const _PinnedTabs({required this.tabs, required this.color});

  final TabBar tabs;
  final Color color;

  @override
  double get minExtent => tabs.preferredSize.height;
  @override
  double get maxExtent => tabs.preferredSize.height;

  @override
  Widget build(BuildContext context, double shrinkOffset, bool overlapsContent) => Material(color: color, child: tabs);

  @override
  bool shouldRebuild(_PinnedTabs old) => old.tabs != tabs || old.color != color;
}

/// Where an Ekub stands, from its rounds: how many are paid out and which one is in progress.
({int done, int? current}) _progress(List<RoundResponse> rounds) {
  final done = rounds.where((r) => r.status == 'COMPLETED').length;
  final open = rounds.where((r) => !const {'SCHEDULED', 'COMPLETED', 'CANCELLED'}.contains(r.status)).firstOrNull;
  return (done: done, current: open?.roundNumber.toInt());
}

class _Header extends ConsumerWidget {
  const _Header(this.g);

  final GroupResponse g;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final actions = g.allowedActions.toSet();
    final position = g.myMembership?.position;
    final t = Theme.of(context).textTheme;
    const ink = EkubColors.sunInk;
    final rounds = ref.watch(roundsProvider(g.id)).value ?? const <RoundResponse>[];
    final total = rounds.isNotEmpty ? rounds.length : g.rules.numberOfRounds.toInt();
    final (:done, :current) = _progress(rounds);
    final where = current == null ? l.trackRounds('$total') : l.trackNow('$current', '$total');
    final mine = position == null ? null : l.trackMine('$position');
    return Padding(
      padding: const EdgeInsets.fromLTRB(Space.s4, Space.s1, Space.s4, Space.s3),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            spacing: Space.s2,
            runSpacing: Space.s1,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Semantics(label: l.statusLabel, child: StatusChip(g.status)),
              Text('${l.organizedBy(g.organizer.displayName)} · ${l.membersCount(g.memberCount)}', style: t.bodySmall),
            ],
          ),
          const SizedBox(height: Space.s3),
          SunPanel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(l.payoutPerRound, style: t.titleSmall?.copyWith(color: ink)),
                const SizedBox(height: Space.s1),
                FittedBox(
                  fit: BoxFit.scaleDown,
                  alignment: Alignment.centerLeft,
                  child: MoneyText(g.payoutPerRound, size: MoneySize.xl, color: ink),
                ),
                if (total > 0) ...[
                  const SizedBox(height: Space.s4),
                  RoundTrack(
                    total: total,
                    done: done,
                    current: current,
                    mine: position?.toInt(),
                    label: [where, ?mine].join('. '),
                  ),
                  const SizedBox(height: Space.s2),
                  Text([where, ?mine].join(' · '), style: t.bodySmall?.copyWith(color: ink)),
                ],
              ],
            ),
          ),
          const SizedBox(height: Space.s3),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              if (actions.contains('CONFIRM_MEMBERSHIP'))
                FilledButton(onPressed: () => _confirm(context, ref), child: Text(l.actionConfirm)),
              if (actions.contains('INVITE'))
                OutlinedButton(onPressed: () => _invite(context, ref), child: Text(l.actionInvite)),
              if (actions.contains('SUBMIT'))
                OutlinedButton(
                  onPressed: () => _refreshAfter(context, ref, () => ref.read(apiProvider).ekubs.submit(id: g.id)),
                  child: Text(l.actionSubmit),
                ),
              if (actions.contains('ACTIVATE'))
                FilledButton(
                  onPressed: () => _refreshAfter(
                    context,
                    ref,
                    () => ref.read(commandsProvider).run('Ekubs_activate', {
                      'id': g.id,
                      'etag': g.etag,
                    }, (key) => ref.read(apiProvider).ekubs.activate(id: g.id, idempotencyKey: key)),
                  ),
                  child: Text(l.actionActivate),
                ),
              if (actions.contains('POST_ANNOUNCEMENT'))
                OutlinedButton(onPressed: () => _announce(context, ref), child: Text(l.actionPostAnnouncement)),
              if (actions.contains('EXIT')) TextButton(onPressed: () => _exit(context, ref), child: Text(l.actionExit)),
            ],
          ),
          if (g.access == 'ORGANIZER' || g.myMembership?.role == 'ORGANIZER')
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(l.moreOnWeb, style: t.bodySmall),
            ),
        ],
      ),
    );
  }

  Future<void> _refreshAfter(BuildContext context, WidgetRef ref, Future<Object?> Function() action) async {
    final ok = await runCommand(context, action);
    if (ok) {
      ref
        ..invalidate(ekubProvider(g.id))
        ..invalidate(myEkubsProvider);
    }
  }

  Future<void> _confirm(BuildContext context, WidgetRef ref) async {
    final l = context.l10n;
    final hash = _agreementHash(g.rules);
    if (hash == null) return;
    final yes = await _ask(context, l.actionConfirm, l.confirmMembershipHint);
    if (!yes || !context.mounted) return;
    await _refreshAfter(
      context,
      ref,
      () => ref
          .read(apiProvider)
          .ekubMembers
          .confirm(
            id: g.id,
            body: ConfirmMembershipDto(agreementHash: hash),
          ),
    );
  }

  Future<void> _exit(BuildContext context, WidgetRef ref) async {
    final l = context.l10n;
    final yes = await _ask(context, l.actionExit, l.exitHint);
    if (!yes || !context.mounted) return;
    await _refreshAfter(
      context,
      ref,
      () => ref.read(commandsProvider).run('EkubMembers_exit', {
        'id': g.id,
      }, (key) => ref.read(apiProvider).ekubMembers.exit(id: g.id, idempotencyKey: key)),
    );
  }

  Future<void> _invite(BuildContext context, WidgetRef ref) async {
    final l = context.l10n;
    final body = CreateInvitationDto(channel: 'CODE', maxUses: 1, expiresInHours: 72);
    CreatedInvitationResponse? created;
    final ok = await runCommand(context, () async {
      // A fresh key per tap: each tap is meant to make a new invitation.
      created = await ref.read(apiProvider).ekubMembers.invite(id: g.id, body: body, idempotencyKey: newUuid());
    });
    final share = created?.code ?? created?.link;
    if (!ok || share == null || !context.mounted) return;
    await showDialog<void>(
      context: context,
      builder: (c) => AlertDialog(
        content: SelectableText(l.invitationCreated(share)),
        actions: [
          TextButton(
            onPressed: () => Clipboard.setData(ClipboardData(text: share)),
            child: const Icon(Icons.copy),
          ),
          TextButton(onPressed: () => Navigator.of(c).pop(), child: Text(l.close)),
        ],
      ),
    );
  }

  Future<void> _announce(BuildContext context, WidgetRef ref) async {
    final l = context.l10n;
    final title = TextEditingController();
    final body = TextEditingController();
    final send = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(l.actionPostAnnouncement),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: title,
              decoration: InputDecoration(labelText: l.announcementTitle),
              maxLength: 120,
            ),
            TextField(
              controller: body,
              decoration: InputDecoration(labelText: l.announcementBody),
              maxLines: 4,
              maxLength: 2000,
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(c).pop(false), child: Text(l.cancel)),
          FilledButton(onPressed: () => Navigator.of(c).pop(true), child: Text(l.send)),
        ],
      ),
    );
    final dto = AnnouncementDto(title: title.text.trim(), body: body.text.trim());
    title.dispose();
    body.dispose();
    if (send != true || dto.title.isEmpty || dto.body.isEmpty || !context.mounted) return;
    final ok = await runCommand(context, () => ref.read(apiProvider).ekubMembers.postAnnouncement(id: g.id, body: dto));
    if (ok) ref.invalidate(announcementsProvider(g.id));
  }
}

/// The hash the customer agrees to, from the rules' agreement block.
String? _agreementHash(RulesResponse? rules) {
  final agreement = rules?.agreement;
  if (agreement is Map && agreement['hash'] is String) return agreement['hash'] as String;
  return null;
}

Future<bool> _ask(BuildContext context, String title, String body) async {
  final l = context.l10n;
  final yes = await showDialog<bool>(
    context: context,
    builder: (c) => AlertDialog(
      title: Text(title),
      content: Text(body),
      actions: [
        TextButton(onPressed: () => Navigator.of(c).pop(false), child: Text(l.cancel)),
        FilledButton(onPressed: () => Navigator.of(c).pop(true), child: Text(l.confirm)),
      ],
    ),
  );
  return yes ?? false;
}

/// A tab's scrolling body with the page's side padding.
class _Tab extends StatelessWidget {
  const _Tab({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) =>
      SingleChildScrollView(padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, Space.s8), child: child);
}

class _Rounds extends ConsumerWidget {
  const _Rounds(this.id);

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final c = context.colors;
    final locale = Localizations.localeOf(context).languageCode;
    final current = _progress(ref.watch(roundsProvider(id)).value ?? const []).current;
    return _Tab(
      child: AsyncBody(
        value: ref.watch(roundsProvider(id)),
        onRetry: () => ref.invalidate(roundsProvider(id)),
        isEmpty: (r) => r.isEmpty,
        data: (rounds) => Panel(
          children: [
            for (final r in rounds)
              ListRow(
                leading: Container(
                  width: 40,
                  height: 40,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: r.status == 'COMPLETED'
                        ? c.ink
                        : r.roundNumber.toInt() == current
                        ? c.gold
                        : c.sunken,
                    borderRadius: BorderRadius.circular(Radii.md),
                  ),
                  child: r.status == 'COMPLETED'
                      ? Icon(Icons.check, size: 20, color: c.canvas)
                      : Text(
                          '${r.roundNumber}',
                          style: Theme.of(context).textTheme.titleSmall
                              ?.copyWith(color: r.roundNumber.toInt() == current ? EkubColors.sunInk : null),
                        ),
                ),
                title: Text(l.roundNumber('${r.roundNumber}')),
                subtitle: Text(
                  [
                    '${l.dueAt}: ${formatDate(r.contributionDeadline, locale)}',
                    if (r.recipient != null) '${l.recipient}: ${r.recipient!.displayName}',
                  ].join('\n'),
                ),
                below: StatusChip(r.status),
                trailing: Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    MoneyText(r.collected, size: MoneySize.sm),
                    Text('/ ${formatMoney(r.expectedPool, locale)}', style: Theme.of(context).textTheme.bodySmall),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _Payments extends ConsumerWidget {
  const _Payments(this.id);

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final locale = Localizations.localeOf(context).languageCode;
    return _Tab(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AsyncBody(
            value: ref.watch(myGroupContributionsProvider(id)),
            onRetry: () => ref.invalidate(myGroupContributionsProvider(id)),
            isEmpty: (p) => p.data.isEmpty,
            data: (p) => Panel(children: [for (final o in p.data) ObligationTile(o)]),
          ),
          AsyncBody(
            value: ref.watch(groupPayoutsProvider(id)),
            onRetry: () => ref.invalidate(groupPayoutsProvider(id)),
            data: (payouts) => payouts.isEmpty
                ? const SizedBox.shrink()
                : Padding(
                    padding: const EdgeInsets.only(top: Space.s4),
                    child: Panel(
                      children: [
                        for (final p in payouts)
                          ListRow(
                            leading: const LeadIcon(Icons.account_balance_wallet_outlined),
                            title: Text(l.payoutTitle('${p.roundNumber}')),
                            subtitle: Text(
                              '${p.recipient.displayName} · ${humanize(p.status)} · ${formatDate(p.createdAt, locale)}',
                            ),
                            trailing: MoneyText(p.amount),
                            onTap: () => context.push('/payouts/${p.id}'),
                          ),
                      ],
                    ),
                  ),
          ),
        ],
      ),
    );
  }
}

class _Members extends ConsumerWidget {
  const _Members(this.id);

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    return _Tab(
      child: AsyncBody(
        value: ref.watch(membersProvider(id)),
        onRetry: () => ref.invalidate(membersProvider(id)),
        isEmpty: (m) => m.isEmpty,
        data: (members) => Panel(
          children: [
            for (final m in members)
              ListRow(
                leading: Avatar(m.displayName),
                title: Text(m.displayName),
                subtitle: Text('${humanize(m.role)} · ${humanize(m.status)} · ${humanize(m.standing)}'),
                trailing: m.position == null
                    ? null
                    : Container(
                        padding: const EdgeInsets.symmetric(horizontal: Space.s2, vertical: 2),
                        decoration: BoxDecoration(
                          border: Border.all(color: c.lineStrong),
                          borderRadius: BorderRadius.circular(99),
                        ),
                        child: Text('#${m.position}', style: Theme.of(context).textTheme.labelMedium),
                      ),
              ),
          ],
        ),
      ),
    );
  }
}

class _Announcements extends ConsumerWidget {
  const _Announcements(this.id);

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final locale = Localizations.localeOf(context).languageCode;
    final t = Theme.of(context).textTheme;
    return _Tab(
      child: AsyncBody(
        value: ref.watch(announcementsProvider(id)),
        onRetry: () => ref.invalidate(announcementsProvider(id)),
        isEmpty: (p) => p.data.isEmpty,
        empty: EmptyState(icon: Icons.campaign_outlined, text: context.l10n.emptyList),
        data: (p) => Panel(
          children: [
            for (final a in p.data)
              Padding(
                padding: const EdgeInsets.all(Space.s4),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(a.title, style: t.titleSmall),
                    const SizedBox(height: Space.s1),
                    Text(a.body, style: t.bodyMedium),
                    const SizedBox(height: Space.s2),
                    Text(formatDateTime(a.publishedAt, locale), style: t.bodySmall),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _Rules extends StatelessWidget {
  const _Rules(this.group);

  final AsyncValue<GroupResponse> group;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final locale = Localizations.localeOf(context).languageCode;
    final r = group.value?.rules;
    if (r == null) return const SizedBox.shrink();
    return _Tab(
      child: Panel(
        padding: const EdgeInsets.symmetric(horizontal: Space.s4, vertical: Space.s2),
        divided: false,
        children: [
          Facts([
            (l.amountDue, formatMoney(r.contribution, locale)),
            (l.ruleFrequency, humanize(r.frequency)),
            (l.ruleMaxMembers, '${r.maxMembers}'),
            (l.rounds, '${r.numberOfRounds}'),
            (l.ruleStart, r.startDate),
            (l.ruleGrace, l.ruleGraceHours('${r.gracePeriodHours}')),
            (l.rulePayoutOrder, humanize(r.payoutAllocationMethod)),
            (l.ruleCollector, humanize(r.contributionCollector)),
            (l.ruleShortfall, humanize(r.shortfallPolicy)),
            (l.ruleMinKyc, humanize(r.minKycLevel)),
          ]),
        ],
      ),
    );
  }
}
