import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../shared/format.dart';
import '../../shared/goal_bar.dart';
import '../../shared/widgets.dart';
import 'goal_panel.dart' show MyGoalSheet;

final myGoalsProvider = FutureProvider.autoDispose<MyGoalsResponse>((ref) => sessionApi(ref).goals.mine());

/// Everything the member is saving for, across their Ekubs: one total, then each goal with what is
/// left and how many contributions that is. Goals are set per Ekub; there is no automatic payment.
class MyGoalsScreen extends ConsumerWidget {
  const MyGoalsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final value = ref.watch(myGoalsProvider);
    return Scaffold(
      appBar: AppBar(title: Text(l.myGoalsTitle)),
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(myGoalsProvider),
        child: ListView(
          padding: const EdgeInsets.all(Space.s4),
          children: [
            const OfflineBanner(),
            AsyncBody(
              value: value,
              onRetry: () => ref.invalidate(myGoalsProvider),
              data: (r) {
                if (r.items.isEmpty) {
                  return EmptyState(text: l.myGoalsNoEkubs, body: l.myGoalsNoEkubsHint, icon: Icons.flag_outlined);
                }
                final withGoal = r.items.where((i) => i.goal != null).toList();
                final without = r.items.where((i) => i.goal == null && i.canSetGoal).toList();
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (r.total != null) EnterUp(child: _TotalCard(total: r.total!)),
                    if (r.total == null) Text(l.myGoalsIntro, style: Theme.of(context).textTheme.bodyMedium),
                    for (final (i, item) in withGoal.indexed) ...[
                      const SizedBox(height: Space.s3),
                      EnterUp(
                        index: i + 1,
                        child: _GoalCard(item: item),
                      ),
                    ],
                    if (without.isNotEmpty) ...[
                      const SizedBox(height: Space.s5),
                      Text(l.myGoalsAddTitle, style: Theme.of(context).textTheme.titleSmall),
                      const SizedBox(height: Space.s2),
                      Panel(
                        children: [
                          for (final item in without)
                            ListRow(
                              key: Key('goals.add.${item.groupId}'),
                              leading: Avatar(item.groupName, size: 36, square: true),
                              title: Text(item.groupName),
                              subtitle: Text(l.myGoalsAddHint),
                              trailing: const Icon(Icons.add_rounded),
                              onTap: () => _set(context, ref, item),
                            ),
                        ],
                      ),
                    ],
                    const SizedBox(height: Space.s4),
                    Text(l.myGoalsNoAutoPay, style: Theme.of(context).textTheme.bodySmall),
                  ],
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

Future<void> _set(BuildContext context, WidgetRef ref, MyGoalItem item) async {
  final changed = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (_) => MyGoalSheet(
      groupId: item.groupId,
      groupName: item.groupName,
      mine: item.goal?.source == 'MINE' ? item.goal : null,
    ),
  );
  if (changed == true) ref.invalidate(myGoalsProvider);
}

class _TotalCard extends StatelessWidget {
  const _TotalCard({required this.total});

  final MyGoalsTotal total;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    final done = total.goals > 0 && total.reached == total.goals;
    return Container(
      key: const Key('goals.total'),
      padding: const EdgeInsets.all(Space.s5),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(Radii.lg),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF23262D), Color(0xFF16181D)],
        ),
        boxShadow: Depth.rest(context),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const GlyphIcon(Glyph.goal, size: 20, color: Color(0xFFFFC72C)),
              const SizedBox(width: Space.s2),
              Expanded(
                child: Text(
                  l.myGoalsSummary('${total.goals}', '${total.reached}'),
                  style: t.labelLarge?.copyWith(color: Colors.white70),
                ),
              ),
            ],
          ),
          const SizedBox(height: Space.s3),
          Text(
            formatMoney(total.saved, locale),
            style: t.headlineMedium?.copyWith(
              color: Colors.white,
              fontWeight: FontWeight.w800,
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
          ),
          Text(l.myGoalsOf(formatMoney(total.target, locale)), style: t.bodyMedium?.copyWith(color: Colors.white60)),
          const SizedBox(height: Space.s4),
          GoalBar(percent: total.percent, reached: done, height: 14, semanticsLabel: l.goalPercent('${total.percent}')),
          const SizedBox(height: Space.s2),
          Row(
            children: [
              Text(
                '${total.percent}%',
                style: t.titleSmall?.copyWith(color: const Color(0xFFFFC72C), fontWeight: FontWeight.w800),
              ),
              const Spacer(),
              Text(
                done ? l.goalReachedLine : l.goalLeftLine(formatMoney(total.left, locale)),
                style: t.bodySmall?.copyWith(color: Colors.white70),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _GoalCard extends ConsumerWidget {
  const _GoalCard({required this.item});

  final MyGoalItem item;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    final g = item.goal!;
    final String note;
    final Color noteColor;
    if (g.reached) {
      note = l.goalReachedLine;
      noteColor = c.goldText;
    } else if (item.onTrack == true) {
      note = l.myGoalsOnTrack('${item.paymentsToGoal ?? 0}');
      noteColor = c.good;
    } else if (item.onTrack == false) {
      note = l.myGoalsBeyond('${item.paymentsToGoal ?? 0}', '${item.paymentsLeftInEkub}');
      noteColor = c.warn;
    } else {
      note = l.goalLeftLine(formatMoney(g.left, locale));
      noteColor = c.ink2;
    }
    return GestureDetector(
      key: Key('goals.item.${item.groupId}'),
      behavior: HitTestBehavior.opaque,
      onTap: () => context.push('/ekubs/${item.groupId}'),
      child: Panel(
        padding: const EdgeInsets.all(Space.s4),
        divided: false,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(g.name, style: t.titleMedium, maxLines: 2, overflow: TextOverflow.ellipsis),
                    const SizedBox(height: 2),
                    Text(item.groupName, style: t.bodySmall),
                  ],
                ),
              ),
              Text(
                '${g.percent}%',
                style: t.titleLarge?.copyWith(
                  fontWeight: FontWeight.w800,
                  color: g.reached ? c.goldText : c.good,
                  fontFeatures: const [FontFeature.tabularFigures()],
                ),
              ),
            ],
          ),
          const SizedBox(height: Space.s3),
          GoalBar(percent: g.percent, reached: g.reached, semanticsLabel: l.goalPercent('${g.percent}')),
          const SizedBox(height: Space.s2),
          Row(
            children: [
              Text(l.myGoalsSavedOf(formatMoney(g.saved, locale), formatMoney(g.target, locale)), style: t.bodySmall),
            ],
          ),
          const SizedBox(height: Space.s2),
          Row(
            children: [
              Icon(
                g.reached
                    ? Icons.emoji_events_rounded
                    : item.onTrack == false
                    ? Icons.info_outline
                    : Icons.trending_up_rounded,
                size: 16,
                color: noteColor,
              ),
              const SizedBox(width: 6),
              Expanded(
                child: Text(note, style: t.bodySmall?.copyWith(color: noteColor)),
              ),
              if (item.canSetGoal)
                TextButton(
                  key: Key('goals.edit.${item.groupId}'),
                  onPressed: () => _set(context, ref, item),
                  child: Text(g.source == 'MINE' ? l.goalChange : l.goalSetMine),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
