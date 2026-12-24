import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../core/net/problem.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/errors.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../data.dart';

// Turns on the Ekub screen: the open draw, trading turns, the payment-state words of a round and
// each member's paying record. The same words as the website (apps/web/src/lib/turns.ts).

final drawsProvider = FutureProvider.autoDispose.family<DrawsResponse, String>(
  (ref, id) => sessionApi(ref).ekubMembers.drawList(id: id),
);

final swapsProvider = FutureProvider.autoDispose.family<List<SwapResponse>, String>(
  (ref, id) => sessionApi(ref).swaps.list(id: id),
);

/// "3 paid · 1 being checked · 1 late · 2 to pay"; empty parts are left out.
String stateLine(AppLocalizations l, RoundStateCounts s) => [
  if (s.paid > 0) l.stateLinePaid('${s.paid}'),
  if (s.checking > 0) l.stateLineChecking('${s.checking}'),
  if (s.late > 0) l.stateLineLate('${s.late}'),
  if (s.due > 0) l.stateLineDue('${s.due}'),
].join(' · ');

/// One person's payment in a round, in words; null when the API sent no state.
String? obligationStateText(AppLocalizations l, String? state) => switch (state) {
  'PAID' => null,
  'CHECKING' => l.stateChecking,
  'LATE' => l.lateWord,
  'DUE' || 'UPCOMING' => l.notYet,
  'EXCUSED' => l.stateExcused,
  _ => null,
};

String trustLevelText(AppLocalizations l, String level) => switch (level) {
  'EXCELLENT' => l.trustExcellent,
  'GOOD' => l.trustGood,
  'FAIR' => l.trustFair,
  'LOW' => l.trustLow,
  _ => l.trustNew,
};

String trustRecordText(AppLocalizations l, TrustResponse t) => l.trustRecord('${t.onTime}', '${t.late}', '${t.missed}');

/// "Trusted payer", or how the member usually pays; the record is read out with it.
class TrustChip extends StatelessWidget {
  const TrustChip(this.trust, {super.key});

  final TrustResponse trust;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final record = trustRecordText(l, trust);
    if (trust.trustedPayer) {
      return Semantics(
        label: '${l.trustedPayer}. $record',
        excludeSemantics: true,
        child: Container(
          key: const Key('trust.trusted'),
          padding: const EdgeInsets.symmetric(horizontal: Space.s2, vertical: 2),
          decoration: BoxDecoration(color: c.goodSoft, borderRadius: BorderRadius.circular(Radii.sm)),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              GlyphIcon(Glyph.verified, size: 14, color: c.good),
              const SizedBox(width: 4),
              Text(
                l.trustedPayer,
                style: t.labelSmall?.copyWith(color: c.good, fontWeight: FontWeight.w600),
              ),
            ],
          ),
        ),
      );
    }
    final color = switch (trust.level) {
      'EXCELLENT' || 'GOOD' => c.good,
      'LOW' => c.bad,
      _ => c.ink3,
    };
    return Semantics(
      label: '${trustLevelText(l, trust.level)}. $record',
      excludeSemantics: true,
      child: Text(trustLevelText(l, trust.level), style: t.labelSmall?.copyWith(color: color)),
    );
  }
}

/// RANDOM_DRAW Ekubs: the organiser holds the draw once every place is taken and confirmed; the
/// seed and every ticket are shown so anyone can check that nobody chose the order.
class DrawPanel extends ConsumerWidget {
  const DrawPanel(this.g, {super.key});

