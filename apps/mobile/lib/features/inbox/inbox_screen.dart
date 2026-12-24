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
        body: RefreshIndicator(
          onRefresh: () async => ref.invalidate(inboxProvider),
          child: ListView(
            padding: const EdgeInsets.only(bottom: 110),
            children: [
              LargeHeader(
                title: l.inboxTitle,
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
      child: Padding(
        padding: const EdgeInsets.all(Space.s4),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.only(right: Space.s3),
              child: Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: unread
                      ? const RadialGradient(
                          center: Alignment(-0.4, -0.5),
                          colors: [Color(0xFFFFE27A), Color(0xFFFFC72C), Color(0xFFE09A00)],
                        )
                      : null,
                  color: unread ? null : c.surface2,
                  border: Border.all(color: unread ? const Color(0x33000000) : c.line),
                  boxShadow: unread
                      ? const [BoxShadow(color: Color(0x40B07F00), blurRadius: 10, offset: Offset(0, 4))]
                      : null,
                ),
                child: Icon(
                  unread ? Icons.notifications_active_outlined : Icons.notifications_none,
                  size: 19,
                  color: unread ? const Color(0xFF16181D) : c.ink3,
                ),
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
