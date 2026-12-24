import 'dart:async';
import 'dart:convert' show utf8;
import 'dart:math' as math;

import 'package:api_client/api_client.dart';
import 'package:crypto/crypto.dart' show sha256;
import 'package:flutter/scheduler.dart' show Ticker;
import 'package:flutter/services.dart' show HapticFeedback, SystemUiOverlayStyle;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/errors.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../data.dart';
import 'turns.dart' show drawsProvider;

/// The latest live draw of an Ekub, with the server's clock.
final liveDrawProvider = FutureProvider.autoDispose.family<LiveDrawStateResponse, String>(
  (ref, id) => sessionApi(ref).ekubMembers.liveDraw(id: id),
);

/// How long the name reel spins before it lands on each turn.
const _spinMs = 2600;

/// Checks a draw on this phone: the seed matches the fingerprint published before the draw, and
/// every ticket (SHA-256 of "seed:membershipId"), sorted, gives exactly the turns shown.
({bool seedMatches, bool orderMatches}) verifyDraw(DrawResponse d, String? commitment) {
  final seedMatches = commitment == null || sha256.convert(utf8.encode(d.seed)).toString() == commitment;
  final tickets = [
    for (final r in d.result)
      (id: r.membershipId, ticket: sha256.convert(utf8.encode('${d.seed}:${r.membershipId}')).toString()),
  ]..sort((a, b) => a.ticket.compareTo(b.ticket));
  final free = [...d.positions]..sort();
  var orderMatches = tickets.length == free.length;
  for (var i = 0; orderMatches && i < tickets.length; i++) {
    final shown = d.result.firstWhere((r) => r.membershipId == tickets[i].id);
    orderMatches = shown.position == free[i] && shown.ticket == tickets[i].ticket;
  }
  return (seedMatches: seedMatches, orderMatches: orderMatches);
}

/// Every member watches the draw together. Before it starts: a countdown, who is in it and the
/// fingerprint of the secret number. At the start the number is revealed and the turns land one
/// by one on a reel, at the same moment on every phone (the server's clock decides). Afterwards
/// the phone checks the draw itself and shows that it adds up.
class LiveDrawScreen extends ConsumerStatefulWidget {
  const LiveDrawScreen({super.key, required this.groupId});

  final String groupId;

  @override
  ConsumerState<LiveDrawScreen> createState() => _LiveDrawScreenState();
}

class _LiveDrawScreenState extends ConsumerState<LiveDrawScreen> with SingleTickerProviderStateMixin {
  late final Ticker _ticker = createTicker((_) => _onFrame());
  Timer? _poll;
  Timer? _tick;
  LiveDrawStateResponse? _state;
  Object? _error;

  /// server time − phone time.
  Duration _offset = Duration.zero;

  /// Replays start the reveal from this moment instead of the server's.
  DateTime? _replayFrom;
  int _landed = -1;

  DateTime get _now => DateTime.now().add(_offset);