  final GroupResponse g;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final locale = Localizations.localeOf(context).languageCode;
    final d = ref.watch(drawsProvider(g.id)).value;
    if (d == null || d.method != 'RANDOM_DRAW') return const SizedBox.shrink();
    final last = d.draws.firstOrNull;
    return Padding(
      key: const Key('draw.panel'),
      padding: const EdgeInsets.only(bottom: Space.s4),
      child: Panel(
        padding: const EdgeInsets.all(Space.s4),
        divided: false,
        children: [
          Text(l.drawTitle, style: t.titleSmall),
          const SizedBox(height: Space.s1),
          Text(l.drawIntro, style: t.bodySmall),
          const SizedBox(height: Space.s3),
          if (last != null) ...[
            Text(l.drawHeld(formatDateTime(last.drawnAt, locale)), style: t.bodySmall),
            const SizedBox(height: Space.s2),
            for (final r in [...last.result]..sort((a, b) => a.position.compareTo(b.position)))
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Row(
                  children: [
                    Container(
                      width: 32,
                      height: 32,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(color: c.sunken, borderRadius: BorderRadius.circular(Radii.md)),
                      child: Text('${r.position}', style: t.labelLarge),
                    ),
                    const SizedBox(width: Space.s3),
                    Expanded(child: Text(r.displayName)),
                    Text('${r.ticket.substring(0, r.ticket.length.clamp(0, 10))}…', style: _mono(t, c)),
                  ],
                ),
              ),
            Theme(
              data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
              child: ExpansionTile(
                key: const Key('draw.check'),
                tilePadding: EdgeInsets.zero,
                childrenPadding: const EdgeInsets.only(bottom: Space.s2),
                title: Text(l.drawCheck, style: t.labelLarge),
                expandedCrossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(d.howToCheck, style: t.bodySmall),
                  const SizedBox(height: Space.s2),
                  Text(l.drawSeed, style: t.labelSmall),
                  SelectableText(last.seed, style: _mono(t, c)),
                ],
              ),
            ),
          ] else if (d.canDraw) ...[
            Text(l.drawReady),
            const SizedBox(height: Space.s3),
            FilledButton(key: const Key('draw.hold'), onPressed: () => _hold(context, ref), child: Text(l.drawHold)),
          ] else
            Text(l.drawWaiting, style: t.bodySmall),
        ],
      ),
    );
  }

  static TextStyle? _mono(TextTheme t, EkubColors c) =>
      t.bodySmall?.copyWith(fontFamily: 'monospace', color: c.ink3, fontSize: 12);

  Future<void> _hold(BuildContext context, WidgetRef ref) async {
    final l = context.l10n;
    if (!await confirmDialog(context, l.drawHold, l.drawHoldConfirm, action: l.drawHold)) return;
    if (!context.mounted) return;
    final ok = await runCommand(
      context,
      () => ref.read(commandsProvider).run('EkubMembers_drawHold', {
        'id': g.id,
      }, (key) => ref.read(apiProvider).ekubMembers.drawHold(id: g.id, idempotencyKey: key)),
    );
    if (ok) {
      ref
        ..invalidate(drawsProvider(g.id))
        ..invalidate(ekubProvider(g.id))
        ..invalidate(membersProvider(g.id))
        ..invalidate(roundsProvider(g.id));
    }
  }
}

/// Why the API refused a swap, in the member's language.
String swapProblemText(AppLocalizations l, Object e) {
  final p = ApiProblem.from(e);
  final reason = p.code == 'SWAP_NOT_ALLOWED' ? p.extensions['reason'] : null;
  return switch (reason) {
    'GROUP_STATE' => l.swapNoGroupState,
    'NO_TURN_YET' => l.swapNoTurnYet,
    'ASK_FOR_AN_EARLIER_TURN' => l.swapOnlyEarlier,
    'SAME_MEMBER' => l.swapSameMember,
    'TURNS_CHANGED' => l.swapTurnsChanged,
    'PAYOUT_STARTED' => l.swapPayoutStarted,
    _ => problemText(l, e),
  };
}

String swapStatusText(AppLocalizations l, String status) => switch (status) {
  'AWAITING_MEMBER' => l.swapAwaitingMember,
  'AWAITING_APPROVAL' => l.swapAwaitingApproval,
  'APPROVED' => l.swapApproved,
  'DECLINED' => l.swapDeclined,
  'REJECTED' => l.swapRejected,
  'CANCELLED' => l.swapCancelled,
  _ => l.swapExpired,
};

const _open = {'AWAITING_MEMBER', 'AWAITING_APPROVAL'};

/// Trading turns: a member with a later turn asks one with an earlier turn; if they agree, the
/// organiser (or staff, for a company Ekub) approves.
class SwapsPanel extends ConsumerWidget {
  const SwapsPanel(this.g, {super.key});

