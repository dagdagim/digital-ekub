import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../shared/errors.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../../shared/words.dart';
import '../data.dart';
import '../profile/verification_screen.dart' show PhotoSlot;

const _over = {'RESOLVED', 'REJECTED', 'CLOSED', 'WITHDRAWN'};

DateTime? _date(Object? v) => v is String ? DateTime.tryParse(v) : null;

/// Problems the customer raised, or that were raised about them; and a way to report a new one.
class DisputesScreen extends ConsumerWidget {
  const DisputesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final locale = Localizations.localeOf(context).languageCode;
    final value = ref.watch(disputesProvider);
    return ScreenGuide(
      id: 'disputes',
      ready: value.hasValue,
      steps: (l) => [
        GuideStep(l.guideDisputesTitle, l.guideDisputesBody),
        GuideStep(l.guideDisputesNewTitle, l.guideDisputesNewBody, target: 'new'),
      ],
      child: Scaffold(
        appBar: AppBar(title: Text(l.disputesTitle), actions: const [GuideButton()]),
        floatingActionButton: GuideTarget(
          id: 'new',
          child: FloatingActionButton.extended(
            key: const Key('disputes.new'),
            onPressed: () async {
              final id = await showModalBottomSheet<String>(
                context: context,
                isScrollControlled: true,
                showDragHandle: true,
                builder: (_) => const OpenDisputeSheet(),
              );
              ref.invalidate(disputesProvider);
              if (id != null && context.mounted) await context.push('/disputes/$id');
            },
            icon: const Icon(Icons.report_outlined),
            label: Text(l.disputeNew),
          ),
        ),
        body: RefreshIndicator(
          onRefresh: () async => ref.invalidate(disputesProvider),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, 96),
            children: [
              const OfflineBanner(),
              Text(l.disputesIntro, style: Theme.of(context).textTheme.bodyMedium),
              const SizedBox(height: Space.s4),
              AsyncBody(
                value: value,
                onRetry: () => ref.invalidate(disputesProvider),
                isEmpty: (d) => rowsOf(d).isEmpty,
                empty: Panel(
                  children: [EmptyState(icon: Icons.balance_outlined, text: l.disputesNone, body: l.disputesNoneBody)],
                ),
                data: (d) => Panel(
                  children: [
                    for (final x in rowsOf(d))
                      ListRow(
                        leading: LeadIcon(
                          Icons.balance_outlined,
                          tone: _over.contains(x['status']) ? (context.colors.ink2, context.colors.sunken) : null,
                        ),
                        title: Text(disputeTopic(l, '${x['category']}')),
                        subtitle: Text(
                          [
                            x['role'] == 'RAISER' ? l.disputeByYou : l.disputeAboutYou,
                            if (_date(x['createdAt']) != null) formatDate(_date(x['createdAt'])!, locale),
                            '${x['referenceCode'] ?? ''}',
                          ].join(' · '),
                        ),
                        below: StatusChip('${x['status']}'),
                        onTap: () => context.push('/disputes/${x['id']}'),
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Reports a problem: what it is about, which Ekub, what happened, and an optional photo.
class OpenDisputeSheet extends ConsumerStatefulWidget {
  const OpenDisputeSheet({super.key, this.groupId, this.payoutId, this.contributionId, this.category});

  final String? groupId, payoutId, contributionId, category;

  @override
  ConsumerState<OpenDisputeSheet> createState() => _OpenDisputeSheetState();
}

class _OpenDisputeSheetState extends ConsumerState<OpenDisputeSheet> {
  late var _category = widget.category ?? disputeTopics.first;
  late String? _group = widget.groupId;
  final _text = TextEditingController();
  String? _file;
  var _busy = false;
  String? _error;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final l = context.l10n;
    if (_text.text.trim().length < 10) {
      setState(() => _error = l.atLeastChars(10));
      return;
    }
    final body = OpenDisputeDto(
      category: _category,
      description: _text.text.trim(),
      groupId: _group,
      payoutId: widget.payoutId,
      contributionId: widget.contributionId,
      evidenceFileIds: _file == null ? null : [_file!],
    );
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final r = await ref.read(commandsProvider).run('Disputes_open', {
        'body': body.toJson(),
      }, (key) => ref.read(apiProvider).disputes.open(body: body, idempotencyKey: key));
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.disputeSent)));
      Navigator.of(context).pop(r is Map ? r['id'] as String? : null);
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
    final ekubs = ref.watch(myEkubsProvider).value?.data ?? const <GroupListItem>[];
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(Space.s4, 0, Space.s4, Space.s6),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(l.disputeNew, style: t.titleLarge),
            const SizedBox(height: Space.s4),
            DropdownButtonFormField<String>(
              initialValue: _category,
              isExpanded: true,
              decoration: InputDecoration(labelText: l.disputeWhat),
              items: [for (final c in disputeTopics) DropdownMenuItem(value: c, child: Text(disputeTopic(l, c)))],
              onChanged: (v) => setState(() => _category = v ?? _category),
            ),
            if (ekubs.isNotEmpty && widget.groupId == null) ...[
              const SizedBox(height: Space.s3),
              DropdownButtonFormField<String?>(
                initialValue: _group,
                isExpanded: true,
                decoration: InputDecoration(labelText: l.disputeWhichEkub),
                items: [
                  DropdownMenuItem(child: Text(l.disputeNoEkub)),
                  for (final g in ekubs) DropdownMenuItem(value: g.id, child: Text(g.name)),
                ],
                onChanged: (v) => setState(() => _group = v),
              ),
            ],
            const SizedBox(height: Space.s3),
            TextField(
              key: const Key('dispute.text'),
              controller: _text,
              minLines: 3,
              maxLines: 6,
              maxLength: 5000,
              decoration: InputDecoration(labelText: l.disputeTell, hintText: l.disputeTellHint),
            ),
            PhotoSlot(
              label: '${l.disputePhoto} (${l.optional})',
              hint: l.disputePhotoHint,
              purpose: 'DISPUTE_EVIDENCE',
              onReady: (id) => setState(() => _file = id),
            ),
            if (_error != null) ...[const SizedBox(height: Space.s3), NoticeBox(text: _error!, tone: NoticeTone.bad)],
            const SizedBox(height: Space.s4),
            FilledButton(
              key: const Key('dispute.send'),
              onPressed: _busy ? null : _send,
              child: Text(_busy ? l.saving : l.send),
            ),
          ],
        ),
      ),
    );
  }
}