  @override
  void initState() {
    super.initState();
    _load();
    _tick = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() {});
      _maybePoll();
    });
  }

  @override
  void dispose() {
    _poll?.cancel();
    _tick?.cancel();
    _ticker.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final sent = DateTime.now();
    try {
      final s = await ref.read(apiProvider).ekubMembers.liveDraw(id: widget.groupId);
      if (!mounted) return;
      final rtt = DateTime.now().difference(sent);
      setState(() {
        _state = s;
        _error = null;
        _offset = s.serverTime.difference(sent.add(rtt ~/ 2));
      });
      if (s.live?.status == 'HELD') {
        ref
          ..invalidate(drawsProvider(widget.groupId))
          ..invalidate(ekubProvider(widget.groupId))
          ..invalidate(membersProvider(widget.groupId));
      }
      _syncTicker();
    } on Object catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  /// Asks again every few seconds around the start, and now and then while waiting.
  void _maybePoll() {
    final live = _state?.live;
    if (live == null || live.status != 'SCHEDULED' || (_poll?.isActive ?? false)) return;
    final untilStart = live.startsAt.difference(_now);
    final wait = untilStart > const Duration(minutes: 2)
        ? const Duration(seconds: 30)
        : untilStart > Duration.zero
        ? const Duration(seconds: 5)
        : const Duration(milliseconds: 1500);
    _poll = Timer(wait, _load);
  }

  DateTime? get _revealStart => _replayFrom ?? _state?.live?.revealAt;

  int get _stepMs => _state?.live?.revealStepMs.toInt() ?? 3500;

  int get _turns => _state?.live?.draw?.result.length ?? 0;

  bool get _revealing {
    final start = _revealStart;
    if (start == null || _state?.live?.draw == null) return false;
    final elapsed = _now.difference(start).inMilliseconds;
    return elapsed < _turns * _stepMs + _spinMs;
  }

  void _syncTicker() {
    final run = _revealing && Motion.on(context);
    if (run && !_ticker.isActive) _ticker.start();
    if (!run && _ticker.isActive) _ticker.stop();
  }

  void _onFrame() {
    if (!mounted) return;
    final landed = _landedCount() - 1;
    if (landed > _landed) {
      _landed = landed;
      unawaited(HapticFeedback.mediumImpact());
    }
    setState(() {});
    _syncTicker();
  }

  /// How many turns have landed by now.
  int _landedCount() {
    final start = _revealStart;
    if (start == null || !Motion.on(context)) return _turns;
    final elapsed = _now.difference(start).inMilliseconds;
    if (elapsed < 0) return 0;
    return math.min(_turns, ((elapsed - _spinMs) / _stepMs).floor() + 1).clamp(0, _turns);
  }

  void _replay() {
    setState(() {
      _replayFrom = _now.add(const Duration(milliseconds: 600));
      _landed = -1;
    });
    _syncTicker();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final g = ref.watch(ekubProvider(widget.groupId)).value;
    final live = _state?.live;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: _Stage.bg,
        appBar: AppBar(
          backgroundColor: Colors.transparent,
          foregroundColor: Colors.white,
          title: Text(l.liveDrawTitle),
          actions: [
            if (live?.status == 'SCHEDULED' && g?.myMembership?.role == 'ORGANIZER' && live!.startsAt.isAfter(_now))
              TextButton(
                key: const Key('live.cancel'),
                onPressed: () => _cancel(context),
                child: Text(l.liveDrawCancel, style: const TextStyle(color: _Stage.muted)),
              ),
          ],
        ),
        body: DecoratedBox(
          decoration: const BoxDecoration(
            gradient: RadialGradient(center: Alignment(0, -0.55), radius: 1.1, colors: [Color(0xFF2A2412), _Stage.bg]),
          ),
          child: SafeArea(
            top: false,
            child: _state == null
                ? Center(
                    child: _error == null
                        ? const CircularProgressIndicator(color: _Stage.gold)
                        : _Message(text: problemText(l, _error!), action: l.retry, onAction: _load),
                  )
                : live == null
                ? _Message(text: l.liveDrawNone)
                : switch (live.status) {
                    'CANCELLED' => _Message(text: l.liveDrawCancelled),
                    'FAILED' => _Message(text: l.liveDrawFailed(_failReason(l, live.reason))),
                    'HELD' when live.draw != null => _Reveal(
                      live: live,
                      groupName: g?.name ?? '',
                      myMembershipId: g?.myMembership?.id,
                      now: _now,
                      revealStart: _revealStart!,
                      landed: _landedCount(),
                      stepMs: _stepMs,
                      onReplay: _replay,
                    ),
                    _ => _Countdown(live: live, now: _now, groupName: g?.name ?? ''),
                  },
          ),
        ),
      ),
    );
  }

  Future<void> _cancel(BuildContext context) async {
    final l = context.l10n;
    if (!await confirmDialog(context, l.liveDrawCancel, l.liveDrawCancelConfirm, action: l.liveDrawCancel)) return;
    if (!context.mounted) return;
    final ok = await runCommand(context, () => ref.read(apiProvider).ekubMembers.cancelLiveDraw(id: widget.groupId));
    if (ok) {
      ref.invalidate(drawsProvider(widget.groupId));
      await _load();
    }
  }
}

