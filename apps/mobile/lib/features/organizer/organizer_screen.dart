import 'dart:async';

import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/errors.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../data.dart';

MoneyResponse? _money(Object? v) => v is Map && v['amount'] is String
    ? MoneyResponse(amount: v['amount'] as String, currency: '${v['currency'] ?? 'ETB'}')
    : null;

int _int(Object? v) => v is num ? v.toInt() : 0;

DateTime? _date(Object? v) => v is String ? DateTime.tryParse(v) : null;

/// Every Ekub the customer runs: what has come in this round, and what needs them. The response
/// is not typed in the contract; this reads what organizer.service.ts returns.
class OrganizerScreen extends ConsumerWidget {
  const OrganizerScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final value = ref.watch(organizerDashboardProvider);
    return ScreenGuide(
      id: 'organizer',
      ready: value.hasValue,
      steps: (l) => [
        GuideStep(l.guideOrgTitle, l.guideOrgBody, target: 'first'),
        GuideStep(l.guideOrgNewTitle, l.guideOrgNewBody, target: 'new'),
      ],
      child: Scaffold(
        appBar: AppBar(title: Text(l.organizerDashboard), actions: const [GuideButton()]),
        floatingActionButton: GuideTarget(
          id: 'new',
          child: FloatingActionButton.extended(
            onPressed: () => context.push('/ekubs/new'),
            icon: const Icon(Icons.add),
            label: Text(l.ekubCreate),
          ),
        ),
        body: RefreshIndicator(
          onRefresh: () async => ref.invalidate(organizerDashboardProvider),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, 96),
            children: [
              const OfflineBanner(),
              AsyncBody(
                value: value,
                onRetry: () => ref.invalidate(organizerDashboardProvider),
                isEmpty: (d) => rowsOf(d is Map ? d['groups'] : null).isEmpty,
                empty: Panel(
                  children: [EmptyState(icon: Icons.work_outline, text: l.orgNone, body: l.orgNoneBody)],
                ),
                data: (d) {
                  final groups = rowsOf(d is Map ? d['groups'] : null);
                  return Column(
                    children: [
                      for (final (i, g) in groups.indexed)
                        Padding(
                          padding: const EdgeInsets.only(bottom: Space.s3),
                          child: i == 0 ? GuideTarget(id: 'first', child: _Run(g)) : _Run(g),
                        ),
                    ],
                  );
                },
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Run extends StatelessWidget {
  const _Run(this.g);

  final Map<String, dynamic> g;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final locale = Localizations.localeOf(context).languageCode;
    final r = g['currentRound'] is Map ? Map<String, dynamic>.from(g['currentRound'] as Map) : null;
    final out = g['outstanding'] is Map ? g['outstanding'] as Map : const {};
    final needs = [
      if (_int(out['overdueCount']) > 0) l.needsLate(_int(out['overdueCount'])),
      if (_int(g['pendingApplications']) > 0) l.needsRequests(_int(g['pendingApplications'])),
      if (_int(g['pendingPayouts']) > 0) l.needsPayouts(_int(g['pendingPayouts'])),
      if (_int(g['openDisputes']) > 0) l.needsDisputes(_int(g['openDisputes'])),
    ];
    final collected = _money(r?['collected']);
    final expected = _money(r?['expected']);
    final settled = _int(r?['settledObligations']);
    final total = _int(r?['totalObligations']);
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => context.push('/ekubs/${g['id']}'),
        child: Padding(
          padding: const EdgeInsets.all(Space.s4),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Avatar('${g['name']}', size: 36, square: true),
                  const SizedBox(width: Space.s3),
                  Expanded(child: Text('${g['name']}', style: t.titleSmall)),
                  StatusChip('${g['status']}'),
                ],
              ),
              const SizedBox(height: Space.s3),
              if (r != null && collected != null && expected != null) ...[
                Row(
                  crossAxisAlignment: CrossAxisAlignment.baseline,
                  textBaseline: TextBaseline.alphabetic,
                  children: [
                    MoneyText(collected, size: MoneySize.lg),
                    const SizedBox(width: Space.s2),
                    Text(l.collectedOf(formatMoney(expected, locale)), style: t.bodySmall),
                  ],
                ),
                const SizedBox(height: Space.s2),
                Meter(value: total == 0 ? 0 : settled / total),
                const SizedBox(height: Space.s1),
                Text(
                  '${l.roundNumber('${r['roundNumber']}')} · ${l.paidCount('$settled', '$total')}'
                  '${_date(r['contributionDeadline']) == null ? '' : ' · ${l.dueAt}: ${formatDate(_date(r['contributionDeadline'])!, locale)}'}',
                  style: t.bodySmall,
                ),
              ] else
                Text(l.noRoundRunning, style: t.bodySmall),
              const Divider(height: Space.s6),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      needs.isEmpty ? l.nothingNeedsYou : needs.join(' · '),
                      style: t.bodySmall?.copyWith(color: needs.isEmpty ? c.good : c.warn, fontWeight: FontWeight.w600),
                    ),
                  ),
                  TextButton(onPressed: () => context.push('/organizer/${g['id']}'), child: Text(l.organizerTools)),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// One Ekub from the organiser's side: who still owes, what happened, and CSV reports.
class OrganizerEkubScreen extends ConsumerWidget {
  const OrganizerEkubScreen({super.key, required this.id});

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final locale = Localizations.localeOf(context).languageCode;
    final name = ref.watch(ekubProvider(id)).value?.name ?? '';
    final owed = ref.watch(organizerOutstandingProvider(id));
    return ScreenGuide(
      id: 'organizer-ekub',
      ready: owed.hasValue,
      steps: (l) => [
        GuideStep(l.guideOwesTitle, l.guideOwesBody, target: 'owes'),
        GuideStep(l.guideReportsTitle, l.guideReportsBody, target: 'reports'),
      ],
      child: Scaffold(
        appBar: AppBar(title: Text(name), actions: const [GuideButton()]),
        body: RefreshIndicator(
          onRefresh: () async => ref
            ..invalidate(organizerOutstandingProvider(id))
            ..invalidate(organizerActivityProvider(id)),
          child: ListView(
            padding: const EdgeInsets.only(bottom: Space.s8),
            children: [
              Section(
                title: l.whoOwes,
                child: GuideTarget(
                  id: 'owes',
                  child: AsyncBody(
                    value: owed,
                    onRetry: () => ref.invalidate(organizerOutstandingProvider(id)),
                    isEmpty: (d) => rowsOf(d).isEmpty,
                    empty: Panel(
                      children: [EmptyState(icon: Icons.check_circle_outline, text: l.nobodyOwes)],
                    ),
                    data: (d) => Panel(
                      children: [
                        for (final o in rowsOf(d))
                          ListRow(
                            leading: Avatar('${o['member']}', size: 36),
                            title: Text('${o['member']}'),
                            subtitle: Text(
                              [
                                l.roundNumber('${o['roundNumber']}'),
                                if (_int(o['daysOverdue']) > 0)
                                  l.daysLate(_int(o['daysOverdue']))
                                else if (_date(o['dueAt']) != null)
                                  '${l.dueAt}: ${formatDate(_date(o['dueAt'])!, locale)}',
                                if (o['awaitingConfirmation'] == true) l.saysPaid,
                              ].join(' · '),
                            ),
                            trailing: _money(o['remaining']) == null
                                ? null
                                : MoneyText(_money(o['remaining'])!, color: _int(o['daysOverdue']) > 0 ? c.bad : null),
                          ),
                      ],
                    ),
                  ),
                ),
              ),
              Section(
                title: l.reportsTitle,
                child: GuideTarget(id: 'reports', child: _Reports(id)),
              ),
              Section(
                title: l.whatHappened,
                child: AsyncBody(
                  value: ref.watch(organizerActivityProvider(id)),
                  onRetry: () => ref.invalidate(organizerActivityProvider(id)),
                  isEmpty: (d) => rowsOf(d).isEmpty,
                  empty: Panel(
                    children: [EmptyState(icon: Icons.history, text: l.emptyList)],
                  ),
                  data: (d) => Panel(
                    children: [
                      for (final e in rowsOf(d))
                        ListRow(
                          leading: LeadIcon(Icons.history, tone: (c.ink2, c.sunken)),
                          title: Text(eventText(l, '${e['action']}'), style: t.bodyMedium),
                          subtitle: Text(
                            _date(e['occurredAt']) == null ? '' : formatDateTime(_date(e['occurredAt'])!, locale),
                          ),
                        ),
                    ],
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

/// An audit action in words; one this app does not know yet reads as its own name.
String eventText(AppLocalizations l, String action) => switch (action) {
  'application.approved' => l.evApplicationApproved,
  'application.rejected' => l.evApplicationRejected,
  'application.submitted' => l.evApplicationSubmitted,
  'contribution.confirmed' => l.evContributionConfirmed,
  'contribution.payment_started' => l.evPaymentStarted,
  'contribution.recorded_offplatform' => l.evRecordedOffPlatform,
  'ekub.activated' => l.evActivated,
  'ekub.announcement_posted' => l.evAnnouncement,
  'ekub.created' => l.evCreated,
  'ekub.positions_assigned' => l.evPositions,
  'ekub.rule_change_applied' => l.evRuleApplied,
  'ekub.rule_change_proposed' => l.evRuleProposed,
  'ekub.submitted' => l.evSubmitted,
  'ekub.updated' => l.evUpdated,
  'invitation.accepted' => l.evInvitationAccepted,
  'invitation.created' => l.evInvitationCreated,
  'invitation.revoked' => l.evInvitationRevoked,
  'membership.confirmed' => l.evMemberConfirmed,
  'membership.exited' => l.evMemberLeft,
  'membership.removed' => l.evMemberRemoved,
  'membership.role_changed' => l.evRoleChanged,
  'obligation.defaulted' => l.evDefaulted,
  _ => humanize(action.replaceAll('.', '_')),
};

/// Reports run in the background; this follows the job until the download link is ready.
class _Reports extends ConsumerStatefulWidget {
  const _Reports(this.id);

  final String id;

  @override
  ConsumerState<_Reports> createState() => _ReportsState();
}

class _ReportsState extends ConsumerState<_Reports> {
  var _type = 'CONTRIBUTION_STATEMENT';
  Map<String, dynamic>? _report;
  Timer? _poll;
  var _busy = false;
  String? _error;

  @override
  void dispose() {
    _poll?.cancel();
    super.dispose();
  }

  Future<void> _create() async {
    final l = context.l10n;
    setState(() {
      _busy = true;
      _error = null;
      _report = null;
    });
    try {
      final r = await ref
          .read(apiProvider)
          .organizer
          .requestReport(
            id: widget.id,
            body: OrganizerReportDto(type: _type),
          );
      if (r is Map) _follow(Map<String, dynamic>.from(r));
    } on Object catch (e) {
      if (mounted) setState(() => _error = problemText(l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _follow(Map<String, dynamic> r) {
    setState(() => _report = r);
    _poll?.cancel();
    if (!const {'QUEUED', 'RUNNING'}.contains(r['status'])) return;
    _poll = Timer(const Duration(seconds: 2), () async {
      try {
        final next = await ref.read(apiProvider).organizer.getReport(id: '${r['id']}');
        if (mounted && next is Map) _follow(Map<String, dynamic>.from(next));
      } on Object catch (e) {
        if (mounted) setState(() => _error = problemText(context.l10n, e));
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final r = _report;
    final url = r?['downloadUrl'];
    return Panel(
      padding: const EdgeInsets.all(Space.s4),
      divided: false,
      children: [
        Text(l.reportsHint, style: Theme.of(context).textTheme.bodySmall),
        const SizedBox(height: Space.s3),
        for (final (type, label) in [
          ('CONTRIBUTION_STATEMENT', l.reportPayments),
          ('ROUND_SUMMARY', l.reportRounds),
          ('MEMBER_STANDING', l.reportMembers),
        ])
          RadioListTile<String>(
            contentPadding: EdgeInsets.zero,
            dense: true,
            value: type,
            // ignore: deprecated_member_use
            groupValue: _type,
            // ignore: deprecated_member_use
            onChanged: (v) => setState(() => _type = v ?? _type),
            title: Text(label),
          ),
        const SizedBox(height: Space.s2),
        FilledButton(onPressed: _busy ? null : _create, child: Text(l.reportCreate)),
        if (_error != null) ...[const SizedBox(height: Space.s3), NoticeBox(text: _error!, tone: NoticeTone.bad)],
        if (r != null) ...[
          const SizedBox(height: Space.s3),
          if (url is String)
            NoticeBox(title: l.reportReady, text: l.reportReadyHint, tone: NoticeTone.good)
          else if (r['status'] == 'FAILED')
            NoticeBox(text: l.reportFailed, tone: NoticeTone.bad)
          else
            NoticeBox(text: l.reportMaking, icon: Icons.hourglass_top),
          if (url is String) ...[
            const SizedBox(height: Space.s2),
            OutlinedButton.icon(
              onPressed: () => openLink(context, url),
              icon: const Icon(Icons.download_outlined, size: 18),
              label: Text(l.reportDownload),
            ),
          ],
        ],
      ],
    );
  }
}
