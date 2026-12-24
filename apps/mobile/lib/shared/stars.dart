import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import 'motion.dart';
import 'theme/tokens.dart';

/// Five stars filled to [value] (0–5, half stars). Gold with a darker edge so they read on white
/// paper as well as on the dark theme; empty stars are a sunken shape. Stars fill from the left
/// when they first appear, the way a rating settles, and sit still when motion is off.
class StarRating extends StatelessWidget {
  const StarRating(this.value, {super.key, this.size = 16, this.gap = 2, this.animate = true});

  /// null: no rating yet (all outlines).
  final double? value;
  final double size;
  final double gap;
  final bool animate;

  @override
  Widget build(BuildContext context) {
    final target = (value ?? 0).clamp(0, 5).toDouble();
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final paint = _StarColors(
      fill: c.gold,
      edge: dark ? const Color(0xFFB98A00) : c.goldText,
      empty: c.sunken,
      emptyEdge: c.lineStrong,
    );
    final width = size * 5 + gap * 4;
    if (!animate || !Motion.on(context)) {
      return SizedBox(
        width: width,
        height: size,
        child: CustomPaint(painter: _StarsPainter(target, size, gap, paint)),
      );
    }
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: target),
      duration: Duration(milliseconds: 380 + (target * 90).round()),
      curve: Motion.enter,
      builder: (_, v, _) => SizedBox(
        width: width,
        height: size,
        child: CustomPaint(painter: _StarsPainter(v, size, gap, paint)),
      ),
    );
  }
}

class _StarColors {
  const _StarColors({required this.fill, required this.edge, required this.empty, required this.emptyEdge});

  final Color fill, edge, empty, emptyEdge;
}

class _StarsPainter extends CustomPainter {
  _StarsPainter(this.value, this.size, this.gap, this.colors);

  final double value;
  final double size;
  final double gap;
  final _StarColors colors;

  @override
  void paint(Canvas canvas, Size _) {
    final stroke = math.max(0.8, size / 18);
    for (var i = 0; i < 5; i++) {
      final origin = Offset(i * (size + gap), 0);
      final path = starPath(Rect.fromLTWH(origin.dx, origin.dy, size, size));
      canvas.drawPath(path, Paint()..color = colors.empty);
      final share = (value - i).clamp(0.0, 1.0);
      if (share > 0) {
        canvas.save();
        canvas.clipRect(Rect.fromLTWH(origin.dx, origin.dy, size * share, size));
        canvas.drawPath(path, Paint()..color = colors.fill);
        canvas.restore();
      }
      canvas.drawPath(
        path,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = stroke
          ..strokeJoin = StrokeJoin.round
          ..color = share > 0 ? colors.edge : colors.emptyEdge,
      );
    }
  }

  @override
  bool shouldRepaint(_StarsPainter old) => old.value != value || old.size != size || old.colors.fill != colors.fill;
}

/// A five-point star with softly rounded tips, filling [r].
Path starPath(Rect r) {
  final cx = r.center.dx;
  final cy = r.top + r.height * 0.53;
  final outer = r.width * 0.5;
  final inner = outer * 0.47;
  final path = Path();
  for (var k = 0; k < 10; k++) {
    final radius = k.isEven ? outer : inner;
    final a = -math.pi / 2 + k * math.pi / 5;
    final p = Offset(cx + radius * math.cos(a), cy + radius * math.sin(a));
    k == 0 ? path.moveTo(p.dx, p.dy) : path.lineTo(p.dx, p.dy);
  }
  return path..close();
}
