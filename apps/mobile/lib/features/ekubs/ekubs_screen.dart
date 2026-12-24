import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../shared/widgets.dart';
import '../data.dart';
import 'ekub_pass.dart';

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
        body: RefreshIndicator(
          edgeOffset: MediaQuery.paddingOf(context).top,
          onRefresh: () async => ref.invalidate(myEkubsProvider),
          child: ListView(
            padding: const EdgeInsets.only(bottom: Space.s8),
            children: [
              LargeHeader(title: l.ekubsTitle, actions: const [GuideButton()]),
              const OfflineBanner(),
              GuideTarget(
                id: 'start',
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(Space.s4, Space.s5, Space.s4, 0),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        child: CoinButton(
                          key: const Key('ekubs.create'),
                          glyph: Glyph.create,
                          label: l.ekubCreate,
                          primary: true,
                          onTap: () => context.push(canOrganize ? '/ekubs/new' : '/verification'),
                        ),
                      ),
                      Expanded(
                        child: CoinButton(
                          key: const Key('ekubs.join'),
                          glyph: Glyph.code,
                          label: l.joinShort,
                          onTap: () => context.push('/join'),
                        ),
                      ),
                      Expanded(
                        child: CoinButton(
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
                  padding: const EdgeInsets.fromLTRB(Space.s5, Space.s3, Space.s5, 0),
                  child: Text(
                    l.organizeLockedBody,
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ),
              Padding(
                padding: const EdgeInsets.fromLTRB(Space.s4, Space.s6, Space.s4, 0),
                child: GuideTarget(
                  id: 'list',
                  child: AsyncBody(
                    value: ekubs,
                    onRetry: () => ref.invalidate(myEkubsProvider),
                    isEmpty: (p) => p.data.isEmpty,
                    empty: Panel(
                      children: [EmptyState(icon: Icons.groups_outlined, text: l.ekubsNone, body: l.ekubsNoneBody)],
                    ),
                    data: (p) => Column(
                      children: [
                        for (final (i, g) in p.data.indexed)
                          Padding(
                            padding: const EdgeInsets.only(bottom: Space.s3),
                            child: EnterUp(
                              index: i,
                              distance: 22,
                              child: SizedBox(height: 196, child: EkubPass(g)),
                            ),
                          ),
                      ],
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