String _failReason(AppLocalizations l, String? reason) => switch (reason) {
  'NOT_FULL' => l.liveDrawWhyNotFull,
  'NOT_ALL_CONFIRMED' => l.liveDrawWhyNotConfirmed,
  'MEMBERS_CHANGED' => l.liveDrawWhyMembersChanged,
  'ALREADY_DRAWN' => l.liveDrawWhyAlreadyDrawn,
  _ => l.liveDrawWhyOther,
};

/// The stage colours: the app's ink with the pot's yellow, as on the Ekub pass.
abstract final class _Stage {
  static const bg = Color(0xFF16181D);
  static const card = Color(0xFF22252C);
  static const line = Color(0xFF353943);
  static const gold = Color(0xFFFFC72C);
  static const muted = Color(0xFFA9AFBB);
  static const good = Color(0xFF8FDCAE);
}

class _Message extends StatelessWidget {
  const _Message({required this.text, this.action, this.onAction});

  final String text;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(Space.s6),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              text,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.titleMedium?.copyWith(color: Colors.white),
            ),
            if (action != null) ...[
              const SizedBox(height: Space.s4),
              FilledButton(onPressed: onAction, child: Text(action!)),
            ],
          ],
        ),
      ),
    );
  }
}

// --------------------------------------------------------------------------------- before

class _Countdown extends StatelessWidget {
  const _Countdown({required this.live, required this.now, required this.groupName});

