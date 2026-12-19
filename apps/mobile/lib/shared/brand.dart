import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import 'theme/tokens.dart';

/// The mark, drawn on a 64-unit grid (docs/brand/logo-mark.svg): six members on a ring, the
/// gold one whose turn it is, the hand from the pot to them, and the pot in the middle.
///
/// [turn] is fractional so the turn can travel: 0 is the first member, 1 the second and so on.
/// [build] (0..1) draws the ring in, member by member, for the splash.
class BrandMarkPainter extends CustomPainter {
  BrandMarkPainter({
    required this.ring,
    required this.gold,
    required this.coin,
    required this.rim,
    this.turn = 0,
    this.build = 1,
    this.showCoin = true,
  });

  final Color ring, gold, coin, rim;
  final double turn, build;
  final bool showCoin;

  static const _gap = 26 * math.pi / 180;
  static const _step = 2 * math.pi / 6;

  @override
  void paint(Canvas canvas, Size size) {
    final u = size.shortestSide / 64;
    final c = size.center(Offset.zero);
    final rect = Rect.fromCircle(center: c, radius: 22 * u);
    final active = turn.floor() % 6;
    for (var i = 0; i < 6; i++) {
      final shown = (build * 6 - i).clamp(0.0, 1.0);
      if (shown == 0) continue;
      final paint = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 7 * u
        ..strokeCap = StrokeCap.round
        ..color = i == active ? gold : ring;
      canvas.drawArc(rect, -math.pi / 2 + _gap / 2 + i * _step, (_step - _gap) * shown, false, paint);
    }
    if (build < 1) return;
    // The hand points at the middle of the member's segment.
    final a = -math.pi / 2 + _step / 2 + turn * _step;
    canvas.drawLine(
      c,
      c + Offset(math.cos(a), math.sin(a)) * 13.2 * u,
      Paint()
        ..color = gold
        ..strokeWidth = 4.6 * u
        ..strokeCap = StrokeCap.round,
    );
    if (!showCoin) return;
    canvas.drawCircle(c, 7.6 * u, Paint()..color = coin);
    canvas.drawCircle(
      c,
      4.4 * u,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.5 * u
        ..color = rim.withValues(alpha: 0.6),
    );
  }

  @override
  bool shouldRepaint(BrandMarkPainter old) =>
      old.turn != turn ||
      old.build != build ||
      old.ring != ring ||
      old.gold != gold ||
      old.coin != coin ||
      old.rim != rim ||
      old.showCoin != showCoin;
}

/// The mark at rest, in the theme's colours.
class BrandMark extends StatelessWidget {
  const BrandMark({super.key, this.size = 28, this.onDark = false});

  final double size;

  /// White ring on the brand green (splash, launcher-like places).
  final bool onDark;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final ring = onDark ? const Color(0xFFE7F1EB) : c.accent;
    return Semantics(
      label: 'Digital Ekub',
      child: CustomPaint(
        size: Size.square(size),
        painter: BrandMarkPainter(
          ring: ring,
          gold: onDark ? const Color(0xFFE6B65E) : c.gold,
          coin: ring,
          rim: onDark ? const Color(0xFF1C5A43) : c.surface,
        ),
      ),
    );
  }
}

/// Waiting, told with the mark: the ring lies tilted in perspective and sways, the turn moves
/// from member to member, and the pot turns above the middle like a coin. Still when the system
/// asks for reduced motion.
class BrandLoader extends StatefulWidget {
  const BrandLoader({super.key, this.size = 56, this.label});

  final double size;
  final String? label;

  @override
  State<BrandLoader> createState() => _BrandLoaderState();
}

class _BrandLoaderState extends State<BrandLoader> with SingleTickerProviderStateMixin {
  late final AnimationController _t = AnimationController(vsync: this, duration: const Duration(seconds: 3));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _t.stop();
    } else if (!_t.isAnimating) {
      _t.repeat();
    }
  }

  @override
  void dispose() {
    _t.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final s = widget.size;
    return Semantics(
      label: widget.label ?? MaterialLocalizations.of(context).refreshIndicatorSemanticLabel,
      liveRegion: true,
      child: SizedBox.square(
        dimension: s,
        child: AnimatedBuilder(
          animation: _t,
          builder: (context, _) {
            final v = _t.value;
            final sway = math.sin(v * 2 * math.pi);
            return Stack(
              alignment: Alignment.center,
              children: [
                Transform(
                  alignment: Alignment.center,
                  transform: Matrix4.identity()
                    ..setEntry(3, 2, 0.004)
                    ..rotateX(0.92 + sway * 0.06)
                    ..rotateY(sway * 0.14),
                  child: CustomPaint(
                    size: Size.square(s),
                    painter: BrandMarkPainter(
                      ring: c.accent,
                      gold: c.gold,
                      coin: c.accent,
                      rim: c.surface,
                      turn: (v * 6).floorToDouble(),
                      showCoin: false,
                    ),
                  ),
                ),
                Transform.translate(
                  offset: Offset(0, -s * (0.1 + 0.06 * math.sin(v * 4 * math.pi))),
                  child: Transform(
                    alignment: Alignment.center,
                    transform: Matrix4.identity()
                      ..setEntry(3, 2, 0.004)
                      ..rotateY(v * 2.5 * 2 * math.pi),
                    child: _Coin(size: s * 0.26),
                  ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _Coin extends StatelessWidget {
  const _Coin({required this.size});

  final double size;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: c.surface,
        border: Border.all(color: c.accent, width: size * 0.12),
        boxShadow: [
          BoxShadow(color: c.ink.withValues(alpha: 0.18), blurRadius: size * 0.25, offset: Offset(0, size * 0.15)),
        ],
      ),
      child: Padding(
        padding: EdgeInsets.all(size * 0.1),
        child: DecoratedBox(
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            border: Border.all(color: c.accent.withValues(alpha: 0.45), width: size * 0.06),
          ),
        ),
      ),
    );
  }
}
