import 'package:api_client/api_client.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../../shared/words.dart';
import '../data.dart';
import '../discover/discover_screen.dart' show RulesPanel;
import '../disputes/disputes_screen.dart' show OpenDisputeSheet;
import '../home/home_screen.dart';
import 'ekub_actions.dart';
import 'goal_panel.dart';
import 'sign_screen.dart' show SignedCopies, signaturesProvider;
import 'turns.dart';

/// One Ekub: its state, rounds, my payments, payouts, members, announcements and rules. The
/// buttons come from `allowedActions` (the API decides what is possible, docs/07).
class EkubScreen extends ConsumerWidget {
  const EkubScreen({super.key, required this.id});

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final group = ref.watch(ekubProvider(id));
    final g = group.value;
    return ScreenGuide(
      id: 'ekub',
      ready: group.hasValue,
      steps: (l) => [
        GuideStep(l.guideEkubPotTitle, l.guideEkubPotBody, target: 'pot'),
        GuideStep(l.guideEkubActionsTitle, l.guideEkubActionsBody, target: 'actions'),
        GuideStep(l.guideEkubTabsTitle, l.guideEkubTabsBody, target: 'tabs'),
        GuideStep(l.guideEkubMoreTitle, l.guideEkubMoreBody, target: 'more'),
      ],
      child: DefaultTabController(
        length: 5,
        child: Scaffold(
          appBar: AppBar(
            title: Text(g?.name ?? ''),
            actions: [
              const GuideButton(),
              if (g != null && g.access == 'MEMBER')
                IconButton(
                  key: const Key('ekub.chat'),
                  tooltip: l.chatTitle,
                  onPressed: () => context.push('/ekubs/${g.id}/chat'),
                  icon: Badge(
                    isLabelVisible: (g.chatUnread ?? 0) > 0,
                    label: Text((g.chatUnread ?? 0) > 99 ? '99+' : '${g.chatUnread}'),
                    backgroundColor: context.colors.gold,
                    textColor: EkubColors.sunInk,
                    child: const Icon(Icons.forum_outlined),
                  ),
                ),
              if (g != null) GuideTarget(id: 'more', child: _MoreMenu(g)),
            ],
          ),
          // The pot scrolls away; the tabs stay, so long lists get the whole screen.
          body: NestedScrollView(
            headerSliverBuilder: (context, _) => [
              const SliverToBoxAdapter(child: OfflineBanner()),
              SliverToBoxAdapter(
                child: AsyncBody(
                  value: group,
                  onRetry: () => ref.invalidate(ekubProvider(id)),
                  data: (g) => Column(children: [_Header(g), GoalPanel(g)]),
                ),
              ),
              SliverPersistentHeader(
                pinned: true,
                delegate: _PinnedTabs(
                  color: context.colors.canvas,
                  tabs: TabBar(
                    isScrollable: true,
                    tabAlignment: TabAlignment.start,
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
            body: GuideTarget(
              id: 'tabs',
              child: TabBarView(children: [_Rounds(id), _Payments(id), _Members(id), _Announcements(id), _Rules(id)]),
            ),
          ),
        ),
      ),
    );
  }
}

/// Everything that is not a next step: editing, the order, announcements, rule changes, leaving,
/// cancelling, reporting a problem and the organiser's reports.
class _MoreMenu extends ConsumerWidget {
  const _MoreMenu(this.g);

  final GroupResponse g;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final a = g.allowedActions.toSet();
    final organizer = g.myMembership?.role == 'ORGANIZER';
    final items = <(String, IconData, String, bool)>[
      if (a.contains('EDIT_DETAILS') || a.contains('EDIT_RULES')) ('edit', Icons.edit_outlined, l.actionEdit, false),
      if (a.contains('ASSIGN_POSITIONS')) ('positions', Icons.format_list_numbered, l.actionPositions, false),
      if (a.contains('POST_ANNOUNCEMENT')) ('announce', Icons.campaign_outlined, l.actionPostAnnouncement, false),
      if (a.contains('PROPOSE_RULE_CHANGE')) ('propose', Icons.rule, l.actionProposeRule, false),
      if (organizer) ('reports', Icons.insights_outlined, l.organizerTools, false),
      if (organizer && g.visibility == 'PUBLIC' && const {'RECRUITING', 'READY', 'ACTIVE'}.contains(g.status))
        ('featured', Icons.campaign_outlined, l.featuredMenu, false),
      ('dispute', Icons.report_outlined, l.reportProblem, false),
      if (a.contains('EXIT')) ('exit', Icons.logout, l.actionExit, true),
      if (a.contains('CANCEL')) ('cancel', Icons.cancel_outlined, l.actionCancel, true),
    ];
    return PopupMenuButton<String>(
      key: const Key('ekub.more'),
      tooltip: l.more,
      icon: const Icon(Icons.more_vert),
      onSelected: (v) => switch (v) {
        'edit' => context.push('/ekubs/${g.id}/edit'),
        'positions' => assignPositions(context, ref, g),
        'announce' => postAnnouncement(context, ref, g),
        'propose' => proposeRuleChange(context, ref, g),
        'reports' => context.push('/organizer/${g.id}'),
        'featured' => context.push('/ekubs/${g.id}/featured'),
        'dispute' => showModalBottomSheet<String>(
          context: context,
          isScrollControlled: true,
          showDragHandle: true,
          builder: (_) => OpenDisputeSheet(groupId: g.id),
        ),
        'exit' => leaveEkub(context, ref, g),
        'cancel' => cancelEkub(context, ref, g),
        _ => null,
      },
      itemBuilder: (_) => [
        for (final (key, icon, label, danger) in items)
          PopupMenuItem(
            value: key,
            child: Row(
              children: [
                Icon(icon, size: 20, color: danger ? context.colors.bad : null),
                const SizedBox(width: Space.s3),
                Text(label, style: danger ? TextStyle(color: context.colors.bad) : null),
              ],
            ),
          ),
      ],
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
    // Signed before and asked again: the same rules → only their place moved (a plain confirm
    // keeps the signature); older rules → the rules changed, so they sign again.
    final mySignatures = actions.contains('CONFIRM')
        ? (ref.watch(signaturesProvider(g.id)).value ?? const <AgreementSignatureResponse>[])
              .where((s) => s.membershipId == g.myMembership?.id)
              .toList()
        : const <AgreementSignatureResponse>[];
    final hash = g.rules.agreement is Map ? (g.rules.agreement as Map)['hash'] : null;
    final signedThese = mySignatures.any((s) => s.agreementHash == hash);
    final signedOlder = !signedThese && mySignatures.isNotEmpty;
    final next = <Widget>[
      if (actions.contains('CONFIRM'))
        FilledButton.icon(
          key: const Key('ekub.confirm'),
          onPressed: () => confirmMembership(context, ref, g),
          icon: const Icon(Icons.how_to_reg_outlined, size: 18),
          label: Text(l.actionConfirm),
        ),
      if (actions.contains('CONFIRM') && !signedThese)
        TextButton(key: const Key('ekub.sign'), onPressed: () => signAgreement(context, g), child: Text(l.signInstead)),
      if (actions.contains('ACTIVATE'))
        FilledButton.icon(
          key: const Key('ekub.activate'),
          onPressed: () => activateEkub(context, ref, g),
          icon: const Icon(Icons.play_arrow_rounded, size: 18),
          label: Text(l.actionActivate),
        ),
      if (actions.contains('SUBMIT'))
        FilledButton.tonalIcon(
          key: const Key('ekub.submit'),
          onPressed: () => submitEkub(context, ref, g),
          icon: const Icon(Icons.lock_open_outlined, size: 18),
          label: Text(g.visibility == 'PRIVATE' ? l.actionOpen : l.actionSubmit),
        ),
      if (actions.contains('INVITE'))
        OutlinedButton.icon(
          key: const Key('ekub.invite'),
          onPressed: () => inviteMembers(context, ref, g),
          icon: const Icon(Icons.person_add_alt_outlined, size: 18),
          label: Text(l.actionInvite),
        ),
    ];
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
          GuideTarget(
            id: 'pot',
            child: SunPanel(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (total >= 3) ...[
                    // The Ekub itself: its members on a ring, the pot in the middle, the turn lifted.
                    EkubOrbit(
                      members: total,
                      current: (current ?? done + 1) - 1,
                      mine: position == null ? null : position.toInt() - 1,
                      ground: context.colors.gold,
                      height: 118,
                      semanticLabel: where,
                    ),
                    const SizedBox(height: Space.s2),
                  ],
                  Text(
                    l.payoutPerRound,
                    style: t.labelLarge?.copyWith(color: ink, fontWeight: FontWeight.w800),
                  ),
                  const SizedBox(height: Space.s1),
                  FittedBox(
                    fit: BoxFit.scaleDown,
                    alignment: Alignment.centerLeft,
                    child: RollingMoney(g.payoutPerRound, color: ink, fontSize: 42),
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
          ),
          const SizedBox(height: Space.s3),
          if (g.myMembership?.status == 'PENDING_CONFIRMATION' && actions.contains('CONFIRM'))
            Padding(
              padding: const EdgeInsets.only(bottom: Space.s3),
              child: NoticeBox(
                text: signedThese
                    ? l.placeMovedConfirm
                    : signedOlder
                    ? l.rulesChangedSignAgain
                    : l.confirmNeeded,
                tone: signedThese ? NoticeTone.info : NoticeTone.warn,
              ),
            ),
          GuideTarget(
            id: 'actions',
            child: next.isEmpty
                ? const SizedBox(width: double.infinity)
                : Wrap(spacing: Space.s2, runSpacing: Space.s2, children: next),
          ),
        ],
      ),
    );
  }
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
    final g = ref.watch(ekubProvider(id)).value;
    return _Tab(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (g != null && g.rules.payoutAllocationMethod == 'RANDOM_DRAW') DrawPanel(g),
          AsyncBody(
            value: ref.watch(roundsProvider(id)),
            onRetry: () => ref.invalidate(roundsProvider(id)),
            isEmpty: (r) => r.isEmpty,
            empty: EmptyState(icon: Icons.donut_large_outlined, text: l.roundsNone, body: l.roundsNoneBody),
            data: (rounds) => Panel(
              children: [
                for (final r in rounds)
                  ListRow(
                    onTap: () => context.push('/ekubs/$id/rounds/${r.id}'),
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
                    title: Text(r.recipient?.displayName ?? l.roundNumber('${r.roundNumber}')),
                    subtitle: Text(
                      [
                        '${l.dueAt}: ${formatDate(r.contributionDeadline, locale)}',
                        if (r.status != 'SCHEDULED' && stateLine(l, r.states).isNotEmpty) stateLine(l, r.states),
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
        ],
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
          Text(l.myPayments, style: Theme.of(context).textTheme.titleSmall),
          const SizedBox(height: Space.s2),
          AsyncBody(
            value: ref.watch(myGroupContributionsProvider(id)),
            onRetry: () => ref.invalidate(myGroupContributionsProvider(id)),
            isEmpty: (p) => p.data.isEmpty,
            empty: Panel(
              children: [EmptyState(icon: Icons.payments_outlined, text: l.paymentsNone)],
            ),
            data: (p) => Panel(children: [for (final o in p.data) ObligationTile(o)]),
          ),
          AsyncBody(
            value: ref.watch(groupPayoutsProvider(id)),
            onRetry: () => ref.invalidate(groupPayoutsProvider(id)),
            data: (payouts) => payouts.isEmpty
                ? const SizedBox.shrink()
                : Padding(
                    padding: const EdgeInsets.only(top: Space.s5),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text(l.payoutsTitle, style: Theme.of(context).textTheme.titleSmall),
                        const SizedBox(height: Space.s2),
                        Panel(
                          children: [
                            for (final p in payouts)
                              ListRow(
                                leading: const LeadIcon(Icons.account_balance_wallet_outlined),
                                title: Text('${l.roundNumber('${p.roundNumber}')} · ${p.recipient.displayName}'),
                                subtitle: Text(formatDate(p.createdAt, locale)),
                                below: StatusChip(p.status),
                                trailing: MoneyText(p.amount),
                                onTap: () => context.push('/payouts/${p.id}'),
                              ),
                          ],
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
    final l = context.l10n;
    final c = context.colors;
    final g = ref.watch(ekubProvider(id)).value;
    final a = g?.allowedActions.toSet() ?? const <String>{};
    final manager = const {'ORGANIZER', 'GROUP_ADMIN'}.contains(g?.myMembership?.role);
    return _Tab(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (a.contains('REVIEW_APPLICATIONS')) _Requests(id),
          if (manager && g != null && const {'DRAFT', 'RECRUITING', 'READY'}.contains(g.status)) _Invitations(g),
          if (g != null) SwapsPanel(g),
          AsyncBody(
            value: ref.watch(membersProvider(id)),
            onRetry: () => ref.invalidate(membersProvider(id)),
            isEmpty: (m) => m.isEmpty,
            data: (members) => Panel(
              children: [
                for (final m in members)
                  ListRow(
                    leading: Avatar(m.displayName),
                    title: Text(m.displayName),
                    subtitle: Text(
                      [
                        roleName(l, m.role),
                        if (m.status == 'PENDING_CONFIRMATION') l.memberNotConfirmed,
                        if (m.standing != 'GOOD' && m.standing.isNotEmpty) humanize(m.standing),
                        ?m.phoneMasked,
                      ].join(' · '),
                    ),
                    below: TrustChip(m.trust),
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (m.position != null)
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: Space.s2, vertical: 2),
                            decoration: BoxDecoration(
                              border: Border.all(color: c.lineStrong),
                              borderRadius: BorderRadius.circular(99),
                            ),
                            child: Text('#${m.position}', style: Theme.of(context).textTheme.labelMedium),
                          ),
                        if (g != null &&
                            m.role != 'ORGANIZER' &&
                            (a.contains('CHANGE_ROLES') || a.contains('REMOVE_MEMBER')))
                          PopupMenuButton<String>(
                            tooltip: l.more,
                            onSelected: (v) =>
                                v == 'role' ? changeRole(context, ref, g, m) : removeMember(context, ref, g, m),
                            itemBuilder: (_) => [
                              if (a.contains('CHANGE_ROLES'))
                                PopupMenuItem(
                                  value: 'role',
                                  child: Text(m.role == 'GROUP_ADMIN' ? l.makeMember : l.makeAdmin),
                                ),
                              if (a.contains('REMOVE_MEMBER'))
                                PopupMenuItem(
                                  value: 'remove',
                                  child: Text(l.removeMember, style: TextStyle(color: c.bad)),
                                ),
                            ],
                          ),
                      ],
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Join requests for a public Ekub, answered by the organiser or a group admin.
class _Requests extends ConsumerWidget {
  const _Requests(this.id);

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final value = ref.watch(groupApplicationsProvider(id));
    final rows = (value.value?.data ?? const <GroupApplicationItem>[])
        .where((r) => const {'SUBMITTED', 'UNDER_REVIEW', 'WAITLISTED'}.contains(r.status))
        .toList();
    return Padding(
      padding: const EdgeInsets.only(bottom: Space.s5),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(l.joinRequests, style: t.titleSmall),
          const SizedBox(height: Space.s2),
          if (rows.isEmpty)
            Text(value.isLoading ? '…' : l.joinRequestsNone, style: t.bodySmall)
          else
            Panel(
              children: [
                for (final r in rows)
                  Padding(
                    padding: const EdgeInsets.all(Space.s4),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Row(
                          children: [
                            Avatar(r.applicant.displayName),
                            const SizedBox(width: Space.s3),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(r.applicant.displayName, style: t.titleSmall),
                                  Text(
                                    '${levelName(l, r.applicant.kycLevel)} · ${l.ekubsFinished(r.applicant.groupsCompleted.toInt())}',
                                    style: t.bodySmall,
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        if (r.message != null) ...[
                          const SizedBox(height: Space.s2),
                          Text('“${r.message}”', style: t.bodyMedium),
                        ],
                        const SizedBox(height: Space.s3),
                        Row(
                          children: [
                            Expanded(
                              child: OutlinedButton(
                                onPressed: () => decideApplication(context, ref, id, r, approve: false),
                                child: Text(l.decline),
                              ),
                            ),
                            const SizedBox(width: Space.s2),
                            Expanded(
                              child: FilledButton(
                                onPressed: () => decideApplication(context, ref, id, r, approve: true),
                                child: Text(l.accept),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
              ],
            ),
        ],
      ),
    );
  }
}

/// Invitations sent for this Ekub: the code to share again, uses, and withdrawing one.
class _Invitations extends ConsumerWidget {
  const _Invitations(this.g);

  final GroupResponse g;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    final rows = (ref.watch(invitationsProvider(g.id)).value ?? const <InvitationResponse>[])
        .where((i) => i.status == 'PENDING')
        .toList();
    if (rows.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: Space.s5),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(l.invitationsOpen, style: t.titleSmall),
          const SizedBox(height: Space.s2),
          Panel(
            children: [
              for (final i in rows)
                ListRow(
                  leading: const LeadIcon(Icons.mail_outline),
                  title: Text(i.inviteePhoneMasked ?? l.invitationCodeLabel),
                  subtitle: Text(
                    '${l.invitationUses('${i.useCount}', '${i.maxUses}')} · ${l.expiresOn(formatDate(i.expiresAt, locale))}',
                  ),
                  trailing: TextButton(
                    onPressed: () async {
                      final ok = await runCommand(
                        context,
                        () => ref.read(apiProvider).invitations.revoke(id: i.id),
                        done: l.invitationRevoked,
                      );
                      if (ok) ref.invalidate(invitationsProvider(g.id));
                    },
                    child: Text(l.withdraw),
                  ),
                ),
            ],
          ),
        ],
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
    final l = context.l10n;
    final g = ref.watch(ekubProvider(id)).value;
    return _Tab(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (g != null && g.allowedActions.contains('POST_ANNOUNCEMENT'))
            Padding(
              padding: const EdgeInsets.only(bottom: Space.s3),
              child: OutlinedButton.icon(
                onPressed: () => postAnnouncement(context, ref, g),
                icon: const Icon(Icons.campaign_outlined, size: 18),
                label: Text(l.actionPostAnnouncement),
              ),
            ),
          AsyncBody(
            value: ref.watch(announcementsProvider(id)),
            onRetry: () => ref.invalidate(announcementsProvider(id)),
            isEmpty: (p) => p.data.isEmpty,
            empty: EmptyState(icon: Icons.campaign_outlined, text: l.announcementsNone),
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
        ],
      ),
    );
  }
}

class _Rules extends ConsumerWidget {
  const _Rules(this.id);

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final g = ref.watch(ekubProvider(id)).value;
    if (g == null) return const SizedBox.shrink();
    final changes = ref.watch(ruleChangesProvider(id)).value ?? const <RuleChangeResponse>[];
    return _Tab(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (changes.isNotEmpty) ...[
            Text(l.ruleChanges, style: t.titleSmall),
            const SizedBox(height: Space.s2),
            for (final rc in changes) _RuleChange(g, rc),
            const SizedBox(height: Space.s3),
          ],
          RulesPanel(g.rules),
          const SizedBox(height: Space.s3),
          if (g.myMembership != null) ...[SignedCopies(id), const SizedBox(height: Space.s3)],
          Row(
            children: [
              Text(g.referenceCode, style: t.bodySmall),
              IconButton(
                tooltip: l.copy,
                icon: const Icon(Icons.copy, size: 16),
                onPressed: () => Clipboard.setData(ClipboardData(text: g.referenceCode)),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _RuleChange extends ConsumerWidget {
  const _RuleChange(this.g, this.rc);

  final GroupResponse g;
  final RuleChangeResponse rc;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    final open = rc.status == 'OPEN';
    return Padding(
      padding: const EdgeInsets.only(bottom: Space.s3),
      child: Panel(
        padding: const EdgeInsets.all(Space.s4),
        divided: false,
        children: [
          Row(
            children: [
              Expanded(child: Text(rc.reason, style: t.titleSmall)),
              StatusChip(rc.status),
            ],
          ),
          const SizedBox(height: Space.s2),
          Facts([
            (l.ruleChanged, rc.changedFields.map(humanize).join(', ')),
            if (rc.changedFields.contains('contributionAmount'))
              (l.amountDue, formatMoney(rc.proposedRules.contribution, locale)),
            (l.votes, l.votesTally('${rc.tally.accepted}', '${rc.tally.rejected}', '${rc.tally.eligible}')),
            (l.expiresAt, formatDate(rc.expiresAt, locale)),
            if (rc.myDecision != null) (l.yourVote, rc.myDecision == 'ACCEPT' ? l.accept : l.decline),
          ]),
          if (open && rc.myDecision == null) ...[
            const SizedBox(height: Space.s3),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(onPressed: () => _vote(context, ref, 'REJECT'), child: Text(l.decline)),
                ),
                const SizedBox(width: Space.s2),
                Expanded(
                  child: FilledButton(onPressed: () => _vote(context, ref, 'ACCEPT'), child: Text(l.accept)),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  Future<void> _vote(BuildContext context, WidgetRef ref, String decision) async {
    final agreement = rc.proposedRules.agreement;
    final hash = agreement is Map ? agreement['hash'] : null;
    if (hash is! String) return;
    final body = ConsentDto(decision: decision, agreementHash: hash);
    final ok = await runCommand(
      context,
      () => ref.read(commandsProvider).run('RuleChanges_consent', {
        'id': rc.id,
        'body': body.toJson(),
      }, (key) => ref.read(apiProvider).ruleChanges.consent(id: rc.id, body: body, idempotencyKey: key)),
      done: context.l10n.voteSaved,
    );
    if (ok) {
      ref
        ..invalidate(ruleChangesProvider(g.id))
        ..invalidate(ekubProvider(g.id));
    }
  }
}