  final LiveDrawResponse live;
  final DateTime now;
  final String groupName;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    final left = live.startsAt.difference(now);
    final started = left <= Duration.zero;
    final total = live.startsAt.difference(live.announcedAt).inMilliseconds.clamp(1, 1 << 40);
    final share = started ? 0.0 : (left.inMilliseconds / total).clamp(0.0, 1.0);
    return ListView(
      padding: const EdgeInsets.fromLTRB(Space.s5, Space.s2, Space.s5, Space.s8),
      children: [
        Text(
          groupName,
          textAlign: TextAlign.center,
          style: t.titleMedium?.copyWith(color: _Stage.muted),
        ),
        const SizedBox(height: Space.s5),
        Center(
          child: SizedBox(
            width: 220,
            height: 220,
            child: CustomPaint(
              painter: _RingPainter(share: share, pulse: started ? (now.millisecondsSinceEpoch % 1200) / 1200 : null),
              child: Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      started ? l.liveDrawStarting : _clock(left),
                      key: const Key('live.countdown'),
                      style: (started ? t.titleLarge : t.displaySmall)?.copyWith(
                        color: Colors.white,
                        fontWeight: FontWeight.w800,
                        fontFeatures: const [FontFeature.tabularFigures()],
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      l.liveDrawAt(formatDateTime(live.startsAt, locale)),
                      style: t.bodySmall?.copyWith(color: _Stage.muted),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
        const SizedBox(height: Space.s5),
        Text(
          l.liveDrawTogether,
          textAlign: TextAlign.center,
          style: t.bodyMedium?.copyWith(color: Colors.white.withValues(alpha: 0.86)),
        ),
        const SizedBox(height: Space.s6),
        _StageCard(
          title: l.liveDrawInIt('${live.participants.length}'),
          child: Wrap(
            spacing: Space.s3,
            runSpacing: Space.s3,
            children: [
              for (final p in live.participants)
                SizedBox(
                  width: 64,
                  child: Column(
                    children: [
                      Avatar(p.displayName, size: 44),
                      const SizedBox(height: 4),
                      Text(
                        p.displayName,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        textAlign: TextAlign.center,
                        style: t.labelSmall?.copyWith(color: _Stage.muted),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: Space.s4),
        _StageCard(
          title: l.liveDrawFingerprint,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                l.liveDrawFingerprintWhy(formatDateTime(live.announcedAt, locale)),
                style: t.bodySmall?.copyWith(color: _Stage.muted),
              ),
              const SizedBox(height: Space.s2),
              _Hash(live.commitment, key: const Key('live.commitment')),
            ],
          ),
        ),
      ],
    );
  }

  static String _clock(Duration d) {
    final s = d.inSeconds;
    final h = s ~/ 3600;
    final m = (s % 3600) ~/ 60;
    final sec = s % 60;
    String two(int v) => v.toString().padLeft(2, '0');
    return h > 0 ? '$h:${two(m)}:${two(sec)}' : '${two(m)}:${two(sec)}';
  }
}

class _RingPainter extends CustomPainter {
  _RingPainter({required this.share, this.pulse});

  /// Time left, as a share of the wait.
  final double share;

  /// 0–1 while the draw is being held.
  final double? pulse;

  @override
  void paint(Canvas canvas, Size size) {
    final c = size.center(Offset.zero);
    final r = size.width / 2 - 10;
    canvas.drawCircle(c, r, Paint()..color = _Stage.card);
    canvas.drawCircle(
      c,
      r,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 10
        ..color = _Stage.line,
    );
    if (pulse != null) {
      canvas.drawCircle(
        c,
        r + 6 * pulse!,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 3
          ..color = _Stage.gold.withValues(alpha: 1 - pulse!),
      );
    }
    final sweep = 2 * math.pi * (pulse != null ? 1 : share);
    final rect = Rect.fromCircle(center: c, radius: r);
    canvas.drawArc(
      rect,
      -math.pi / 2,
      sweep,
      false,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 10
        ..strokeCap = StrokeCap.round
        ..shader = const SweepGradient(colors: [Color(0xFFFFDE7A), _Stage.gold, Color(0xFFE0A800)]).createShader(rect),
    );
    // Twelve small marks, like a watch face.
    for (var i = 0; i < 12; i++) {
      final a = -math.pi / 2 + i * math.pi / 6;
      final p1 = c + Offset(math.cos(a), math.sin(a)) * (r - 18);
      final p2 = c + Offset(math.cos(a), math.sin(a)) * (r - 24);
      canvas.drawLine(
        p1,
        p2,
        Paint()
          ..color = _Stage.muted.withValues(alpha: 0.4)
          ..strokeWidth = 2,
      );
    }
  }

  @override
  bool shouldRepaint(_RingPainter old) => old.share != share || old.pulse != pulse;
}

class _StageCard extends StatelessWidget {
  const _StageCard({required this.title, required this.child});

  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(Space.s4),
      decoration: BoxDecoration(
        color: _Stage.card,
        borderRadius: BorderRadius.circular(Radii.lg),
        border: Border.all(color: _Stage.line),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: Theme.of(context).textTheme.titleSmall?.copyWith(color: Colors.white)),
          const SizedBox(height: Space.s3),
          child,
        ],
      ),
    );
  }
}

/// A SHA-256 in four groups of sixteen, easy to compare by eye.
class _Hash extends StatelessWidget {
  const _Hash(this.hex, {super.key});

  final String hex;

  @override
  Widget build(BuildContext context) {
    final parts = [for (var i = 0; i < hex.length; i += 16) hex.substring(i, math.min(hex.length, i + 16))];
    return SelectableText(
      parts.join('\n'),
      style: const TextStyle(
        fontFamily: 'monospace',
        fontSize: 13,
        height: 1.5,
        color: _Stage.gold,
        letterSpacing: 0.6,
      ),
    );
  }
}

// --------------------------------------------------------------------------------- the reveal

class _Reveal extends StatelessWidget {
  const _Reveal({
    required this.live,
    required this.groupName,
    required this.myMembershipId,
    required this.now,
    required this.revealStart,
    required this.landed,
    required this.stepMs,
    required this.onReplay,
  });

  final LiveDrawResponse live;
  final String groupName;
  final String? myMembershipId;
  final DateTime now;
  final DateTime revealStart;
  final int landed;
  final int stepMs;
  final VoidCallback onReplay;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final d = live.draw!;
    final ordered = [...d.result]..sort((a, b) => a.position.compareTo(b.position));
    final done = landed >= ordered.length;
    final elapsed = now.difference(revealStart).inMilliseconds;
    final spinning = !done && elapsed >= 0 && Motion.on(context);
    final current = spinning ? (elapsed / stepMs).floor().clamp(0, ordered.length - 1) : null;
    final spinShare = current == null ? 1.0 : ((elapsed - current * stepMs) / _spinMs).clamp(0.0, 1.0);
    final waitingNames = ordered.skip(current ?? ordered.length).map((r) => r.displayName).toList();
    final mine = ordered.where((r) => r.membershipId == myMembershipId).firstOrNull;
    final check = verifyDraw(d, live.commitment);

    return ListView(
      padding: const EdgeInsets.fromLTRB(Space.s5, Space.s2, Space.s5, Space.s8),
      children: [
        Text(
          groupName,
          textAlign: TextAlign.center,
          style: t.titleMedium?.copyWith(color: _Stage.muted),
        ),
        const SizedBox(height: Space.s4),
        if (elapsed < 0)
          Center(
            child: Text(
              l.liveDrawStarting,
              style: t.headlineSmall?.copyWith(color: Colors.white, fontWeight: FontWeight.w800),
            ),
          )
        else if (current != null) ...[
          Text(
            l.liveDrawTurn('${ordered[current].position}'),
            textAlign: TextAlign.center,
            style: t.titleLarge?.copyWith(color: _Stage.gold, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: Space.s3),
          _NameReel(
            key: const Key('live.reel'),
            names: waitingNames,
            winner: 0,
            share: spinShare,
            seedForOrder: current,
          ),
        ] else if (mine != null)
          _YourTurn(position: mine.position.toInt())
        else
          Center(
            child: Text(
              l.liveDrawAllDrawn,
              style: t.headlineSmall?.copyWith(color: Colors.white, fontWeight: FontWeight.w800),
            ),
          ),
        const SizedBox(height: Space.s5),
        for (var i = 0; i < ordered.length && i < landed; i++)
          EnterUp(
            key: ValueKey('landed-${ordered[i].membershipId}'),
            child: _TurnRow(r: ordered[i], mine: ordered[i].membershipId == myMembershipId),
          ),
        if (done) ...[
          const SizedBox(height: Space.s4),
          _StageCard(
            title: l.liveDrawChecked,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _CheckLine(ok: check.seedMatches, text: l.liveDrawSeedMatches, key: const Key('live.check.seed')),
                const SizedBox(height: Space.s2),
                _CheckLine(ok: check.orderMatches, text: l.liveDrawOrderMatches, key: const Key('live.check.order')),
                const SizedBox(height: Space.s3),
                Text(l.drawSeed, style: t.labelSmall?.copyWith(color: _Stage.muted)),
                const SizedBox(height: 4),
                _Hash(d.seed),
              ],
            ),
          ),
          const SizedBox(height: Space.s4),
          Center(
            child: OutlinedButton.icon(
              key: const Key('live.replay'),
              style: OutlinedButton.styleFrom(
                foregroundColor: Colors.white,
                side: const BorderSide(color: _Stage.line),
              ),
              onPressed: onReplay,
              icon: const Icon(Icons.replay, size: 18),
              label: Text(l.liveDrawReplay),
            ),
          ),
        ],
      ],
    );
  }
}

