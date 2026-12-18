import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../data.dart';

class InboxScreen extends ConsumerWidget {
  const InboxScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final locale = Localizations.localeOf(context).languageCode;
    return Scaffold(
      appBar: AppBar(
        title: Text(l.inboxTitle),
        actions: [
          TextButton(
            onPressed: () async {
              final ok = await runCommand(context, () => ref.read(apiProvider).notifications.readAll());
              if (ok) ref.invalidate(inboxProvider);
            },
            child: Text(l.markAllRead),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(inboxProvider),
        child: ListView(
          children: [
            const OfflineBanner(),
            AsyncBody(
              value: ref.watch(inboxProvider),
              onRetry: () => ref.invalidate(inboxProvider),
              isEmpty: (i) => i.data.isEmpty,
              data: (inbox) => Column(
                children: [
                  for (final n in inbox.data)
                    ListTile(
                      leading: Icon(n.readAt == null ? Icons.circle : Icons.circle_outlined, size: 12),
                      title: Text(n.title),
                      subtitle: Text('${n.body}\n${formatDateTime(n.createdAt, locale)}'),
                      isThreeLine: true,
                      onTap: n.readAt != null
                          ? null
                          : () async {
                              final ok = await runCommand(
                                context,
                                () => ref.read(apiProvider).notifications.read(id: n.id),
                              );
                              if (ok) ref.invalidate(inboxProvider);
                            },
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
