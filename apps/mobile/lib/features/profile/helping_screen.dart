import 'package:api_client/api_client.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/acting.dart';
import '../../app/session.dart';
import '../../l10n/app_localizations.dart';
import '../../app/providers.dart';
import '../../core/auth/device.dart';
import '../../shared/errors.dart';
import '../../shared/widgets.dart';

/// Always the customer's own relationships: read without acting for anyone.
final proxiesProvider = FutureProvider.autoDispose<MyProxiesResponse>((ref) {
  ref.watch(sessionProvider);
  return ref.watch(apiProvider).proxies.list();
});

const relationships = ['PARENT', 'CHILD', 'SPOUSE', 'SIBLING', 'RELATIVE', 'OTHER'];

String relationshipText(AppLocalizations l, String r) => switch (r) {
  'PARENT' => l.relParent,
  'CHILD' => l.relChild,
  'SPOUSE' => l.relSpouse,
  'SIBLING' => l.relSibling,
  'RELATIVE' => l.relRelative,
  _ => l.relOther,
};

/// Helping a relative: a parent or someone without a smartphone keeps their own account, and a
/// trusted relative pays and follows their Ekubs for them. The member agrees with a code sent to
/// their phone; either of them can end it at any time.
class HelpingScreen extends ConsumerWidget {
  const HelpingScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final acting = ref.watch(actingForProvider);
    final value = ref.watch(proxiesProvider);
    return Scaffold(
      appBar: AppBar(title: Text(l.helpTitle)),
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(proxiesProvider),
        child: ListView(
          padding: const EdgeInsets.all(Space.s4),
          children: [
            const OfflineBanner(),
            Text(l.helpIntro, style: t.bodyMedium),
            const SizedBox(height: Space.s4),
            if (acting != null)
              NoticeBox(text: l.helpBackFirst)
            else
              AsyncBody(
                value: value,
                onRetry: () => ref.invalidate(proxiesProvider),
                data: (d) {
                  final helping = d.helping.where((r) => r.status != 'REVOKED').toList();
                  final helpedBy = d.helpedBy.where((r) => r.status == 'ACTIVE').toList();
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(l.helpPeopleIHelp, style: t.titleSmall),
                      const SizedBox(height: Space.s2),
                      if (helping.isEmpty)
                        EmptyState(icon: Icons.family_restroom_outlined, text: l.helpNobody)
                      else
                        Panel(children: [for (final r in helping) _Helping(r)]),
                      const SizedBox(height: Space.s3),
                      OutlinedButton.icon(
                        key: const Key('help.add'),
                        onPressed: () => _ask(context, ref),
                        icon: const Icon(Icons.person_add_alt_outlined, size: 18),
                        label: Text(l.helpAdd),
                      ),
                      if (helpedBy.isNotEmpty) ...[
                        const SizedBox(height: Space.s5),
                        Text(l.helpHelpedBy, style: t.titleSmall),
                        const SizedBox(height: Space.s2),
                        Panel(children: [for (final r in helpedBy) _Helper(r)]),
                      ],
                    ],
                  );
                },
              ),
          ],
        ),
      ),
    );
  }

  Future<void> _ask(BuildContext context, WidgetRef ref) async {
    final done = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (_) => const _AskSheet(),
    );
    if (done == true) ref.invalidate(proxiesProvider);
  }
}

class _Helping extends ConsumerWidget {
  const _Helping(this.r);

  final ProxyRelationshipResponse r;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final pending = r.status == 'PENDING_CONSENT';
    return ListTile(
      key: Key('help.${r.id}'),
      title: Text(r.member.name),
      subtitle: Text(
        pending
            ? l.helpWaiting
            : [
                relationshipText(l, r.relationship),
                if (r.member.phoneMasked != null) r.member.phoneMasked!,
              ].join(' · '),
      ),
      trailing: pending
          ? null
          : PopupMenuButton<String>(
              key: Key('help.menu.${r.id}'),
              onSelected: (v) async {
                if (v == 'act') return _act(context, ref);
                final yes = await confirmDialog(
                  context,
                  l.helpStop,
                  l.helpStopBody(r.member.name),
                  danger: true,
                  action: l.helpStop,
                );
                if (!yes || !context.mounted) return;
                final ok = await runCommand(context, () => ref.read(apiProvider).proxies.revoke(id: r.id));
                if (ok) ref.invalidate(proxiesProvider);
              },
              itemBuilder: (_) => [
                PopupMenuItem(value: 'act', child: Text(l.helpActFor(r.member.name))),
                PopupMenuItem(value: 'stop', child: Text(l.helpStop)),
              ],
            ),
      onTap: pending ? null : () => _act(context, ref),
    );
  }

  void _act(BuildContext context, WidgetRef ref) {
    ref.read(actingForProvider.notifier).set(ActingFor(userId: r.member.userId, name: r.member.name));
    context.go('/home');
  }
}

