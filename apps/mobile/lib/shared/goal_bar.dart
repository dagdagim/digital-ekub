import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import 'motion.dart';
import 'theme/tokens.dart';

/// How far a savings goal has come, as a bar worth looking at: the fill grows in on arrival,
/// milestones at a quarter, half and three quarters light up as they are passed, and a soft dot
/// leads the fill. A reached goal turns the bar to the pot's yellow with a slow sheen.
class GoalBar extends StatefulWidget {
  const GoalBar({super.key, required this.percent, this.reached = false, this.height = 14, this.semanticsLabel});

  /// 0–100.
  final num percent;
  final bool reached;
  final double height;
  final String? semanticsLabel;

  @override
  State<GoalBar> createState() => _GoalBarState();
}

class _GoalBarState extends State<GoalBar> with SingleTickerProviderStateMixin {
  late final AnimationController _sheen = AnimationController(vsync: this, duration: const Duration(seconds: 3));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _syncSheen();
  }

  @override
  void didUpdateWidget(GoalBar old) {
    super.didUpdateWidget(old);
    _syncSheen();
  }

  void _syncSheen() {
    if (widget.reached && Motion.ambient(context)) {
      if (!_sheen.isAnimating) _sheen.repeat();
    } else {
      _sheen.stop();
    }
  }

  @override
  void dispose() {
    _sheen.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final target = widget.percent.clamp(0, 100) / 100;
    final colors = _BarColors(
      track: c.sunken,
      tick: c.lineStrong,
      fillA: widget.reached ? c.gold : c.good,
      fillB: widget.reached
          ? const Color(0xFFFFDE7A)
          : Color.lerp(c.good, dark ? Colors.white : const Color(0xFF3FAE6A), 0.35)!,
      head: widget.reached ? EkubColors.sunInk : c.surface,
      glow: (widget.reached ? c.gold : c.good).withValues(alpha: dark ? 0.45 : 0.35),
    );
    Widget bar(double v) => AnimatedBuilder(
      animation: _sheen,
      builder: (_, _) => CustomPaint(
        size: Size(double.infinity, widget.height + 8),
        painter: _GoalBarPainter(v, widget.height, colors, sheen: widget.reached ? _sheen.value : null),
      ),
    );
    return Semantics(
      label: widget.semanticsLabel,
      value: '${widget.percent.round()}%',
      excludeSemantics: true,
      child: SizedBox(
        height: widget.height + 8,
        width: double.infinity,
        child: Motion.on(context)
            ? TweenAnimationBuilder<double>(
                tween: Tween(begin: 0, end: target),
                duration: const Duration(milliseconds: 900),
                curve: Curves.easeOutCubic,
                builder: (_, v, _) => bar(v),
              )
            : bar(target),
      ),
    );
  }
}

class _BarColors {
  const _BarColors({
    required this.track,
    required this.tick,
    required this.fillA,
    required this.fillB,
    required this.head,
    required this.glow,
  });

  final Color track, tick, fillA, fillB, head, glow;
}

class _GoalBarPainter extends CustomPainter {
  _GoalBarPainter(this.value, this.height, this.colors, {this.sheen});

  final double value;
  final double height;
  final _BarColors colors;
  final double? sheen;

  @override
  void paint(Canvas canvas, Size size) {
    final top = (size.height - height) / 2;
    final track = RRect.fromRectAndRadius(Rect.fromLTWH(0, top, size.width, height), Radius.circular(height / 2));
    canvas.drawRRect(track, Paint()..color = colors.track);

    // Milestones: small notches that light up once passed.
    for (final m in const [0.25, 0.5, 0.75]) {
      final x = size.width * m;
      final passed = value >= m;
      canvas.drawCircle(
        Offset(x, top + height / 2),
        math.max(1.4, height * 0.11),
        Paint()..color = passed ? Colors.white.withValues(alpha: 0.75) : colors.tick,
      );
    }

    if (value <= 0) return;
    final w = math.max(height, size.width * value);
    final fillRect = Rect.fromLTWH(0, top, w, height);
    final fill = RRect.fromRectAndRadius(fillRect, Radius.circular(height / 2));
    canvas.drawRRect(
      fill,
      Paint()..shader = LinearGradient(colors: [colors.fillA, colors.fillB]).createShader(fillRect),
    );
    // A light top edge gives the fill some body.
    canvas.save();
    canvas.clipRRect(fill);
    canvas.drawRect(Rect.fromLTWH(0, top, w, height * 0.42), Paint()..color = Colors.white.withValues(alpha: 0.16));
    if (sheen != null) {
      final x = -size.width * 0.3 + (size.width * 1.6) * sheen!;
      final band = Rect.fromLTWH(x, top, size.width * 0.25, height);
      canvas.drawRect(
        band,
        Paint()
          ..shader = LinearGradient(
            colors: [
              Colors.white.withValues(alpha: 0),
              Colors.white.withValues(alpha: 0.45),
              Colors.white.withValues(alpha: 0),
            ],
          ).createShader(band),
      );
    }
    // Milestones inside the fill, redrawn on top of it.
    for (final m in const [0.25, 0.5, 0.75]) {
      if (value < m) continue;
      canvas.drawCircle(
        Offset(size.width * m, top + height / 2),
        math.max(1.4, height * 0.11),
        Paint()..color = Colors.white.withValues(alpha: 0.7),
      );
    }
    canvas.restore();

    // The leading dot, with a soft glow.
    final head = Offset(w - height / 2, top + height / 2);
    canvas.drawCircle(
      head,
      height * 0.9,
      Paint()
        ..color = colors.glow
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 6),
    );
    canvas.drawCircle(head, height * 0.32, Paint()..color = colors.head);
  }

  @override
  bool shouldRepaint(_GoalBarPainter old) =>
      old.value != value || old.sheen != sheen || old.colors.fillA != colors.fillA;
}
