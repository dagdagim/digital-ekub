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
        appBar: AppBar(
          title: Text(group.value?.name ?? ''),
          bottom: TabBar(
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
        body: Column(
          children: [
            const OfflineBanner(),
            AsyncBody(value: group, onRetry: () => ref.invalidate(ekubProvider(id)), data: (g) => _Header(g)),
            Expanded(
              child: TabBarView(
                children: [_Rounds(id), _Payments(id), _Members(id), _Announcements(id), _Rules(group)],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Header extends ConsumerWidget {
  const _Header(this.g);

  final GroupResponse g;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final actions = g.allowedActions.toSet();
    final position = g.myMembership?.position;
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Facts([
            (l.statusLabel, humanize(g.status)),
            (l.organizedBy(g.organizer.displayName), l.membersCount(g.memberCount)),
            (l.payoutPerRound, formatMoney(g.payoutPerRound)),
            if (position != null) (l.myPosition, '$position'),
          ]),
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
              child: Text(l.moreOnWeb, style: Theme.of(context).textTheme.bodySmall),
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

class _Rounds extends ConsumerWidget {
  const _Rounds(this.id);

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final locale = Localizations.localeOf(context).languageCode;
    return SingleChildScrollView(
      child: AsyncBody(
        value: ref.watch(roundsProvider(id)),
        onRetry: () => ref.invalidate(roundsProvider(id)),
        isEmpty: (r) => r.isEmpty,
        data: (rounds) => Column(
          children: [
            for (final r in rounds)
              ListTile(
                title: Text('${l.roundNumber('${r.roundNumber}')} · ${humanize(r.status)}'),
                subtitle: Text(
                  [
                    '${l.dueAt}: ${formatDate(r.contributionDeadline, locale)}',
                    if (r.recipient != null) '${l.recipient}: ${r.recipient!.displayName}',
                  ].join('\n'),
                ),
                trailing: Text(
                  '${formatMoney(r.collected)}\n/ ${formatMoney(r.expectedPool)}',
                  textAlign: TextAlign.end,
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
    return SingleChildScrollView(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      child: Column(
        children: [
          AsyncBody(
            value: ref.watch(myGroupContributionsProvider(id)),
            onRetry: () => ref.invalidate(myGroupContributionsProvider(id)),
            isEmpty: (p) => p.data.isEmpty,
            data: (p) => Column(children: [for (final o in p.data) ObligationTile(o)]),
          ),
          AsyncBody(
            value: ref.watch(groupPayoutsProvider(id)),
            onRetry: () => ref.invalidate(groupPayoutsProvider(id)),
            data: (payouts) => Column(
              children: [
                for (final p in payouts)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(l.payoutTitle('${p.roundNumber}')),
                    subtitle: Text(
                      '${p.recipient.displayName} · ${humanize(p.status)} · ${formatDate(p.createdAt, locale)}',
                    ),
                    trailing: Text(formatMoney(p.amount)),
                    onTap: () => context.push('/payouts/${p.id}'),
                  ),
              ],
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
  Widget build(BuildContext context, WidgetRef ref) => SingleChildScrollView(
    child: AsyncBody(
      value: ref.watch(membersProvider(id)),
      onRetry: () => ref.invalidate(membersProvider(id)),
      isEmpty: (m) => m.isEmpty,
      data: (members) => Column(
        children: [
          for (final m in members)
            ListTile(
              leading: CircleAvatar(child: Text(m.position == null ? '–' : '${m.position}')),
              title: Text(m.displayName),
              subtitle: Text('${humanize(m.role)} · ${humanize(m.status)} · ${humanize(m.standing)}'),
            ),
        ],
      ),
    ),
  );
}

class _Announcements extends ConsumerWidget {
  const _Announcements(this.id);

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final locale = Localizations.localeOf(context).languageCode;
    return SingleChildScrollView(
      child: AsyncBody(
        value: ref.watch(announcementsProvider(id)),
        onRetry: () => ref.invalidate(announcementsProvider(id)),
        isEmpty: (p) => p.data.isEmpty,
        data: (p) => Column(
          children: [
            for (final a in p.data)
              ListTile(
                title: Text(a.title),
                subtitle: Text('${a.body}\n${formatDateTime(a.publishedAt, locale)}'),
                isThreeLine: true,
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
    final r = group.value?.rules;
    if (r == null) return const SizedBox.shrink();
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Facts([
        (l.amountDue, formatMoney(r.contribution)),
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
    );
  }
}
