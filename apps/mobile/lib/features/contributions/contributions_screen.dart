import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../shared/widgets.dart';
import '../data.dart';
import '../home/home_screen.dart' show ObligationTile;

/// Every payment across the customer's Ekubs, by what still needs doing.
class ContributionsScreen extends ConsumerStatefulWidget {
  const ContributionsScreen({super.key});

  @override
  ConsumerState<ContributionsScreen> createState() => _ContributionsScreenState();
}

class _ContributionsScreenState extends ConsumerState<ContributionsScreen> {
  String? _status = 'DUE';

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final value = ref.watch(contributionsByStatusProvider(_status));
    return ScreenGuide(
      id: 'contributions',
      ready: value.hasValue,
      steps: (l) => [
        GuideStep(l.guidePaymentsTitle, l.guidePaymentsBody, target: 'filters'),
        GuideStep(l.guidePaymentsRowTitle, l.guidePaymentsRowBody, target: 'list'),
      ],
      child: Scaffold(
        appBar: AppBar(title: Text(l.contributionsTitle), actions: const [GuideButton()]),
        body: RefreshIndicator(
          onRefresh: () async => ref.invalidate(contributionsByStatusProvider),
          child: ListView(
            padding: const EdgeInsets.only(bottom: Space.s8),
            children: [
              const OfflineBanner(),
              GuideTarget(
                id: 'filters',
                child: SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, 0),
                  child: Row(
                    children: [
                      for (final (s, label) in [
                        ('DUE', l.dueNow),
                        ('OVERDUE', l.overdue),
                        ('SCHEDULED', l.roundStateSoon),
                        ('PROCESSING', l.processing),
                        ('SETTLED', l.paidWord),
                        (null, l.all),
                      ]) ...[
                        ChoiceChip(
                          label: Text(label),
                          selected: _status == s,
                          onSelected: (_) => setState(() => _status = s),
                        ),
                        const SizedBox(width: Space.s2),
                      ],
                    ],
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, 0),
                child: GuideTarget(
                  id: 'list',
                  child: AsyncBody(
                    value: value,
                    onRetry: () => ref.invalidate(contributionsByStatusProvider(_status)),
                    isEmpty: (p) => p.data.isEmpty,
                    empty: Panel(
                      children: [EmptyState(icon: Icons.payments_outlined, text: l.paymentsNone)],
                    ),
                    data: (p) => Panel(children: [for (final o in p.data) ObligationTile(o)]),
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
