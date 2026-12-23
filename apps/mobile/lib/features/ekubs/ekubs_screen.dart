import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../shared/widgets.dart';
import '../data.dart';
import '../home/home_screen.dart';

/// The customer's Ekubs, and the three ways to get a new one: create, join with a code, or find a
/// public one.
class EkubsScreen extends ConsumerWidget {
  const EkubsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final ekubs = ref.watch(myEkubsProvider);
    final canOrganize = ref.watch(meProvider).value?.capabilities.canOrganize ?? false;
    return ScreenGuide(
      id: 'ekubs',
      ready: ekubs.hasValue,
      steps: (l) => [
        GuideStep(l.guideEkubsStartTitle, l.guideEkubsStartBody, target: 'start'),
        GuideStep(l.guideEkubsListTitle, l.guideEkubsListBody, target: 'list'),
      ],
      child: Scaffold(
        appBar: AppBar(title: Text(l.ekubsTitle), actions: const [GuideButton()]),
        body: RefreshIndicator(
          onRefresh: () async => ref.invalidate(myEkubsProvider),
          child: ListView(
            padding: const EdgeInsets.only(bottom: Space.s8),
            children: [
              const OfflineBanner(),
              GuideTarget(
                id: 'start',
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, 0),
                  child: Row(
                    children: [
                      Expanded(
                        child: _Start(
                          key: const Key('ekubs.create'),
                          glyph: Glyph.create,
                          label: l.ekubCreate,
                          highlight: true,
                          onTap: () => context.push(canOrganize ? '/ekubs/new' : '/verification'),
                        ),
                      ),
                      const SizedBox(width: Space.s2),
                      Expanded(
                        child: _Start(
                          key: const Key('ekubs.join'),
                          glyph: Glyph.code,
                          label: l.joinShort,
                          onTap: () => context.push('/join'),
                        ),
                      ),
                      const SizedBox(width: Space.s2),
                      Expanded(
                        child: _Start(
                          key: const Key('ekubs.discover'),
                          glyph: Glyph.discover,
                          label: l.discoverTitle,
                          onTap: () => context.push('/discover'),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              if (!canOrganize && ref.watch(meProvider).hasValue)
                Padding(
                  padding: const EdgeInsets.fromLTRB(Space.s4, Space.s3, Space.s4, 0),
                  child: Text(l.organizeLockedBody, style: Theme.of(context).textTheme.bodySmall),
                ),
              Padding(
                padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, 0),
                child: GuideTarget(
                  id: 'list',
                  child: AsyncBody(
                    value: ekubs,
                    onRetry: () => ref.invalidate(myEkubsProvider),
                    isEmpty: (p) => p.data.isEmpty,
                    empty: Panel(
                      children: [EmptyState(icon: Icons.groups_outlined, text: l.ekubsNone, body: l.ekubsNoneBody)],
                    ),
                    data: (p) => Panel(
                      children: [for (final (i, g) in p.data.indexed) EnterUp(index: i, child: EkubTile(g))],
                    ),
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

class _Start extends StatelessWidget {
  const _Start({super.key, required this.glyph, required this.label, required this.onTap, this.highlight = false});

  final Glyph glyph;
  final String label;
  final VoidCallback onTap;
  final bool highlight;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final fg = highlight ? EkubColors.sunInk : c.ink;
    return Pressable(
      color: highlight ? c.gold : c.surface,
      side: BorderSide(color: highlight ? c.gold : c.line),
      borderRadius: BorderRadius.circular(Radii.md),
      shadow: true,
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: Space.s4, horizontal: Space.s2),
        child: Column(
          children: [
            GlyphIcon(glyph, color: fg, size: 26, active: highlight),
            const SizedBox(height: Space.s2),
            Text(
              label,
              textAlign: TextAlign.center,
              maxLines: 2,
              style: Theme.of(context).textTheme.labelLarge?.copyWith(color: fg),
            ),
          ],
        ),
      ),
    );
  }
}
