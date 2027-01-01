import 'dart:math' as math;

import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/cadence.dart';
import '../../shared/format.dart';
import '../../shared/speech.dart';
import '../../shared/theme/theme.dart' show wideFont;
import '../../shared/widgets.dart';
import '../data.dart';

/// Rounds whose money is being collected or handed over: the one the pot display follows.
const _live = {'COLLECTING', 'OVERDUE', 'COLLECTION_COMPLETE', 'PAYOUT_PENDING', 'PAYOUT_IN_PROGRESS'};
const _allIn = {'COLLECTION_COMPLETE', 'PAYOUT_PENDING', 'PAYOUT_IN_PROGRESS'};

/// This round's pot filling up: how much is in, of how much, and who has paid. The ring fills
/// once when the screen opens; the names say who is paid, being checked, late or still to pay.
/// The website shows the same.
class PotLive extends ConsumerWidget {
  const PotLive(this.groupId, {super.key, this.frequency});

  final String groupId;
  final String? frequency;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final rounds = ref.watch(roundsProvider(groupId)).value ?? const <RoundResponse>[];
    final round = rounds.where((r) => _live.contains(r.status)).firstOrNull;
    if (round == null) return const SizedBox.shrink();
    final people = ref.watch(roundDetailProvider(round.id)).value?.obligations ?? const <RoundObligationSummary>[];
    return PotLiveCard(round: round, people: people, frequency: frequency);
  }
}

/// With several payments a round, the names follow the payment that is open now.
List<RoundObligationSummary> _nowPaying(RoundResponse round, List<RoundObligationSummary> all) {
  if (round.paymentsPerRound <= 1) return all;
  final now = (round.currentPayment ?? 1).toInt();
  return [
    for (final p in all)
      if (p.installmentNumber.toInt() == now) p,
  ];
}

/// The name of the day, in the app's language (Afaan Oromo is not in the date library).
String weekdayName(AppLocalizations l, DateTime d) =>
    [l.dayMonday, l.dayTuesday, l.dayWednesday, l.dayThursday, l.dayFriday, l.daySaturday, l.daySunday][d.weekday - 1];

/// The card itself, without reading anything. Public for the screenshot tests.
class PotLiveCard extends StatelessWidget {
  const PotLiveCard({super.key, required this.round, required this.people, this.frequency});

  final RoundResponse round;
  final List<RoundObligationSummary> people;
  final String? frequency;

