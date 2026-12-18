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
        icon: const Icon(Icons.group_add),
      ),
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(myEkubsProvider),
        child: ListView(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          children: [
            const OfflineBanner(),
            AsyncBody(
              value: ref.watch(myEkubsProvider),
              onRetry: () => ref.invalidate(myEkubsProvider),
              isEmpty: (p) => p.data.isEmpty,
              data: (p) => Column(children: [for (final g in p.data) EkubTile(g)]),
            ),
          ],
        ),
      ),
    );
  }
}
