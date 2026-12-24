import 'dart:async';

import 'package:api_client/api_client.dart';
import 'package:flutter/services.dart' show HapticFeedback;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/lite_mode.dart';
import '../../app/providers.dart';
import '../../core/auth/device.dart' show newUuid;
import '../../l10n/app_localizations.dart';
import '../../shared/errors.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../data.dart';

/// Longest message, as the API allows.
const chatMaxLength = 1000;

/// The Ekub's group chat: members talk, and the app posts what happens (payments, draws, payouts,
/// new members) as cards between the messages. New messages arrive every few seconds while the
/// chat is open; sending shows at once and is retried safely (one message per send).
class ChatScreen extends ConsumerStatefulWidget {
  const ChatScreen({super.key, required this.groupId});

  final String groupId;

  @override
  ConsumerState<ChatScreen> createState() => _ChatScreenState();
}

class _Pending {
  _Pending(this.clientId, this.body);

  final String clientId;
  final String body;
  bool failed = false;
}

class _ChatScreenState extends ConsumerState<ChatScreen> {
  final _messages = <ChatMessageResponse>[];
  final _pending = <_Pending>[];
  final _input = TextEditingController();
  final _scroll = ScrollController();
  Timer? _poll;
  bool _loading = true;
  bool _hasOlder = false;
  bool _loadingOlder = false;
  bool _canSend = false;
  Object? _error;
  String? _lastRead;

