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
    return ScreenGuide(
      id: 'inbox',
      steps: (l) => [
        GuideStep(l.guideInboxTitle, l.guideInboxBody),
        GuideStep(l.guideInboxReadTitle, l.guideInboxReadBody, target: 'readAll'),
      ],
      child: Scaffold(
        appBar: AppBar(
          title: Text(l.inboxTitle),
          actions: [
            const GuideButton(),
            GuideTarget(
              id: 'readAll',
              child: TextButton(
                onPressed: () async {
                  final ok = await runCommand(context, () => ref.read(apiProvider).notifications.readAll());
                  if (ok) ref.invalidate(inboxProvider);
                },
                child: Text(l.markAllRead),
              ),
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
                empty: EmptyState(icon: Icons.notifications_none, text: l.emptyList),
                data: (inbox) => Padding(
                  padding: const EdgeInsets.all(Space.s4),
                  child: Panel(
                    children: [
                      for (final n in inbox.data)
                        _Notification(
                          title: n.title,
                          body: n.body,
                          when: formatDateTime(n.createdAt, locale),
                          unread: n.readAt == null,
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
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Notification extends StatelessWidget {
  const _Notification({required this.title, required this.body, required this.when, required this.unread, this.onTap});

  final String title;
  final String body;
  final String when;
  final bool unread;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    return InkWell(
      onTap: onTap,
      child: Container(
        color: unread ? c.surface : c.surface2,
        padding: const EdgeInsets.all(Space.s4),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.only(top: 6, right: Space.s3),
              child: Container(
                width: 8,
                height: 8,
                decoration: BoxDecoration(color: unread ? c.accent : Colors.transparent, shape: BoxShape.circle),
              ),
            ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: t.titleSmall?.copyWith(fontWeight: unread ? FontWeight.w600 : FontWeight.w500)),
                  const SizedBox(height: 2),
                  Text(body, style: t.bodyMedium),
                  const SizedBox(height: Space.s2),
                  Text(when, style: t.bodySmall),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
