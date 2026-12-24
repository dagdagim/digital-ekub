import 'dart:async';

import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../shared/errors.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';

final telegramStatusProvider = FutureProvider.autoDispose<TelegramStatusResponse>(
  (ref) => sessionApi(ref).telegramAccount.status(),
);

/// Linking the Digital Ekub bot on Telegram: reminders, draw results, and sending a payment
/// screenshot from the chat. Linking is a one-time code inside a t.me link that only this signed-in
/// app can make; it works once and for 15 minutes.
class TelegramScreen extends ConsumerStatefulWidget {
  const TelegramScreen({super.key});

  @override
  ConsumerState<TelegramScreen> createState() => _TelegramScreenState();
}

class _TelegramScreenState extends ConsumerState<TelegramScreen> with WidgetsBindingObserver {
  TelegramLinkResponse? _link;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  // Back from Telegram: see whether the link went through.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _link != null) ref.invalidate(telegramStatusProvider);
  }

  Future<void> _connect() async {
    setState(() => _busy = true);
    try {
      final link = await ref.read(apiProvider).telegramAccount.link();
      if (!mounted) return;
      setState(() => _link = link);
      await openLink(context, link.url);
    } on Object catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(problemText(context.l10n, e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _unlink() async {
    final l = context.l10n;
    if (!await confirmDialog(context, l.tgUnlink, l.tgUnlinkConfirm, danger: true, action: l.tgUnlink)) return;
    if (!mounted) return;
    final ok = await runCommand(context, () => ref.read(apiProvider).telegramAccount.unlink(), done: l.tgUnlinked);
    if (ok) {
      setState(() => _link = null);
      ref.invalidate(telegramStatusProvider);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final locale = Localizations.localeOf(context).languageCode;
    final value = ref.watch(telegramStatusProvider);
    return Scaffold(
      appBar: AppBar(title: Text(l.tgTitle)),
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(telegramStatusProvider),
        child: ListView(
          padding: const EdgeInsets.all(Space.s4),
          children: [
            const OfflineBanner(),
            AsyncBody(
              value: value,
              onRetry: () => ref.invalidate(telegramStatusProvider),
              data: (s) => Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  _Hero(linked: s.linked, username: s.username),
                  const SizedBox(height: Space.s4),
                  Panel(
                    children: [
                      _Feature(Icons.alarm_rounded, l.tgDoesRemind),
                      _Feature(Icons.casino_outlined, l.tgDoesDraw),
                      _Feature(Icons.photo_camera_back_outlined, l.tgDoesProof),
                    ],
                  ),
                  const SizedBox(height: Space.s4),
                  if (!s.available)
                    NoticeBox(text: l.tgNotAvailable)
                  else if (s.linked) ...[
                    if (s.linkedAt != null) Text(l.tgLinkedSince(formatDate(s.linkedAt!, locale)), style: t.bodySmall),
                    const SizedBox(height: Space.s3),
                    OutlinedButton.icon(
                      key: const Key('tg.unlink'),
                      onPressed: _unlink,
                      icon: Icon(Icons.link_off_rounded, color: c.bad),
                      label: Text(l.tgUnlink, style: TextStyle(color: c.bad)),
                    ),
                  ] else ...[
                    FilledButton.icon(
                      key: const Key('tg.connect'),
                      onPressed: _busy ? null : _connect,
                      icon: const Icon(Icons.send_rounded),
                      label: Text(_link == null ? l.tgConnect : l.tgOpenAgain),
                    ),
                    if (_link != null) ...[
                      const SizedBox(height: Space.s3),
                      NoticeBox(
                        key: const Key('tg.pending'),
                        text: l.tgPending(formatDateTime(_link!.expiresAt, locale)),
                      ),
                      const SizedBox(height: Space.s2),
                      TextButton(
                        key: const Key('tg.check'),
                        onPressed: () => ref.invalidate(telegramStatusProvider),
                        child: Text(l.tgCheck),
                      ),
                    ],
                    const SizedBox(height: Space.s3),
                    Text(l.tgSafe, style: t.bodySmall),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Hero extends StatelessWidget {
  const _Hero({required this.linked, required this.username});

  final bool linked;
  final String? username;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    return Container(
      padding: const EdgeInsets.all(Space.s5),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(Radii.lg),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF2AABEE), Color(0xFF1E88C7)],
        ),
        boxShadow: Depth.rest(context),
      ),
      child: Row(
        children: [
          Container(
            width: 52,
            height: 52,
            decoration: const BoxDecoration(color: Colors.white, shape: BoxShape.circle),
            child: const Icon(Icons.send_rounded, color: Color(0xFF2AABEE), size: 26),
          ),
          const SizedBox(width: Space.s4),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  linked ? l.tgLinked : l.tgNotLinked,
                  key: Key(linked ? 'tg.linked' : 'tg.notLinked'),
                  style: t.titleMedium?.copyWith(color: Colors.white, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 2),
                Text(
                  linked && username != null ? '@$username' : l.tgIntro,
                  style: t.bodySmall?.copyWith(color: Colors.white.withValues(alpha: 0.9)),
                ),
              ],
            ),
          ),
          if (linked) Icon(Icons.verified_rounded, color: c.gold),
        ],
      ),
    );
  }
}

class _Feature extends StatelessWidget {
  const _Feature(this.icon, this.text);

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) => ListRow(leading: LeadIcon(icon), title: Text(text));
}