  final GroupResponse g;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final swaps = ref.watch(swapsProvider(g.id)).value ?? const <SwapResponse>[];
    final members = ref.watch(membersProvider(g.id)).value ?? const <MemberResponse>[];
    final mine = g.myMembership?.position;
    final organizer = g.myMembership?.role == 'ORGANIZER';
    final running = const {'RECRUITING', 'READY', 'ACTIVE'}.contains(g.status);
    if (g.access != 'MEMBER' || (!running && swaps.isEmpty)) return const SizedBox.shrink();
    final open = swaps.where((s) => _open.contains(s.status)).toList();
    final past = swaps.where((s) => !_open.contains(s.status)).take(5).toList();
    final earlier = members.where((m) => m.position != null && mine != null && m.position! < mine).toList()
      ..sort((a, b) => a.position!.compareTo(b.position!));
    return Padding(
      key: const Key('swaps.panel'),
      padding: const EdgeInsets.only(bottom: Space.s4),
      child: Panel(
        padding: const EdgeInsets.all(Space.s4),
        divided: false,
        children: [
          Text(l.swapsTitle, style: t.titleSmall),
          const SizedBox(height: Space.s1),
          Text(l.swapsIntro, style: t.bodySmall),
          for (final s in open) _SwapTile(s, g: g, organizer: organizer),
          if (running && mine != null && earlier.isNotEmpty) ...[
            const SizedBox(height: Space.s3),
            Align(
              alignment: Alignment.centerLeft,
              child: OutlinedButton.icon(
                key: const Key('swaps.ask'),
                onPressed: () => _ask(context, ref, earlier),
                icon: const Icon(Icons.swap_vert, size: 18),
                label: Text(l.swapAsk),
              ),
            ),
          ],
          if (mine == 1) ...[const SizedBox(height: Space.s2), Text(l.swapFirst, style: t.bodySmall)],
          if (past.isNotEmpty)
            Theme(
              data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
              child: ExpansionTile(
                tilePadding: EdgeInsets.zero,
                title: Text(l.swapEarlier, style: t.labelLarge),
                children: [for (final s in past) _SwapTile(s, g: g, organizer: false)],
              ),
            ),
        ],
      ),
    );
  }

  Future<void> _ask(BuildContext context, WidgetRef ref, List<MemberResponse> earlier) async {
    final made = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _AskSwapSheet(groupId: g.id, options: earlier),
    );
    if (made == true) ref.invalidate(swapsProvider(g.id));
  }
}

class _SwapTile extends ConsumerStatefulWidget {
  const _SwapTile(this.s, {required this.g, required this.organizer});

  final SwapResponse s;
  final GroupResponse g;
  final bool organizer;

  @override
  ConsumerState<_SwapTile> createState() => _SwapTileState();
}

class _SwapTileState extends ConsumerState<_SwapTile> {
  bool _busy = false;
  String? _error;

  Future<void> _do(String operation, Object input, Future<Object?> Function(String key) send) async {
    final l = context.l10n;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(commandsProvider).run(operation, input, send);
      final id = widget.g.id;
      ref
        ..invalidate(swapsProvider(id))
        ..invalidate(membersProvider(id))
        ..invalidate(ekubProvider(id))
        ..invalidate(roundsProvider(id));
    } on Object catch (e) {
      if (mounted) setState(() => _error = swapProblemText(l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _reject() async {
    final l = context.l10n;
    final note = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => const _RejectSheet(),
    );
    if (note == null || !mounted) return;
    final s = widget.s;
    await _do(
      'Swaps_decide',
      {'id': s.id, 'decision': 'REJECT', 'note': note},
      (key) => ref
          .read(apiProvider)
          .swaps
          .decide(
            id: s.id,
            body: SwapDecisionDto(decision: 'REJECT', note: note),
            idempotencyKey: key,
          ),
    );
    if (_error == null && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.swapRejected)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final locale = Localizations.localeOf(context).languageCode;
    final s = widget.s;
    final swaps = ref.read(apiProvider).swaps;
    final open = _open.contains(s.status);
    final meta = [
      swapStatusText(l, s.status),
      if (open) l.swapUntil(formatDate(s.expiresAt, locale)),
      if (s.note != null && s.note!.isNotEmpty) '“${s.note}”',
      if (s.decisionNote != null && s.decisionNote!.isNotEmpty) s.decisionNote!,
    ].join(' · ');
    final buttons = <Widget>[
      if (s.status == 'AWAITING_MEMBER' && s.youAre == 'COUNTERPART') ...[
        FilledButton(
          key: Key('swap.agree.${s.id}'),
          onPressed: _busy
              ? null
              : () => _do('Swaps_respond', {
                  'id': s.id,
                  'accept': true,
                }, (key) => swaps.respond(id: s.id, body: RespondSwapDto(accept: true), idempotencyKey: key)),
          child: Text(l.swapAgree),
        ),
        OutlinedButton(
          key: Key('swap.keep.${s.id}'),
          onPressed: _busy
              ? null
              : () => _do('Swaps_respond', {
                  'id': s.id,
                  'accept': false,
                }, (key) => swaps.respond(id: s.id, body: RespondSwapDto(accept: false), idempotencyKey: key)),
          child: Text(l.swapKeep),
        ),
      ],
      if (s.status == 'AWAITING_MEMBER' && s.youAre == 'REQUESTER')
        TextButton(
          key: Key('swap.withdraw.${s.id}'),
          onPressed: _busy
              ? null
              : () => _do('Swaps_cancel', {'id': s.id}, (key) => swaps.cancel(id: s.id, idempotencyKey: key)),
          child: Text(l.swapWithdraw),
        ),
      if (s.status == 'AWAITING_APPROVAL' && widget.organizer && s.approver == 'ORGANIZER') ...[
        FilledButton(
          key: Key('swap.approve.${s.id}'),
          onPressed: _busy
              ? null
              : () => _do(
                  'Swaps_decide',
                  {'id': s.id, 'decision': 'APPROVE'},
                  (key) => swaps.decide(
                    id: s.id,
                    body: SwapDecisionDto(decision: 'APPROVE'),
                    idempotencyKey: key,
                  ),
                ),
          child: Text(l.swapApprove),
        ),
        OutlinedButton(key: Key('swap.reject.${s.id}'), onPressed: _busy ? null : _reject, child: Text(l.swapReject)),
      ],
    ];
    return Padding(
      key: Key('swap.${s.id}'),
      padding: const EdgeInsets.only(top: Space.s3),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            l.swapAsks(
              s.requester.displayName,
              '${s.requester.position}',
              s.counterpart.displayName,
              '${s.counterpart.position}',
            ),
            style: t.bodyMedium,
          ),
          Text(meta, style: t.bodySmall?.copyWith(color: c.ink3)),
          if (buttons.isNotEmpty) ...[
            const SizedBox(height: Space.s2),
            Wrap(spacing: Space.s2, runSpacing: Space.s2, children: buttons),
          ],
          if (_error != null) ...[const SizedBox(height: Space.s2), NoticeBox(text: _error!, tone: NoticeTone.bad)],
        ],
      ),
    );
  }
}