/// One case: what was reported, the conversation with the team, files, and the decision.
class DisputeScreen extends ConsumerWidget {
  const DisputeScreen({super.key, required this.id});

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final value = ref.watch(disputeProvider(id));
    final d = value.value is Map ? value.value! as Map : null;
    return ScreenGuide(
      id: 'dispute',
      ready: value.hasValue,
      steps: (l) => [
        GuideStep(l.guideDisputeTalkTitle, l.guideDisputeTalkBody),
        GuideStep(l.guideDisputeActTitle, l.guideDisputeActBody, target: 'actions'),
      ],
      child: Scaffold(
        appBar: AppBar(
          title: Text(d == null ? '' : disputeTopic(l, '${d['category']}')),
          actions: const [GuideButton()],
        ),
        body: RefreshIndicator(
          onRefresh: () async => ref.invalidate(disputeProvider(id)),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, Space.s8),
            children: [
              AsyncBody(
                value: value,
                onRetry: () => ref.invalidate(disputeProvider(id)),
                data: (raw) => _Case(id: id, d: raw is Map ? Map<String, dynamic>.from(raw) : const {}),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Case extends ConsumerWidget {
  const _Case({required this.id, required this.d});

  final String id;
  final Map<String, dynamic> d;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final locale = Localizations.localeOf(context).languageCode;
    final over = _over.contains(d['status']);
    final raiser = d['role'] == 'RAISER';
    final messages = rowsOf(d['messages']);
    final evidence = rowsOf(d['evidence']);
    final sla = _date(d['slaDueAt']);
    String when(Object? v) => _date(v) == null ? '' : formatDateTime(_date(v)!, locale);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Wrap(
          spacing: Space.s2,
          runSpacing: Space.s1,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            StatusChip('${d['status']}'),
            Text('${d['referenceCode'] ?? ''}', style: t.bodySmall),
            if (!over && sla != null) Text(l.disputeAnswerBy(formatDate(sla, locale)), style: t.bodySmall),
          ],
        ),
        const SizedBox(height: Space.s4),
        if (d['resolutionSummary'] is String) ...[
          NoticeBox(title: l.disputeDecision, text: d['resolutionSummary'] as String, tone: NoticeTone.good),
          const SizedBox(height: Space.s4),
        ],
        _Bubble(
          text: '${d['description'] ?? ''}',
          mine: raiser,
          meta: '${raiser ? l.you : l.otherSide} · ${when(d['createdAt'])}',
        ),
        for (final m in messages)
          _Bubble(
            text: '${m['body'] ?? ''}',
            mine: m['mine'] == true,
            meta: '${m['mine'] == true ? l.you : l.appTitle} · ${when(m['createdAt'])}',
          ),
        if (evidence.isNotEmpty)
          Section(
            title: l.disputeFiles,
            child: Panel(
              children: [
                for (final e in evidence)
                  ListRow(
                    leading: LeadIcon(Icons.attach_file, tone: (c.ink2, c.sunken)),
                    title: Text(e['description'] as String? ?? (e['mine'] == true ? l.fileYours : l.fileTheirs)),
                    subtitle: Text(when(e['createdAt'])),
                  ),
              ],
            ),
          ),
        if (!over) ...[
          const SizedBox(height: Space.s4),
          GuideTarget(
            id: 'actions',
            child: Wrap(
              spacing: Space.s2,
              runSpacing: Space.s2,
              children: [
                FilledButton.icon(
                  onPressed: () => _message(context, ref),
                  icon: const Icon(Icons.chat_bubble_outline, size: 18),
                  label: Text(l.disputeWrite),
                ),
                OutlinedButton.icon(
                  onPressed: () => _file(context, ref),
                  icon: const Icon(Icons.add_photo_alternate_outlined, size: 18),
                  label: Text(l.disputeAddFile),
                ),
                if (raiser)
                  TextButton(
                    onPressed: () => _withdraw(context, ref),
                    style: TextButton.styleFrom(foregroundColor: c.bad),
                    child: Text(l.disputeWithdraw),
                  ),
              ],
            ),
          ),
        ],
      ],
    );
  }

  Future<void> _message(BuildContext context, WidgetRef ref) async {
    final l = context.l10n;
    final text = await askText(context, title: l.disputeWrite, label: l.message, maxLength: 5000, lines: 5);
    if (text == null || !context.mounted) return;
    final ok = await runCommand(
      context,
      () => ref
          .read(apiProvider)
          .disputes
          .addMessage(
            id: id,
            body: MessageDto(body: text),
          ),
      done: l.sent,
    );
    if (ok) ref.invalidate(disputeProvider(id));
  }

  Future<void> _file(BuildContext context, WidgetRef ref) async {
    final added = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _AddFile(id),
    );
    if (added ?? false) ref.invalidate(disputeProvider(id));
  }

