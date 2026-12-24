import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../../../shared/motion.dart';
import 'liveness_engine.dart';

/// A drawn head that does the move, over and over, so the instruction needs no reading: it
/// turns, nods, opens its mouth, blinks or smiles. Line drawing in the app's gold on the dark
/// check screen. It faces the person like their reflection, so "turn left" turns to the left of
/// the screen, the same way their own face moves in the oval.
class MoveGuide extends StatefulWidget {
  const MoveGuide({super.key, required this.move, this.size = 92, this.color = const Color(0xFFFFC72C)});

  /// Null: look straight (a calm nod of the head to show "hold still, face me").
  final LiveMove? move;
  final double size;
  final Color color;

  @override
  State<MoveGuide> createState() => _MoveGuideState();
}

class _MoveGuideState extends State<MoveGuide> with SingleTickerProviderStateMixin {
  late final _loop = AnimationController(vsync: this, duration: const Duration(milliseconds: 2200));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (Motion.ambient(context)) {
      if (!_loop.isAnimating) _loop.repeat();
    } else {
      _loop
        ..stop()
        ..value = 0.45;
    }
  }

  @override
  void didUpdateWidget(MoveGuide old) {
    super.didUpdateWidget(old);
    if (old.move != widget.move && _loop.isAnimating) _loop.forward(from: 0);
  }

  @override
  void dispose() {
    _loop.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => RepaintBoundary(
    child: AnimatedBuilder(
      animation: _loop,
      builder: (context, _) => CustomPaint(
        size: Size.square(widget.size),
        painter: _HeadPainter(widget.move, _pose(_loop.value), widget.color),
      ),
    ),
  );

  /// 0 → 1 → hold → 0 over the loop: ease into the move, hold it, ease back, rest.
  static double _pose(double t) {
    if (t < 0.12) return 0;
    if (t < 0.38) return Curves.easeInOutCubic.transform((t - 0.12) / 0.26);
    if (t < 0.7) return 1;
    if (t < 0.92) return 1 - Curves.easeInOutCubic.transform((t - 0.7) / 0.22);
    return 0;
  }
}

class _HeadPainter extends CustomPainter {
  _HeadPainter(this.move, this.p, this.color);

  final LiveMove? move;
  final double p;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final s = size.width;
    final c = Offset(s / 2, s / 2);
    final line = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = s * 0.035
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    final faint = Paint()
      ..color = color.withValues(alpha: 0.28)
      ..style = PaintingStyle.stroke
      ..strokeWidth = s * 0.022
      ..strokeCap = StrokeCap.round;

    // Turn: the features slide round the head (as on a sphere) and the far side narrows.
    final yaw = switch (move) {
      LiveMove.turnLeft => -p * 0.62,
      LiveMove.turnRight => p * 0.62,
      _ => 0.0,
    };
    final pitch = switch (move) {
      LiveMove.lookUp => -p * 0.42,
      LiveMove.lookDown => p * 0.42,
      _ => 0.0,
    };
    final headW = s * 0.29, headH = s * 0.37;

    // Shoulders, so the head reads as a person and not a mask.
    final shoulders = Path()
      ..moveTo(c.dx - s * 0.44, s * 0.99)
      ..quadraticBezierTo(c.dx - s * 0.4, s * 0.76, c.dx - s * 0.12, s * 0.74)
      ..moveTo(c.dx + s * 0.44, s * 0.99)
      ..quadraticBezierTo(c.dx + s * 0.4, s * 0.76, c.dx + s * 0.12, s * 0.74);
    canvas.drawPath(shoulders, faint);

    final head = Rect.fromCenter(center: c.translate(0, -s * 0.06), width: headW * 2, height: headH * 2);
    canvas.drawOval(head, line);

    // A point on the face at (x, y) in -1…1, moved by the head's turn and nod.
    Offset at(double x, double y) {
      final lon = math.asin(x.clamp(-1.0, 1.0) * 0.8) + yaw;
      final lat = math.asin(y.clamp(-1.0, 1.0) * 0.8) + pitch;
      return Offset(head.center.dx + math.sin(lon) * headW, head.center.dy + math.sin(lat) * headH);
    }

    double depth(double x) => math.cos(math.asin(x.clamp(-1.0, 1.0) * 0.8) + yaw).clamp(0.0, 1.0);

    // Eyes: close for a blink; shrink with depth as they turn away.
    final blink = move == LiveMove.blink ? (1 - p) : 1.0;
    for (final x in const [-0.38, 0.38]) {
      final e = at(x, -0.12);
      final k = depth(x);
      if (k < 0.15) continue;
      final w = s * 0.085 * k;
      final h = math.max(s * 0.06 * blink, s * 0.008);
      canvas.drawOval(Rect.fromCenter(center: e, width: w, height: h), line..style = PaintingStyle.fill);
      line.style = PaintingStyle.stroke;
    }

    // Nose.
    final top = at(0, -0.02), tip = at(0.0, 0.24);
    canvas.drawLine(top, tip, faint..strokeWidth = s * 0.026);
    faint.strokeWidth = s * 0.022;

    // Mouth: opens, smiles or rests.
    final ml = at(-0.3, 0.52), mr = at(0.3, 0.52), mc = at(0, 0.52);
    if (move == LiveMove.openMouth) {
      final w = (mr.dx - ml.dx).abs() * 0.75, h = s * (0.02 + 0.13 * p);
      canvas.drawOval(Rect.fromCenter(center: mc.translate(0, h * 0.25), width: w, height: h), line);
    } else {
      final curve = move == LiveMove.smile ? s * (0.02 + 0.08 * p) : s * 0.015;
      canvas.drawPath(
        Path()
          ..moveTo(ml.dx, ml.dy - (move == LiveMove.smile ? curve * 0.3 : 0))
          ..quadraticBezierTo(mc.dx, mc.dy + curve, mr.dx, mr.dy - (move == LiveMove.smile ? curve * 0.3 : 0)),
        line,
      );
    }

    // A small arrow beside the head for turns and nods.
    final arrow = switch (move) {
      LiveMove.turnLeft => const Offset(-1, 0),
      LiveMove.turnRight => const Offset(1, 0),
      LiveMove.lookUp => const Offset(0, -1),
      LiveMove.lookDown => const Offset(0, 1),
      _ => null,
    };
    if (arrow != null) {
      final a = Paint()
        ..color = color.withValues(alpha: 0.35 + 0.65 * p)
        ..style = PaintingStyle.stroke
        ..strokeWidth = s * 0.03
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round;
      // Beside the head: left or right of it for a turn, on its right for a nod.
      final base = arrow.dx != 0
          ? head.center + Offset(arrow.dx * (headW + s * 0.08), 0)
          : head.center + Offset(headW + s * 0.1, arrow.dy * s * 0.06);
      final tipPt = base + arrow * (s * 0.06);
      final side = Offset(-arrow.dy, arrow.dx) * (s * 0.045);
      canvas.drawPath(
        Path()
          ..moveTo((tipPt - arrow * (s * 0.05) + side).dx, (tipPt - arrow * (s * 0.05) + side).dy)
          ..lineTo(tipPt.dx, tipPt.dy)
          ..lineTo((tipPt - arrow * (s * 0.05) - side).dx, (tipPt - arrow * (s * 0.05) - side).dy),
        a,
      );
    }
  }

  @override
  bool shouldRepaint(_HeadPainter old) => old.p != p || old.move != move || old.color != color;
}