class _RejectSheet extends StatefulWidget {
  const _RejectSheet();

  @override
  State<_RejectSheet> createState() => _RejectSheetState();
}

class _RejectSheetState extends State<_RejectSheet> {
  final _note = TextEditingController();

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final ok = _note.text.trim().length >= 3;
    return Padding(
      padding: EdgeInsets.fromLTRB(Space.s4, 0, Space.s4, Space.s6 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(l.swapReject, style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: Space.s3),
          TextField(
            key: const Key('swap.rejectNote'),
            controller: _note,
            maxLength: 500,
            decoration: InputDecoration(labelText: l.swapRejectWhy, counterText: ''),
            onChanged: (_) => setState(() {}),
          ),
          const SizedBox(height: Space.s4),
          FilledButton(
            key: const Key('swap.rejectSend'),
            onPressed: ok ? () => Navigator.of(context).pop(_note.text.trim()) : null,
            child: Text(l.send),
          ),
        ],
      ),
    );
  }
}

class _AskSwapSheet extends ConsumerStatefulWidget {
  const _AskSwapSheet({required this.groupId, required this.options});

  final String groupId;
  final List<MemberResponse> options;

  @override
  ConsumerState<_AskSwapSheet> createState() => _AskSwapSheetState();
}

class _AskSwapSheetState extends ConsumerState<_AskSwapSheet> {
  late String _who = widget.options.first.membershipId;
  final _note = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final l = context.l10n;
    final nav = Navigator.of(context);
    final note = _note.text.trim();
    final body = RequestSwapDto(counterpartMembershipId: _who, note: note.isEmpty ? null : note);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(commandsProvider).run('Swaps_request', {
        'id': widget.groupId,
        'counterpart': _who,
        'note': note,
      }, (key) => ref.read(apiProvider).swaps.request(id: widget.groupId, body: body, idempotencyKey: key));
      nav.pop(true);
    } on Object catch (e) {
      if (mounted) setState(() => _error = swapProblemText(l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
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
          Text(l.swapAsk, style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: Space.s3),
          DropdownButtonFormField<String>(
            key: const Key('swap.who'),
            initialValue: _who,
            decoration: InputDecoration(labelText: l.swapWho),
            items: [
              for (final m in widget.options)
                DropdownMenuItem(value: m.membershipId, child: Text(l.swapTurnOf('${m.position}', m.displayName))),
            ],
            onChanged: (v) => setState(() => _who = v ?? _who),
          ),
          const SizedBox(height: Space.s3),
          TextField(
            key: const Key('swap.note'),
            controller: _note,
            maxLength: 500,
            decoration: InputDecoration(labelText: l.swapNote, counterText: ''),
          ),
          if (_error != null) ...[const SizedBox(height: Space.s3), NoticeBox(text: _error!, tone: NoticeTone.bad)],
          const SizedBox(height: Space.s4),
          FilledButton(key: const Key('swap.send'), onPressed: _busy ? null : _send, child: Text(l.swapSend)),
        ],
      ),
    );
  }
}