  ChatApi get _api => ref.read(apiProvider).chat;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(_onScroll);
    _loadLatest();
  }

  @override
  void dispose() {
    _poll?.cancel();
    _input.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Duration get _every => ref.read(liteModeProvider) ? const Duration(seconds: 10) : const Duration(seconds: 3);

  Future<void> _loadLatest() async {
    try {
      final page = await _api.list(id: widget.groupId);
      if (!mounted) return;
      setState(() {
        _messages
          ..clear()
          ..addAll(page.messages);
        _hasOlder = page.hasOlder;
        _canSend = page.canSend;
        _lastRead = page.lastReadId;
        _loading = false;
        _error = null;
      });
      await _markRead();
    } on Object catch (e) {
      if (mounted) {
        setState(() {
          _error = e;
          _loading = false;
        });
      }
    }
    _schedulePoll();
  }

  void _schedulePoll() {
    _poll?.cancel();
    if (mounted) _poll = Timer(_every, _pollNew);
  }

  Future<void> _pollNew() async {
    if (!mounted) return;
    final newest = _messages.isEmpty ? null : _messages.last.id;
    if (newest == null) return _loadLatest();
    try {
      final page = await _api.list(id: widget.groupId, after: newest);
      if (!mounted) return;
      final fresh = page.messages.where((m) => !_messages.any((x) => x.id == m.id)).toList();
      if (fresh.isNotEmpty) {
        setState(() {
          _messages.addAll(fresh);
          _canSend = page.canSend;
        });
        if (fresh.any((m) => !m.mine)) unawaited(HapticFeedback.selectionClick());
        await _markRead();
      }
    } on Object {
      // A missed poll is tried again on the next tick.
    }
    _schedulePoll();
  }

  Future<void> _onScroll() async {
    // The list is reversed: the oldest messages are at the far end.
    if (!_hasOlder || _loadingOlder || _messages.isEmpty) return;
    if (_scroll.position.pixels < _scroll.position.maxScrollExtent - 300) return;
    setState(() => _loadingOlder = true);
    try {
      final page = await _api.list(id: widget.groupId, before: _messages.first.id);
      if (!mounted) return;
      setState(() {
        _messages.insertAll(0, page.messages.where((m) => !_messages.any((x) => x.id == m.id)));
        _hasOlder = page.hasOlder;
      });
    } on Object {
      // Scrolling up again tries again.
    } finally {
      if (mounted) setState(() => _loadingOlder = false);
    }
  }

  Future<void> _markRead() async {
    final newest = _messages.isEmpty ? null : _messages.last.id;
    if (newest == null || newest == _lastRead) return;
    _lastRead = newest;
    try {
      await _api.read(
        id: widget.groupId,
        body: ChatReadDto(messageId: newest),
      );
      ref.invalidate(ekubProvider(widget.groupId));
    } on Object {
      // The badge catches up next time.
    }
  }

  Future<void> _send([_Pending? retry]) async {
    final text = retry?.body ?? _input.text.trim();
    if (text.isEmpty) return;
    final p = retry ?? _Pending(newUuid(), text);
    setState(() {
      p.failed = false;
      if (retry == null) {
        _pending.add(p);
        _input.clear();
      }
    });
    unawaited(HapticFeedback.lightImpact());
    if (_scroll.hasClients) unawaited(_scroll.animateTo(0, duration: Motion.base, curve: Motion.enter));
    try {
      final m = await _api.send(
        id: widget.groupId,
        body: SendChatMessageDto(body: p.body, clientId: p.clientId),
      );
      if (!mounted) return;
      setState(() {
        _pending.remove(p);
        if (!_messages.any((x) => x.id == m.id)) _messages.add(m);
      });
      _lastRead = m.id;
    } on Object catch (e) {
      if (!mounted) return;
      setState(() => p.failed = true);
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(problemText(context.l10n, e))));
    }
  }

  Future<void> _remove(ChatMessageResponse m) async {
    final l = context.l10n;
    if (!await confirmDialog(context, l.chatRemove, l.chatRemoveConfirm, action: l.chatRemove)) return;
    if (!mounted) return;
    final ok = await runCommand(context, () => _api.remove(id: widget.groupId, messageId: m.id));
    if (ok) await _loadLatest();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final g = ref.watch(ekubProvider(widget.groupId)).value;
    final moderator = const {'ORGANIZER', 'GROUP_ADMIN'}.contains(g?.myMembership?.role);
    final items = _buildItems(l, Localizations.localeOf(context).languageCode);
    return Scaffold(
      backgroundColor: c.canvas,
      appBar: AppBar(
        titleSpacing: 0,
        title: Row(
          children: [
            _GroupBadge(name: g?.name ?? ''),
            const SizedBox(width: Space.s3),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(g?.name ?? l.chatTitle, maxLines: 1, overflow: TextOverflow.ellipsis, style: t.titleMedium),
                  if (g != null) Text(l.chatMembers('${g.memberCount}'), style: t.bodySmall?.copyWith(color: c.ink3)),
                ],
              ),
            ),
          ],
        ),
      ),
      body: Column(
        children: [
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _error != null && _messages.isEmpty
                ? Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(problemText(l, _error!), textAlign: TextAlign.center),
                        const SizedBox(height: Space.s3),
                        FilledButton(onPressed: _loadLatest, child: Text(l.retry)),
                      ],
                    ),
                  )
                : ListView.builder(
                    key: const Key('chat.list'),
                    controller: _scroll,
                    reverse: true,
                    padding: const EdgeInsets.fromLTRB(Space.s3, Space.s3, Space.s3, Space.s2),
                    itemCount: items.length + 1,
                    itemBuilder: (context, i) {
                      if (i == items.length) {
                        return _loadingOlder
                            ? const Padding(
                                padding: EdgeInsets.all(Space.s3),
                                child: Center(child: CircularProgressIndicator(strokeWidth: 2)),
                              )
                            : _SafetyNote(text: l.chatSafety);
                      }
                      final item = items[items.length - 1 - i];
                      return switch (item) {
                        _Day(:final label) => _DayChip(label),
                        _Msg(:final m, :final first, :final last) => _MessageView(
                          m: m,
                          first: first,
                          last: last,
                          groupId: widget.groupId,
                          onLongPress: (m.kind == 'TEXT' && !m.deleted && (m.mine || moderator))
                              ? () => _remove(m)
                              : null,
                        ),
                        _Mine(:final p) => _PendingBubble(p: p, onRetry: () => _send(p)),
                      };
                    },
                  ),
          ),
          _Composer(controller: _input, enabled: _canSend, onSend: _send),
        ],
      ),
    );
  }

  /// Day chips between days, and runs of messages from one person grouped together.
  List<_Item> _buildItems(AppLocalizations l, String locale) {
    final out = <_Item>[];
    DateTime? day;
    for (var i = 0; i < _messages.length; i++) {
      final m = _messages[i];
      final local = m.createdAt.toLocal();
      final d = DateTime(local.year, local.month, local.day);
      if (day != d) {
        day = d;
        out.add(_Day(_dayLabel(l, d, locale)));
      }
      final prev = i > 0 ? _messages[i - 1] : null;
      final next = i + 1 < _messages.length ? _messages[i + 1] : null;
      bool same(ChatMessageResponse? o) =>
          o != null &&
          o.kind == 'TEXT' &&
          m.kind == 'TEXT' &&
          o.author?.membershipId == m.author?.membershipId &&
          o.createdAt.difference(m.createdAt).abs() < const Duration(minutes: 5);
      out.add(_Msg(m, first: !same(prev), last: !same(next)));
    }
    for (final p in _pending) {
      out.add(_Mine(p));
    }
    return out;
  }

  static String _dayLabel(AppLocalizations l, DateTime d, String locale) {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    if (d == today) return l.today;
    if (d == today.subtract(const Duration(days: 1))) return l.yesterday;
    return formatDate(d, locale);
  }
}