  @override
  Widget build(BuildContext context) {
    if (_allIn.contains(round.status)) return PotFullCard(round: round, people: people, frequency: frequency);
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    final total = double.tryParse(round.expectedPool.amount) ?? 0;
    final inPot = double.tryParse(round.collected.amount) ?? 0;
    final share = total > 0 ? (inPot / total).clamp(0.0, 1.0) : 0.0;
    final paid = round.states.paid.toInt();
    final count = (round.settledCount + round.outstandingCount).toInt();
    final allIn = _allIn.contains(round.status);
    final receiver = round.recipient?.displayName;
    final still = MediaQuery.disableAnimationsOf(context);
    final next = allIn
        ? (receiver == null ? l.potAllPaid : l.potAllPaidGoesTo(receiver))
        : (receiver == null ? l.potNoReceiver : l.potReceives(receiver));
    final k = round.paymentsPerRound.toInt();
    final paying = _nowPaying(round, people);
    return Container(
      key: const Key('ekub.potLive'),
      padding: const EdgeInsets.all(Space.s4),
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: BorderRadius.circular(Radii.lg),
        border: Border.all(color: allIn ? c.gold : c.line, width: allIn ? 2 : 1),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Semantics(
                label: l.potPaidOf('$paid', '$count'),
                child: TweenAnimationBuilder<double>(
                  tween: Tween(begin: still ? share : 0, end: share),
                  duration: still ? Duration.zero : const Duration(milliseconds: 1100),
                  curve: Curves.easeOutCubic,
                  builder: (context, v, _) => SizedBox.square(
                    dimension: 96,
                    child: CustomPaint(
                      painter: _Ring(value: v, track: c.sunken, fill: c.gold, edge: EkubColors.sunInk),
                      child: Center(
                        child: ExcludeSemantics(
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(
                                '$paid/$count',
                                style: t.titleLarge?.copyWith(
                                  fontWeight: FontWeight.w800,
                                  fontFeatures: const [FontFeature.tabularFigures()],
                                ),
                              ),
                              Text(l.potPaidWord, style: t.labelSmall?.copyWith(color: c.ink3)),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: Space.s4),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(l.potRound('${round.roundNumber}'), style: t.labelLarge?.copyWith(color: c.ink2)),
                    if (k > 1) ...[
                      const SizedBox(height: Space.s1),
                      PaymentSteps(round: round, people: people, frequency: frequency),
                    ],
                    const SizedBox(height: 2),
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      alignment: Alignment.centerLeft,
                      child: Text(
                        formatMoney(round.collected, locale),
                        style: t.headlineSmall?.copyWith(
                          fontWeight: FontWeight.w800,
                          fontFeatures: const [FontFeature.tabularFigures()],
                        ),
                      ),
                    ),
                    Text(
                      l.potOfCollected(formatMoney(round.expectedPool, locale)),
                      style: t.bodySmall?.copyWith(color: c.ink3),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: Space.s3),
          Text(
            next,
            style: t.bodyMedium?.copyWith(color: allIn ? c.ink : c.ink2, fontWeight: allIn ? FontWeight.w700 : null),
          ),
          if (paying.isNotEmpty) ...[
            const SizedBox(height: Space.s3),
            Semantics(
              label: l.potWhoPaid,
              container: true,
              child: Wrap(
                spacing: Space.s1 + 2,
                runSpacing: Space.s1 + 2,
                children: [for (final p in paying) _Person(p)],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// The pot is full: one moment, once. The card is the pot's yellow, the ring closes, a tick is
/// drawn, five coins drop into the pot, then the words rise, and the phone says them aloud the
/// first time (a button says them again).
class PotFullCard extends ConsumerStatefulWidget {
  const PotFullCard({super.key, required this.round, required this.people, this.frequency});

  final RoundResponse round;
  final List<RoundObligationSummary> people;
  final String? frequency;

  @override
  ConsumerState<PotFullCard> createState() => _PotFullCardState();
}

class _PotFullCardState extends ConsumerState<PotFullCard> with SingleTickerProviderStateMixin {
  late final _play = AnimationController(vsync: this, duration: const Duration(milliseconds: 2300));
  var _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (MediaQuery.disableAnimationsOf(context)) {
      _play.value = 1;
    } else {
      _play.forward();
    }
    _sayOnce();
  }

  @override
  void dispose() {
    _play.dispose();
    super.dispose();
  }

  int get k => widget.round.paymentsPerRound.toInt();

  void _say() {
    final l = context.l10n;
    final english = lookupAppLocalizations(const Locale('en'));
    ref
        .read(speakerProvider)
        .say(
          potFullTitle(l, widget.frequency, k),
          english: potFullTitle(english, widget.frequency, k),
          languageCode: Localizations.localeOf(context).languageCode,
        );
  }

  /// Said aloud once per round on this phone, after the ring has closed.
  Future<void> _sayOnce() async {
    final store = ref.read(secretStoreProvider);
    final key = 'potFull.${widget.round.id}';
    try {
      if (await store.read(key) != null) return;
      await store.write(key, DateTime.now().toIso8601String());
    } on Object catch (_) {
      return;
    }
    await Future<void>.delayed(const Duration(milliseconds: 1400));
    if (mounted) _say();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    final r = widget.round;
    const ink = EkubColors.sunInk;
    final count = (r.settledCount + r.outstandingCount).toInt();
    final receiver = r.recipient?.displayName;
    Animation<double> part(double a, double b, [Curve curve = Curves.easeOutCubic]) => CurvedAnimation(
      parent: _play,
      curve: Interval(a, b, curve: curve),
    );
    final ring = part(0, 0.45);
    final tick = part(0.45, 0.62);
    final coins = part(0.55, 0.88, Curves.linear);
    final words = part(0.62, 0.95);
    return Container(
      key: const Key('ekub.potFull'),
      padding: const EdgeInsets.all(Space.s4),
      decoration: BoxDecoration(color: context.colors.gold, borderRadius: BorderRadius.circular(Radii.lg)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Semantics(
                label: l.potPaidOf('$count', '$count'),
                child: SizedBox.square(
                  dimension: 96,
                  child: AnimatedBuilder(
                    animation: _play,
                    builder: (context, _) => CustomPaint(
                      painter: _Ring(
                        value: ring.value,
                        track: ink.withValues(alpha: 0.16),
                        fill: ink,
                        edge: ink,
                        tick: tick.value,
                        coins: coins.value,
                        coin: const Color(0xFFFFE08A),
                      ),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: Space.s4),
              Expanded(
                child: FadeTransition(
                  opacity: words,
                  child: SlideTransition(
                    position: Tween(begin: const Offset(0, 0.15), end: Offset.zero).animate(words),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        if (widget.frequency == 'DAILY' && k <= 1)
                          Text(
                            weekdayName(l, DateTime.now()),
                            style: t.labelLarge?.copyWith(
                              color: ink.withValues(alpha: 0.72),
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        Text(
                          potFullTitle(l, widget.frequency, k),
                          key: const Key('ekub.potFull.title'),
                          style: t.headlineSmall?.copyWith(
                            color: ink,
                            fontWeight: FontWeight.w800,
                            fontFamily: wideFont,
                            height: 1.1,
                          ),
                        ),
                        const SizedBox(height: Space.s1),
                        Text(
                          '${formatMoney(r.collected, locale)} · ${l.potPaidOf('$count', '$count')}',
                          style: t.bodyMedium?.copyWith(color: ink, fontWeight: FontWeight.w600),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: Space.s3),
          FadeTransition(
            opacity: words,
            child: Wrap(
              spacing: Space.s2,
              runSpacing: Space.s2,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: Space.s3, vertical: Space.s1),
                  decoration: BoxDecoration(color: ink, borderRadius: BorderRadius.circular(999)),
                  child: Text(
                    receiver == null ? l.potAllPaid : l.potAllPaidGoesTo(receiver),
                    style: t.labelLarge?.copyWith(color: context.colors.gold, fontWeight: FontWeight.w700),
                  ),
                ),
                OutlinedButton.icon(
                  key: const Key('ekub.potFull.hear'),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: ink,
                    side: BorderSide(color: ink.withValues(alpha: 0.4)),
                    visualDensity: VisualDensity.compact,
                  ),
                  onPressed: _say,
                  icon: const Icon(Icons.volume_up_rounded, size: 18),
                  label: Text(l.potHearAgain),
                ),
              ],
            ),
          ),
          if (widget.people.isNotEmpty) ...[
            const SizedBox(height: Space.s3),
            Semantics(
              label: l.potWhoPaid,
              container: true,
              child: Wrap(
                spacing: Space.s1 + 2,
                runSpacing: Space.s1 + 2,
                children: [for (final p in _nowPaying(widget.round, widget.people)) _Person(p)],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _Person extends StatelessWidget {
  const _Person(this.p);

  final RoundObligationSummary p;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final state = p.state ?? 'DUE';
    final (IconData icon, Color fg, Color bg, String said) = switch (state) {
      'PAID' || 'EXCUSED' => (Icons.check_rounded, c.gold, EkubColors.sunInk, l.roundStatePaid),
      'CHECKING' => (Icons.schedule, c.warn, c.warnSoft, l.roundStateChecking),
      'LATE' => (Icons.error_outline, c.bad, c.badSoft, l.roundStateLate),
      _ => (Icons.radio_button_unchecked, c.ink2, c.sunken, l.roundStateDue),
    };
    return Semantics(
      label: '${p.displayName}: $said',
      child: ExcludeSemantics(
        child: Container(
          padding: const EdgeInsets.fromLTRB(Space.s2, Space.s1, Space.s3, Space.s1),
          decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(999)),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 14, color: fg),
              const SizedBox(width: Space.s1),
              Text(
                p.displayName,
                style: Theme.of(context).textTheme.labelMedium
                    ?.copyWith(color: state == 'PAID' || state == 'EXCUSED' ? c.gold : fg, fontWeight: FontWeight.w600),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// A thick ring: the track, the gold part collected, a thin dark edge where it has got to.
class _Ring extends CustomPainter {
  const _Ring({
    required this.value,
    required this.track,
    required this.fill,
    required this.edge,
    this.tick = 0,
    this.coins = 0,
    this.coin = const Color(0x00000000),
  });

  final double value;
  final Color track;
  final Color fill;
  final Color edge;

  /// 0..1: how much of the tick in the middle is drawn (the pot is full).
  final double tick;

  /// 0..1: five coins dropping into the pot, one after another.
  final double coins;
  final Color coin;

  @override
  void paint(Canvas canvas, Size size) {
    const stroke = 10.0;
    final rect = Offset.zero & size;
    final arc = rect.deflate(stroke / 2);
    canvas.drawArc(
      arc,
      0,
      math.pi * 2,
      false,
      Paint()
        ..color = track
        ..style = PaintingStyle.stroke
        ..strokeWidth = stroke,
    );
    if (value <= 0) return;
    final sweep = math.pi * 2 * value;
    canvas.drawArc(
      arc,
      -math.pi / 2,
      sweep,
      false,
      Paint()
        ..color = fill
        ..style = PaintingStyle.stroke
        ..strokeCap = value >= 1 ? StrokeCap.butt : StrokeCap.round
        ..strokeWidth = stroke,
    );
    if (value < 1 && tick == 0) {
      final a = -math.pi / 2 + sweep;
      final r = arc.width / 2;
      final at = rect.center + Offset(math.cos(a) * r, math.sin(a) * r);
      canvas.drawCircle(at, 3, Paint()..color = edge);
    }
    if (tick > 0) {
      final s = size.width / 120;
      final path = Path()
        ..moveTo(42 * s, 61 * s)
        ..lineTo(54 * s, 73 * s)
        ..lineTo(78 * s, 47 * s);
      final metric = path.computeMetrics().first;
      canvas.drawPath(
        metric.extractPath(0, metric.length * tick),
        Paint()
          ..color = edge
          ..style = PaintingStyle.stroke
          ..strokeWidth = 9 * s
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round,
      );
    }
    if (coins > 0 && coins < 1) {
      for (var i = 0; i < 5; i++) {
        // Each coin falls over 45% of the time, starting a little after the one before.
        final p = ((coins - i * 0.11) / 0.45).clamp(0.0, 1.0);
        if (p <= 0 || p >= 1) continue;
        final fall = Curves.easeIn.transform(math.min(1, p / 0.7));
        final bounce = p > 0.7 ? math.sin((p - 0.7) / 0.3 * math.pi) * 4 : 0.0;
        final x = size.width / 2 + (i - 2) * 13;
        final y = -20 + (size.height / 2 + 20) * fall - bounce;
        final fade = p > 0.85 ? 1 - (p - 0.85) / 0.15 : 1.0;
        final c = Offset(x, y);
        canvas.drawCircle(c, 8, Paint()..color = coin.withValues(alpha: fade));
        canvas.drawCircle(
          c,
          8,
          Paint()
            ..color = edge.withValues(alpha: fade)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 2,
        );
      }
    }
  }

  @override
  bool shouldRepaint(_Ring old) =>
      old.value != value || old.fill != fill || old.track != track || old.tick != tick || old.coins != coins;
}

/// "Week 2 of 4" and one short bar per payment: done ones ink, the open one yellow.
class PaymentSteps extends StatelessWidget {
  const PaymentSteps({super.key, required this.round, required this.people, this.frequency});

  final RoundResponse round;
  final List<RoundObligationSummary> people;
  final String? frequency;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final k = round.paymentsPerRound.toInt();
    final now = (round.currentPayment ?? 1).toInt();
    bool done(int n) {
      final mine = people.where((p) => p.installmentNumber.toInt() == n);
      return mine.isNotEmpty && mine.every((p) => p.state == 'PAID' || p.state == 'EXCUSED');
    }

    return Wrap(
      key: const Key('ekub.potSteps'),
      spacing: Space.s2,
      runSpacing: Space.s1,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: [
        Text(
          paymentOfRound(l, frequency, now, k),
          style: t.labelLarge?.copyWith(
            fontWeight: FontWeight.w700,
            fontFeatures: const [FontFeature.tabularFigures()],
          ),
        ),
        ExcludeSemantics(
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              for (var n = 1; n <= k; n++)
                Container(
                  width: 14,
                  height: 6,
                  margin: const EdgeInsets.only(right: 3),
                  decoration: BoxDecoration(
                    color: done(n) ? c.ink : (n == now ? c.gold : c.line),
                    borderRadius: BorderRadius.circular(3),
                    border: !done(n) && n == now ? Border.all(color: EkubColors.sunInk) : null,
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}
