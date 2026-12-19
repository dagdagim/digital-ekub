import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../shared/widgets.dart';
import '../data.dart';
import '../home/home_screen.dart';

class EkubsScreen extends ConsumerWidget {
  const EkubsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    return Scaffold(
      appBar: AppBar(title: Text(l.ekubsTitle)),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.push('/join'),
        label: Text(l.joinWithCode),
        icon: const Icon(Icons.group_add_outlined),
      ),
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(myEkubsProvider),
        child: ListView(
          padding: const EdgeInsets.only(bottom: 96),
          children: [
            const OfflineBanner(),
            Padding(
              padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, 0),
              child: AsyncBody(
                value: ref.watch(myEkubsProvider),
                onRetry: () => ref.invalidate(myEkubsProvider),
                isEmpty: (p) => p.data.isEmpty,
                empty: Panel(
                  children: [EmptyState(icon: Icons.groups_outlined, text: l.emptyList)],
                ),
                data: (p) => Panel(children: [for (final g in p.data) EkubTile(g)]),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