class _CheckLine extends StatelessWidget {
  const _CheckLine({super.key, required this.ok, required this.text});

  final bool ok;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(ok ? Icons.verified : Icons.error_outline, size: 18, color: ok ? _Stage.good : const Color(0xFFFF9B90)),
        const SizedBox(width: Space.s2),
        Expanded(
          child: Text(text, style: Theme.of(context).textTheme.bodySmall?.copyWith(color: Colors.white)),
        ),
      ],
    );
  }
}

/// A slot-machine window of names: it spins fast, slows down and stops on the winner.
class _NameReel extends StatelessWidget {
  const _NameReel({
    super.key,
    required this.names,
    required this.winner,
    required this.share,
    required this.seedForOrder,
  });

  final List<String> names;
  final int winner;

  /// 0 → 1 through the spin.
  final double share;

  /// Changes the order the names pass in from turn to turn.
  final int seedForOrder;

  static const _row = 56.0;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final n = names.length;
    if (n == 0) return const SizedBox.shrink();
    // A spin passes every name a few times, then settles on the winner (index 0 in [names]).
    final loops = n == 1 ? 0 : 3 + seedForOrder % 2;
    final travel = (loops * n + winner).toDouble();
    final pos = travel * Curves.easeOutQuart.transform(share);
    final landed = share >= 1;
    return Container(
      height: _row * 3,
      decoration: BoxDecoration(
        color: _Stage.card,
        borderRadius: BorderRadius.circular(Radii.lg),
        border: Border.all(color: _Stage.line),
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(Radii.lg),
        child: Stack(
          children: [
            // The window in the middle.
            Positioned(
              left: Space.s3,
              right: Space.s3,
              top: _row,
              height: _row,
              child: AnimatedContainer(
                duration: Motion.quick,
                decoration: BoxDecoration(
                  color: landed ? _Stage.gold : Colors.transparent,
                  borderRadius: BorderRadius.circular(Radii.md),
                  border: Border.all(color: _Stage.gold, width: 2),
                ),
              ),
            ),
            for (var k = -2; k <= 2; k++)
              Builder(
                builder: (_) {
                  final base = pos.floor();
                  final frac = pos - base;
                  final idx = ((base + k) % n + n) % n;
                  final y = _row + (k - frac) * _row;
                  final distance = (k - frac).abs();
                  final center = distance < 0.5;
                  return Positioned(
                    left: 0,
                    right: 0,
                    top: y,
                    height: _row,
                    child: Opacity(
                      opacity: (1 - distance * 0.55).clamp(0.0, 1.0),
                      child: Center(
                        child: Text(
                          names[(n - idx) % n],
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: t.titleLarge?.copyWith(
                            fontWeight: FontWeight.w800,
                            color: center && landed ? EkubColors.sunInk : Colors.white,
                          ),
                        ),
                      ),
                    ),
                  );
                },
              ),
          ],
        ),
      ),
    );
  }
}