sealed class _Item {}

class _Day extends _Item {
  _Day(this.label);

  final String label;
}

class _Msg extends _Item {
  _Msg(this.m, {required this.first, required this.last});

  final ChatMessageResponse m;
  final bool first;
  final bool last;
}

class _Mine extends _Item {
  _Mine(this.p);

  final _Pending p;
}

class _GroupBadge extends StatelessWidget {
  const _GroupBadge({required this.name});

  final String name;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 38,
      height: 38,
      alignment: Alignment.center,
      decoration: const BoxDecoration(
        shape: BoxShape.circle,
        gradient: RadialGradient(
          center: Alignment(-0.4, -0.5),
          colors: [Color(0xFFFFE08A), Color(0xFFFFC72C), Color(0xFFD9A300)],
        ),
      ),
      child: Text(
        name.trim().isEmpty ? '·' : name.trim().characters.first.toUpperCase(),
        style: const TextStyle(fontWeight: FontWeight.w900, color: EkubColors.sunInk, fontSize: 17),
      ),
    );
  }
}

class _DayChip extends StatelessWidget {
  const _DayChip(this.label);

  final String label;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: Space.s3),
      child: Center(
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: Space.s3, vertical: 4),
          decoration: BoxDecoration(
            color: c.surface,
            borderRadius: BorderRadius.circular(99),
            border: Border.all(color: c.line),
          ),
          child: Text(label, style: Theme.of(context).textTheme.labelSmall?.copyWith(color: c.ink3)),
        ),
      ),
    );
  }
}

class _SafetyNote extends StatelessWidget {
  const _SafetyNote({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      key: const Key('chat.safety'),
      margin: const EdgeInsets.fromLTRB(Space.s4, Space.s2, Space.s4, Space.s3),
      padding: const EdgeInsets.all(Space.s3),
      decoration: BoxDecoration(color: c.infoSoft, borderRadius: BorderRadius.circular(Radii.md)),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.shield_outlined, size: 18, color: c.info),
          const SizedBox(width: Space.s2),
          Expanded(
            child: Text(text, style: Theme.of(context).textTheme.bodySmall?.copyWith(color: c.info)),
          ),
        ],
      ),
    );
  }
}

/// A member's message as a bubble, or one of the app's event cards.
class _MessageView extends StatelessWidget {
  const _MessageView({
    required this.m,
    required this.first,
    required this.last,
    required this.groupId,
    this.onLongPress,
  });

  final ChatMessageResponse m;
  final bool first;
  final bool last;
  final String groupId;
  final VoidCallback? onLongPress;

  @override
  Widget build(BuildContext context) {
    final event = m.event;
    if (m.kind == 'EVENT' && event is Map) {
      return EnterUp(
        child: ChatEventCard(event: event.cast<String, Object?>(), groupId: groupId),
      );
    }
    return _Bubble(
      mine: m.mine,
      author: first && !m.mine ? m.author?.displayName : null,
      role: m.author?.role,
      showAvatar: last && !m.mine,
      avatarName: m.author?.displayName ?? '',
      text: m.deleted ? null : m.body,
      time: m.createdAt,
      tailTop: first,
      onLongPress: onLongPress,
    );
  }
}