class _Helper extends ConsumerWidget {
  const _Helper(this.r);

  final ProxyRelationshipResponse r;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    return ListTile(
      title: Text(r.proxy.name),
      subtitle: Text(relationshipText(l, r.relationship)),
      trailing: TextButton(
        onPressed: () async {
          final ok = await runCommand(context, () => ref.read(apiProvider).proxies.revoke(id: r.id));
          if (ok) ref.invalidate(proxiesProvider);
        },
        child: Text(l.helpRemove),
      ),
    );
  }
}

class _AskSheet extends ConsumerStatefulWidget {
  const _AskSheet();

  @override
  ConsumerState<_AskSheet> createState() => _AskSheetState();
}

class _AskSheetState extends ConsumerState<_AskSheet> {
  final _phone = TextEditingController();
  final _code = TextEditingController();
  String _relationship = 'PARENT';
  ProxyRequestResponse? _pending;
  String? _key;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _phone.dispose();
    _code.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final l = context.l10n;
    setState(() {
      _busy = true;
      _error = null;
    });
    _key ??= newUuid();
    try {
      final p = await ref
          .read(apiProvider)
          .proxies
          .request(
            idempotencyKey: _key!,
            body: RequestProxyDto(memberPhone: _phone.text.trim(), relationship: _relationship),
          );
      setState(() => _pending = p);
    } on Object catch (e) {
      _key = null;
      setState(() => _error = problemText(l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _confirm() async {
    final p = _pending;
    if (p == null) return;
    final l = context.l10n;
    final nav = Navigator.of(context);
    final messenger = ScaffoldMessenger.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref
          .read(apiProvider)
          .proxies
          .confirm(
            id: p.id,
            body: ConfirmProxyDto(challengeId: p.challengeId, code: _code.text),
          );
      messenger.showSnackBar(SnackBar(content: Text(l.helpConfirmed)));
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
    final t = Theme.of(context).textTheme;
    final pending = _pending;
    return Padding(
      padding: EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, MediaQuery.viewInsetsOf(context).bottom + Space.s4),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(pending == null ? l.helpAdd : l.helpTheirCode, style: t.titleMedium),
          const SizedBox(height: Space.s2),
          if (pending == null) ...[
            TextField(
              key: const Key('help.phone'),
              controller: _phone,
              keyboardType: TextInputType.phone,
              decoration: InputDecoration(labelText: l.helpPhone, helperText: l.helpPhoneHint),
              onChanged: (_) => setState(() {}),
            ),
            const SizedBox(height: Space.s3),
            DropdownButtonFormField<String>(
              key: const Key('help.relationship'),
              initialValue: _relationship,
              decoration: InputDecoration(labelText: l.helpTheyAre),
              items: [for (final r in relationships) DropdownMenuItem(value: r, child: Text(relationshipText(l, r)))],
              onChanged: (v) => setState(() => _relationship = v ?? _relationship),
            ),
            const SizedBox(height: Space.s4),
            FilledButton(
              key: const Key('help.send'),
              onPressed: _phone.text.trim().isEmpty || _busy ? null : _send,
              child: Text(l.helpSendCode),
            ),
          ] else ...[
            Text(l.helpCodeHint, style: t.bodyMedium),
            const SizedBox(height: Space.s3),
            TextField(
              key: const Key('help.code'),
              controller: _code,
              keyboardType: TextInputType.number,
              maxLength: 6,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              decoration: InputDecoration(labelText: l.helpTheirCode),
              onChanged: (_) => setState(() {}),
            ),
            const SizedBox(height: Space.s3),
            FilledButton(
              key: const Key('help.confirm'),
              onPressed: _code.text.length == 6 && !_busy ? _confirm : null,
              child: Text(l.confirm),
            ),
          ],
          if (_error != null) ...[const SizedBox(height: Space.s3), NoticeBox(text: _error!, tone: NoticeTone.bad)],
        ],
      ),
    );
  }
}

/// Above the tab bar while the customer acts for a relative, with the way back.
class ActingBanner extends ConsumerWidget {
  const ActingBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final who = ref.watch(actingForProvider);
    if (who == null) return const SizedBox.shrink();
    final l = context.l10n;
    final c = context.colors;
    return Material(
      key: const Key('acting.banner'),
      color: c.accentSoft,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(Space.s4, Space.s2, Space.s2, Space.s2),
        child: Row(
          children: [
            Icon(Icons.family_restroom_outlined, size: 18, color: c.accentText),
            const SizedBox(width: Space.s2),
            Expanded(
              child: Text(l.helpActing(who.name), style: TextStyle(color: c.accentText)),
            ),
            TextButton(
              key: const Key('acting.back'),
              onPressed: () {
                ref.read(actingForProvider.notifier).set(null);
                context.go('/profile');
              },
              child: Text(l.helpBack),
            ),
          ],
        ),
      ),
    );
  }
}