class _TurnRow extends StatelessWidget {
  const _TurnRow({required this.r, required this.mine});

  final DrawnPositionResponse r;
  final bool mine;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    return Container(
      key: Key('live.turn.${r.position}'),
      margin: const EdgeInsets.only(bottom: Space.s2),
      padding: const EdgeInsets.symmetric(horizontal: Space.s3, vertical: Space.s3),
      decoration: BoxDecoration(
        color: mine ? _Stage.gold : _Stage.card,
        borderRadius: BorderRadius.circular(Radii.md),
        border: Border.all(color: mine ? _Stage.gold : _Stage.line),
      ),
      child: Row(
        children: [
          Container(
            width: 36,
            height: 36,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: mine ? EkubColors.sunInk : _Stage.bg,
              shape: BoxShape.circle,
              border: Border.all(color: _Stage.gold.withValues(alpha: mine ? 0 : 0.6)),
            ),
            child: Text(
              '${r.position}',
              style: t.titleSmall?.copyWith(color: _Stage.gold, fontWeight: FontWeight.w800),
            ),
          ),
          const SizedBox(width: Space.s3),
          Expanded(
            child: Text(
              mine ? l.liveDrawYou(r.displayName) : r.displayName,
              style: t.titleSmall?.copyWith(color: mine ? EkubColors.sunInk : Colors.white),
            ),
          ),
          Text(
            '${r.ticket.substring(0, math.min(8, r.ticket.length))}…',
            style: TextStyle(
              fontFamily: 'monospace',
              fontSize: 12,
              color: mine ? EkubColors.sunInk.withValues(alpha: 0.7) : _Stage.muted,
            ),
          ),
        ],
      ),
    );
  }
}

class _YourTurn extends StatelessWidget {
  const _YourTurn({required this.position});

  final int position;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    return Column(
      key: const Key('live.yourTurn'),
      children: [
        Text(l.liveDrawAllDrawn, style: t.titleMedium?.copyWith(color: _Stage.muted)),
        const SizedBox(height: Space.s3),
        Container(
          width: 132,
          height: 132,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: const RadialGradient(
              center: Alignment(-0.4, -0.5),
              colors: [Color(0xFFFFE08A), _Stage.gold, Color(0xFFD9A300)],
            ),
            boxShadow: [BoxShadow(color: _Stage.gold.withValues(alpha: 0.35), blurRadius: 40, spreadRadius: 4)],
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(l.liveDrawYourTurn, style: t.labelMedium?.copyWith(color: EkubColors.sunInk)),
              Text(
                '#$position',
                style: t.displaySmall?.copyWith(color: EkubColors.sunInk, fontWeight: FontWeight.w900),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
