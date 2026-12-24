import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../shared/errors.dart';
import '../../shared/format.dart';
import '../../shared/goal_bar.dart';
import '../../shared/widgets.dart';
import '../data.dart';
import 'ekub_draft.dart' show toAmount;

/// Goal Ekub on the Ekub screen: what the member saves for, saved and left, and their own goal.
class GoalPanel extends ConsumerWidget {
  const GoalPanel(this.g, {super.key});

  final GroupResponse g;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final locale = Localizations.localeOf(context).languageCode;
    final p = g.myGoalProgress;
    final canSet = g.allowedActions.contains('SET_MY_GOAL');
    if (g.access != 'MEMBER' || (g.goal == null && p == null && !canSet)) return const SizedBox.shrink();
    final name = p?.name ?? g.goal?.name;
    return Padding(
      key: const Key('goal.panel'),
      padding: const EdgeInsets.fromLTRB(Space.s4, Space.s3, Space.s4, 0),
      child: Panel(
        padding: const EdgeInsets.all(Space.s4),
        divided: false,
        children: [
          Row(
            children: [
              GlyphIcon(Glyph.goal, size: 22, color: c.good),
              const SizedBox(width: Space.s2),
              Expanded(child: Text(name == null ? l.goalAsk : l.goalSavingFor(name), style: t.titleSmall)),
            ],
          ),
          const SizedBox(height: Space.s3),
          if (p != null) ...[
            Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Text(
                  '${p.percent}%',
                  style: t.headlineSmall?.copyWith(
                    fontWeight: FontWeight.w800,
                    color: p.reached ? c.goldText : c.good,
                    fontFeatures: const [FontFeature.tabularFigures()],
                  ),
                ),
                const SizedBox(width: Space.s2),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.only(bottom: 4),
                    child: Text(
                      p.reached ? l.goalReachedLine : l.goalLeftLine(formatMoney(p.left, locale)),
                      style: t.bodySmall,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: Space.s2),
            GoalBar(
              key: const Key('goal.bar'),
              percent: p.percent,
              reached: p.reached,
              semanticsLabel: l.goalPercent('${p.percent}'),
            ),
            const SizedBox(height: Space.s3),
            Row(
              children: [
                Expanded(child: _Fact(l.goalSaved, formatMoney(p.saved, locale))),
                Expanded(
                  child: _Fact(p.reached ? l.goalReached : l.goalLeft, p.reached ? '✓' : formatMoney(p.left, locale)),
                ),
                Expanded(child: _Fact(l.goalTarget, formatMoney(p.target, locale))),
              ],
            ),
            const SizedBox(height: Space.s2),
            Text(p.source == 'MINE' ? l.goalMine : l.goalGroup, style: t.bodySmall),
          ] else
            Text(l.goalAskHint, style: t.bodySmall),
          if (g.goal != null && !g.goal!.payoutCoversGoal) ...[
            const SizedBox(height: Space.s2),
            Text(l.goalPotShort, style: t.bodySmall),
          ],
          if (canSet) ...[
            const SizedBox(height: Space.s2),
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton(
                key: const Key('goal.set'),
                onPressed: () => _edit(context, ref),
                child: Text(p?.source == 'MINE' ? l.goalChange : l.goalSetMine),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Future<void> _edit(BuildContext context, WidgetRef ref) async {
    final changed = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => MyGoalSheet(groupId: g.id, mine: g.myGoalProgress?.source == 'MINE' ? g.myGoalProgress : null),
    );
    if (changed == true) ref.invalidate(ekubProvider(g.id));
  }
}

class _Fact extends StatelessWidget {
  const _Fact(this.label, this.value);

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: t.bodySmall),
        Text(value, style: t.titleSmall),
      ],
    );
  }
}

/// Set, change or remove the member's own goal in one Ekub. Pops `true` when something changed.
class MyGoalSheet extends ConsumerStatefulWidget {
  const MyGoalSheet({super.key, required this.groupId, this.mine, this.groupName});

  final String groupId;

  /// Their current own goal, if any.
  final GoalProgressResponse? mine;

  /// Shown above the form when the sheet is opened away from the Ekub (My goals).
  final String? groupName;

  @override
  ConsumerState<MyGoalSheet> createState() => _MyGoalSheetState();
}

class _MyGoalSheetState extends ConsumerState<MyGoalSheet> {
  late final GoalProgressResponse? _mine = widget.mine;
  late final _name = TextEditingController(text: _mine?.name ?? '');
  late final _amount = TextEditingController(text: _mine?.target.amount.replaceFirst(RegExp(r'\.00$'), '') ?? '');
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _amount.dispose();
    super.dispose();
  }

  bool get _ok {
    final a = toAmount(_amount.text);
    return _name.text.trim().length >= 3 && a != null && a != '0.00';
  }

  Future<void> _run(Future<void> Function() action) async {
    final l = context.l10n;
    final nav = Navigator.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await action();
      nav.pop(true);
    } on Object catch (e) {
      if (mounted) setState(() => _error = problemText(l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final api = ref.read(apiProvider).ekubMembers;
    return Padding(
      padding: EdgeInsets.fromLTRB(Space.s4, 0, Space.s4, Space.s6 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(l.goalSetMine, style: Theme.of(context).textTheme.titleLarge),
          if (widget.groupName != null) Text(widget.groupName!, style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(height: Space.s3),
          TextField(
            key: const Key('goal.name'),
            controller: _name,
            maxLength: 120,
            decoration: InputDecoration(labelText: l.goalWhat, hintText: l.goalWhatHint, counterText: ''),
            onChanged: (_) => setState(() {}),
          ),
          const SizedBox(height: Space.s3),
          TextField(
            key: const Key('goal.amount'),
            controller: _amount,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: InputDecoration(labelText: l.goalTarget, suffixText: l.birr),
            onChanged: (_) => setState(() {}),
          ),
          if (_error != null) ...[const SizedBox(height: Space.s3), NoticeBox(text: _error!, tone: NoticeTone.bad)],
          const SizedBox(height: Space.s4),
          FilledButton(
            key: const Key('goal.save'),
            onPressed: _ok && !_busy
                ? () => _run(
                    () => api.setMyGoal(
                      id: widget.groupId,
                      body: GoalDto(name: _name.text.trim(), amount: toAmount(_amount.text)!),
                    ),
                  )
                : null,
            child: Text(l.goalSave),
          ),
          if (_mine != null)
            TextButton(
              key: const Key('goal.remove'),
              onPressed: _busy ? null : () => _run(() => api.clearMyGoal(id: widget.groupId)),
              child: Text(l.goalRemove),
            ),
        ],
      ),
    );
  }
}
