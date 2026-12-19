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
    return Scaffold(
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
            _Obligations(title: l.overdue, status: 'OVERDUE'),
            _Obligations(title: l.dueNow, status: 'DUE'),
            const _ToConfirm(),
            Section(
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
                data: (p) => Panel(children: [for (final g in p.data.take(5)) EkubTile(g)]),
              ),
            ),
            const SizedBox(height: Space.s8),
          ],
        ),
      ),
    );
  }
}

class _Obligations extends ConsumerWidget {
  const _Obligations({required this.title, required this.status});

  final String title;
  final String status;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(contributionsByStatusProvider(status));
    // A section with nothing in it is left out, not shown empty.
    if (value.value?.data.isEmpty ?? false) return const SizedBox.shrink();
    return Section(
      title: title,
      child: AsyncBody(
        value: value,
        onRetry: () => ref.invalidate(contributionsByStatusProvider(status)),
        data: (p) => Panel(children: [for (final o in p.data) ObligationTile(o)]),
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
      subtitle: Text('${l.dueAt}: ${formatDate(o.dueAt, locale)} · ${humanize(o.status)}'),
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
                      (l.totalDue, formatMoney(r.amount)),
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
    final body = AttestDto(decision: decision);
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
    final (fg, bg) = context.colors.tone(g.status);
    return ListRow(
      leading: LeadIcon(Icons.donut_large_outlined, tone: g.status == 'ACTIVE' ? null : (fg, bg)),
      title: Text(g.name),
      subtitle: Text('${humanize(g.status)} · ${l.membersCount(g.memberCount)}'),
      trailing: MoneyText(g.contribution),
      onTap: () => context.go('/ekubs/${g.id}'),
    );
  }
}