class _Bubble extends StatelessWidget {
  const _Bubble({
    required this.mine,
    required this.author,
    required this.role,
    required this.showAvatar,
    required this.avatarName,
    required this.text,
    required this.time,
    required this.tailTop,
    this.status,
    this.onLongPress,
  });

  final bool mine;
  final String? author;
  final String? role;
  final bool showAvatar;
  final String avatarName;

  /// null: removed.
  final String? text;
  final DateTime time;
  final bool tailTop;
  final Widget? status;
  final VoidCallback? onLongPress;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final bg = mine ? c.accent : c.surface;
    final fg = mine ? c.accentInk : c.ink;
    final (nameColor, _) = avatarTone(context, avatarName.codeUnits.fold(0, (h, u) => (h * 31 + u) & 0x7fffffff));
    const r = Radius.circular(18);
    const tight = Radius.circular(6);
    final radius = BorderRadius.only(
      topLeft: !mine && tailTop ? tight : r,
      topRight: mine && tailTop ? tight : r,
      bottomLeft: r,
      bottomRight: r,
    );
    final hhmm = TimeOfDay.fromDateTime(time.toLocal()).format(context);
    final bubble = GestureDetector(
      onLongPress: onLongPress,
      child: Container(
        constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.76),
        padding: const EdgeInsets.fromLTRB(Space.s3, Space.s2, Space.s3, 6),
        decoration: BoxDecoration(
          color: bg,
          borderRadius: radius,
          border: mine ? null : Border.all(color: c.line),
          boxShadow: dark
              ? null
              : [BoxShadow(color: c.ink.withValues(alpha: 0.05), blurRadius: 8, offset: const Offset(0, 2))],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (author != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 2),
                child: Text(
                  role == 'ORGANIZER' ? '$author · ${l.chatOrganizer}' : author!,
                  style: t.labelMedium?.copyWith(
                    color: dark ? Color.lerp(nameColor, Colors.white, 0.35) : nameColor,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            Wrap(
              alignment: WrapAlignment.end,
              crossAxisAlignment: WrapCrossAlignment.end,
              spacing: Space.s2,
              children: [
                Text(
                  text ?? l.chatRemoved,
                  style: t.bodyLarge?.copyWith(
                    color: text == null ? fg.withValues(alpha: 0.6) : fg,
                    fontStyle: text == null ? FontStyle.italic : null,
                    height: 1.3,
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.only(top: 4),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(hhmm, style: t.labelSmall?.copyWith(color: fg.withValues(alpha: 0.6), fontSize: 11)),
                      if (status != null) ...[const SizedBox(width: 3), status!],
                    ],
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
    return Padding(
      padding: EdgeInsets.only(top: tailTop ? Space.s2 : 2),
      child: Row(
        mainAxisAlignment: mine ? MainAxisAlignment.end : MainAxisAlignment.start,
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          if (!mine) ...[
            SizedBox(width: 30, child: showAvatar ? Avatar(avatarName, size: 28) : null),
            const SizedBox(width: 6),
          ],
          Flexible(child: bubble),
        ],
      ),
    );
  }
}

class _PendingBubble extends StatelessWidget {
  const _PendingBubble({required this.p, required this.onRetry});

  final _Pending p;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        Opacity(
          opacity: p.failed ? 0.6 : 0.85,
          child: _Bubble(
            mine: true,
            author: null,
            role: null,
            showAvatar: false,
            avatarName: '',
            text: p.body,
            time: DateTime.now(),
            tailTop: true,
            status: Icon(
              p.failed ? Icons.error_outline : Icons.schedule,
              size: 12,
              color: c.accentInk.withValues(alpha: 0.7),
            ),
          ),
        ),
        if (p.failed)
          TextButton(
            key: Key('chat.retry.${p.clientId}'),
            onPressed: onRetry,
            child: Text(l.chatNotSent, style: TextStyle(color: c.bad)),
          ),
      ],
    );
  }
}

class _Composer extends StatefulWidget {
  const _Composer({required this.controller, required this.enabled, required this.onSend});

  final TextEditingController controller;
  final bool enabled;
  final Future<void> Function() onSend;

  @override
  State<_Composer> createState() => _ComposerState();
}

class _ComposerState extends State<_Composer> {
  @override
  void initState() {
    super.initState();
    widget.controller.addListener(_changed);
  }

  @override
  void dispose() {
    widget.controller.removeListener(_changed);
    super.dispose();
  }

  void _changed() => setState(() {});

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final text = widget.controller.text;
    final ready = widget.enabled && text.trim().isNotEmpty && text.length <= chatMaxLength;
    if (!widget.enabled) {
      return SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.all(Space.s4),
          child: Text(l.chatReadOnly, textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodySmall),
        ),
      );
    }
    return Container(
      decoration: BoxDecoration(
        color: c.surface,
        border: Border(top: BorderSide(color: c.line)),
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(Space.s3, Space.s2, Space.s2, Space.s2),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Expanded(
                child: TextField(
                  key: const Key('chat.input'),
                  controller: widget.controller,
                  minLines: 1,
                  maxLines: 5,
                  textCapitalization: TextCapitalization.sentences,
                  decoration: InputDecoration(
                    hintText: l.chatWrite,
                    filled: true,
                    fillColor: c.surface2,
                    isDense: true,
                    counterText: text.length > chatMaxLength - 100 ? '${text.length}/$chatMaxLength' : null,
                    contentPadding: const EdgeInsets.symmetric(horizontal: Space.s4, vertical: Space.s3),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(22),
                      borderSide: BorderSide(color: c.line),
                    ),
                    enabledBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(22),
                      borderSide: BorderSide(color: c.line),
                    ),
                    focusedBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(22),
                      borderSide: BorderSide(color: c.lineStrong, width: 1.4),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: Space.s2),
              AnimatedScale(
                scale: ready ? 1 : 0.88,
                duration: Motion.of(context, Motion.quick),
                child: Material(
                  color: ready ? c.gold : c.sunken,
                  shape: const CircleBorder(),
                  child: InkWell(
                    key: const Key('chat.send'),
                    customBorder: const CircleBorder(),
                    onTap: ready ? widget.onSend : null,
                    child: SizedBox(
                      width: 46,
                      height: 46,
                      child: Icon(
                        Icons.arrow_upward_rounded,
                        semanticLabel: l.send,
                        color: ready ? EkubColors.sunInk : c.ink3,
                      ),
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

/// What the app posted: a payment, a draw, a payout, a new member, an announcement.
class ChatEventCard extends StatelessWidget {
  const ChatEventCard({super.key, required this.event, required this.groupId});

  final Map<String, Object?> event;
  final String groupId;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    String s(String k) => (event[k] ?? '').toString();
    int n(String k) => (event[k] as num?)?.toInt() ?? 0;
    DateTime? at(String k) => event[k] is String ? DateTime.tryParse(event[k]! as String) : null;

    Widget pill(IconData icon, String text, Color fg, Color bg) => Center(
      child: Container(
        margin: const EdgeInsets.symmetric(vertical: Space.s2),
        padding: const EdgeInsets.symmetric(horizontal: Space.s3, vertical: 6),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(99)),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 15, color: fg),
            const SizedBox(width: 6),
            Flexible(
              child: Text(text, style: t.labelMedium?.copyWith(color: fg)),
            ),
          ],
        ),
      ),
    );

    Widget card({required IconData icon, required String title, String? body, Widget? action, bool gold = false}) =>
        Container(
          margin: const EdgeInsets.symmetric(vertical: Space.s2, horizontal: Space.s4),
          padding: const EdgeInsets.all(Space.s3),
          decoration: BoxDecoration(
            color: gold ? c.goldSoft : c.surface,
            borderRadius: BorderRadius.circular(Radii.md),
            border: Border.all(color: gold ? c.gold : c.line),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 34,
                height: 34,
                alignment: Alignment.center,
                decoration: BoxDecoration(color: gold ? c.gold : c.sunken, shape: BoxShape.circle),
                child: Icon(icon, size: 18, color: gold ? EkubColors.sunInk : c.ink2),
              ),
              const SizedBox(width: Space.s3),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: t.titleSmall?.copyWith(color: gold ? c.goldText : c.ink)),
                    if (body != null) ...[const SizedBox(height: 2), Text(body, style: t.bodySmall)],
                    if (action != null) ...[const SizedBox(height: Space.s2), action],
                  ],
                ),
              ),
            ],
          ),
        );

    void watch() => context.push('/ekubs/$groupId/live-draw');

    switch (s('type')) {
      case 'PAYMENT_CONFIRMED':
        final late = event['late'] == true;
        return pill(
          late ? Icons.check_circle_outline : Icons.check_circle,
          late
              ? l.chatPaidLate(s('displayName'), '${n('roundNumber')}')
              : l.chatPaid(s('displayName'), '${n('roundNumber')}'),
          late ? c.warn : c.good,
          late ? c.warnSoft : c.goodSoft,
        );
      case 'MEMBER_JOINED':
        return pill(Icons.waving_hand_outlined, l.chatJoined(s('displayName')), c.ink2, c.sunken);
      case 'ROUND_OPENED':
        final due = at('dueAt');
        return card(
          icon: Icons.event_available_rounded,
          title: l.chatRoundOpened('${n('roundNumber')}'),
          body: due == null ? null : l.chatDueBy(formatDateTime(due, locale)),
        );
      case 'ROUND_COMPLETED':
        final who = event['recipient'] as String?;
        return card(
          icon: Icons.savings_rounded,
          gold: true,
          title: who == null ? l.chatRoundDone('${n('roundNumber')}') : l.chatPotTo(who, '${n('roundNumber')}'),
        );
      case 'EKUB_COMPLETED':
        return card(icon: Icons.celebration_rounded, gold: true, title: l.chatEkubDone);
      case 'ANNOUNCEMENT':
        return card(icon: Icons.campaign_rounded, title: l.chatAnnouncement, body: s('title'));
      case 'LIVE_DRAW_ANNOUNCED':
        final when = at('startsAt');
        return card(
          icon: Icons.live_tv_rounded,
          gold: true,
          title: when == null ? l.liveDrawTitle : l.liveDrawAt(formatDateTime(when, locale)),
          body: l.liveDrawTogether,
          action: FilledButton.icon(
            onPressed: watch,
            icon: const Icon(Icons.play_arrow_rounded),
            label: Text(l.liveDrawWatch),
          ),
        );
      case 'LIVE_DRAW_CANCELLED':
        return pill(Icons.event_busy_rounded, l.liveDrawCancelled, c.ink2, c.sunken);
      case 'LIVE_DRAW_FAILED':
        return pill(Icons.error_outline, l.liveDrawFailedShort, c.warn, c.warnSoft);
      case 'DRAW_HELD':
        final reveal = at('revealAt');
        final turns =
            (event['turns'] as List? ?? const [])
                .whereType<Map<Object?, Object?>>()
                .map((m) => (position: (m['position'] as num?)?.toInt() ?? 0, name: '${m['displayName'] ?? ''}'))
                .toList()
              ..sort((a, b) => a.position.compareTo(b.position));
        // A live draw keeps the order back until the phones have shown it.
        final hidden = reveal != null && DateTime.now().isBefore(reveal.add(Duration(seconds: 4 * turns.length + 3)));
        return card(
          icon: Icons.casino_rounded,
          gold: true,
          title: l.chatDrawn,
          body: hidden ? l.liveDrawTogether : turns.take(6).map((x) => '${x.position}. ${x.name}').join('\n'),
          action: event['live'] == true
              ? OutlinedButton.icon(
                  onPressed: watch,
                  icon: Icon(hidden ? Icons.play_arrow_rounded : Icons.replay_rounded, size: 18),
                  label: Text(hidden ? l.liveDrawWatch : l.liveDrawReplay),
                )
              : null,
        );
      default:
        return const SizedBox.shrink();
    }
  }
}