  Future<void> _withdraw(BuildContext context, WidgetRef ref) async {
    final l = context.l10n;
    final yes = await confirmDialog(context, l.disputeWithdraw, l.disputeWithdrawHint, danger: true);
    if (!yes || !context.mounted) return;
    final ok = await runCommand(context, () => ref.read(apiProvider).disputes.withdraw(id: id));
    if (ok) {
      ref
        ..invalidate(disputeProvider(id))
        ..invalidate(disputesProvider);
    }
  }
}

class _AddFile extends ConsumerStatefulWidget {
  const _AddFile(this.id);

  final String id;

  @override
  ConsumerState<_AddFile> createState() => _AddFileState();
}

class _AddFileState extends ConsumerState<_AddFile> {
  String? _file;
  final _note = TextEditingController();

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    return Padding(
      padding: EdgeInsets.fromLTRB(Space.s4, 0, Space.s4, Space.s6 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(l.disputeAddFile, style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: Space.s4),
          PhotoSlot(
            label: l.disputePhoto,
            hint: l.disputePhotoHint,
            purpose: 'DISPUTE_EVIDENCE',
            onReady: (id) => setState(() => _file = id),
          ),
          const SizedBox(height: Space.s3),
          TextField(
            controller: _note,
            maxLength: 500,
            decoration: InputDecoration(labelText: '${l.fileWhat} (${l.optional})'),
          ),
          FilledButton(
            onPressed: _file == null
                ? null
                : () async {
                    final ok = await runCommand(
                      context,
                      () => ref
                          .read(apiProvider)
                          .disputes
                          .addEvidence(
                            id: widget.id,
                            body: EvidenceDto(
                              fileId: _file!,
                              description: _note.text.trim().isEmpty ? null : _note.text.trim(),
                            ),
                          ),
                    );
                    if (ok && context.mounted) Navigator.of(context).pop(true);
                  },
            child: Text(l.disputeAddToCase),
          ),
        ],
      ),
    );
  }
}

class _Bubble extends StatelessWidget {
  const _Bubble({required this.text, required this.mine, required this.meta});

  final String text, meta;
  final bool mine;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    return Align(
      alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.8),
        child: Container(
          margin: const EdgeInsets.only(bottom: Space.s3),
          padding: const EdgeInsets.fromLTRB(Space.s3, Space.s3, Space.s3, Space.s2),
          decoration: BoxDecoration(
            color: mine ? c.goldSoft : c.surface,
            border: Border.all(color: mine ? c.goldSoft : c.line),
            borderRadius: BorderRadius.only(
              topLeft: const Radius.circular(Radii.lg),
              topRight: const Radius.circular(Radii.lg),
              bottomLeft: Radius.circular(mine ? Radii.lg : 4),
              bottomRight: Radius.circular(mine ? 4 : Radii.lg),
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(text, style: t.bodyMedium?.copyWith(color: c.ink)),
              const SizedBox(height: Space.s1),
              Text(meta, style: t.labelSmall?.copyWith(color: c.ink3)),
            ],
          ),
        ),
      ),
    );
  }
}
