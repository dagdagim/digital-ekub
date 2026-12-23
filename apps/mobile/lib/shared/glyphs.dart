import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

/// Digital Ekub's own icons, drawn on a 24-unit grid with one round stroke, so they sit with the
/// Archivo letters and the brand mark instead of looking borrowed. Several carry the brand's ideas:
/// the home has the pot's coin for a door, Ekubs are the ring of members with one turn marked, and
/// "create" is that ring with room for a new one. [GlyphIcon.active] is the selected form: a heavier
/// line and the key part filled.
enum Glyph {
  home,
  ekubs,
  inbox,
  profile,
  pot,
  calendar,
  seat,
  idCard,
  verified,
  discover,
  code,
  create,
  pay,
  members,
  goal,
}

class GlyphIcon extends StatelessWidget {
  const GlyphIcon(this.glyph, {super.key, this.size, this.color, this.active = false, this.semanticLabel});

  final Glyph glyph;
  final double? size;
  final Color? color;
  final bool active;
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    final theme = IconTheme.of(context);
    final s = size ?? theme.size ?? 24;
    final paint = CustomPaint(
      size: Size.square(s),
      painter: GlyphPainter(glyph, color ?? theme.color ?? const Color(0xFF16181D), active: active),
    );
    return semanticLabel == null
        ? ExcludeSemantics(child: paint)
        : Semantics(label: semanticLabel, image: true, child: paint);
  }
}

class GlyphPainter extends CustomPainter {
  GlyphPainter(this.glyph, this.color, {this.active = false});

  final Glyph glyph;
  final Color color;
  final bool active;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.shortestSide / 24);
    final line = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = active ? 2.1 : 1.75
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round
      ..color = color;
    final solid = Paint()..color = color;
    final tint = Paint()..color = color.withValues(alpha: 0.16);
    void shape(Path p) {
      if (active) canvas.drawPath(p, tint);
      canvas.drawPath(p, line);
    }

    void dot(double x, double y, double r, {bool fill = true}) =>
        canvas.drawCircle(Offset(x, y), r, fill ? solid : line);

    switch (glyph) {
      case Glyph.home:
        shape(
          Path()
            ..moveTo(4.5, 10.5)
            ..lineTo(12, 4.2)
            ..lineTo(19.5, 10.5)
            ..lineTo(19.5, 18.5)
            ..quadraticBezierTo(19.5, 19.8, 18.2, 19.8)
            ..lineTo(5.8, 19.8)
            ..quadraticBezierTo(4.5, 19.8, 4.5, 18.5)
            ..close(),
        );
        dot(12, 14.2, 2.3, fill: active);
      case Glyph.ekubs:
        _ring(canvas, line, 12, 12, 8, active: active ? solid : null);
        dot(12, 12, 2.1);
      case Glyph.create:
        _ring(canvas, line, 12, 12, 8.5, skip: 0);
        canvas
          ..drawLine(const Offset(12, 8.3), const Offset(12, 15.7), line)
          ..drawLine(const Offset(8.3, 12), const Offset(15.7, 12), line);
      case Glyph.inbox:
        shape(
          Path()
            ..moveTo(6.2, 16.6)
            ..lineTo(6.2, 11)
            ..arcToPoint(const Offset(17.8, 11), radius: const Radius.circular(5.8))
            ..lineTo(17.8, 16.6)
            ..lineTo(19.4, 18.2)
            ..lineTo(4.6, 18.2)
            ..close(),
        );
        canvas.drawLine(const Offset(10.4, 20.6), const Offset(13.6, 20.6), line);
        dot(12, 3.6, 1.1);
      case Glyph.profile:
        shape(Path()..addOval(Rect.fromCircle(center: const Offset(12, 8.6), radius: 3.6)));
        canvas.drawPath(
          Path()
            ..moveTo(5, 19.6)
            ..cubicTo(5, 15.9, 8.1, 13.9, 12, 13.9)
            ..cubicTo(15.9, 13.9, 19, 15.9, 19, 19.6),
          line,
        );
      case Glyph.pot:
        // The pot: a clay jar with the coin of this round going in.
        shape(
          Path()
            ..moveTo(7.6, 8.8)
            ..cubicTo(4.4, 11.2, 4.6, 19.8, 12, 19.8)
            ..cubicTo(19.4, 19.8, 19.6, 11.2, 16.4, 8.8)
            ..close(),
        );
        canvas.drawLine(const Offset(6.6, 8.8), const Offset(17.4, 8.8), line);
        dot(12, 4.4, 2, fill: true);
      case Glyph.calendar:
        shape(Path()..addRRect(RRect.fromLTRBR(4.2, 5.6, 19.8, 19.8, const Radius.circular(2.6))));
        canvas
          ..drawLine(const Offset(4.2, 10), const Offset(19.8, 10), line)
          ..drawLine(const Offset(8.4, 3.6), const Offset(8.4, 7.2), line)
          ..drawLine(const Offset(15.6, 3.6), const Offset(15.6, 7.2), line);
        dot(15.2, 15, 1.5);
      case Glyph.seat:
        canvas
          ..drawPath(
            Path()
              ..moveTo(7.4, 4.6)
              ..lineTo(7.4, 19.6)
              ..moveTo(7.4, 13)
              ..lineTo(15.6, 13)
              ..quadraticBezierTo(17.2, 13, 17.2, 14.6)
              ..lineTo(17.2, 19.6),
            line,
          )
          ..drawLine(const Offset(10.2, 9.6), const Offset(15.6, 9.6), line);
        if (active) dot(12.6, 11.3, 1.2);
      case Glyph.idCard:
        shape(Path()..addRRect(RRect.fromLTRBR(3.4, 5.8, 20.6, 18.2, const Radius.circular(2.4))));
        dot(8.8, 10.8, 1.9, fill: active);
        if (!active) canvas.drawCircle(const Offset(8.8, 10.8), 1.9, line);
        canvas
          ..drawPath(
            Path()
              ..moveTo(6, 15.4)
              ..quadraticBezierTo(8.8, 12.9, 11.6, 15.4),
            line,
          )
          ..drawLine(const Offset(14, 10.2), const Offset(17.6, 10.2), line)
          ..drawLine(const Offset(14, 13.6), const Offset(16.6, 13.6), line);
      case Glyph.verified:
        shape(
          Path()
            ..moveTo(12, 3.4)
            ..lineTo(18.8, 6)
            ..lineTo(18.8, 11.4)
            ..cubicTo(18.8, 15.9, 15.8, 19.2, 12, 20.6)
            ..cubicTo(8.2, 19.2, 5.2, 15.9, 5.2, 11.4)
            ..lineTo(5.2, 6)
            ..close(),
        );
        canvas.drawPath(
          Path()
            ..moveTo(8.9, 12)
            ..lineTo(11.1, 14.2)
            ..lineTo(15.2, 9.9),
          line,
        );
      case Glyph.discover:
        canvas.drawCircle(const Offset(12, 12), 8.6, line);
        final needle = Path()
          ..moveTo(15.4, 8.6)
          ..lineTo(13.4, 13.4)
          ..lineTo(8.6, 15.4)
          ..lineTo(10.6, 10.6)
          ..close();
        if (active) canvas.drawPath(needle, solid);
        canvas.drawPath(needle, line);
      case Glyph.code:
        for (final (x, y) in const [(4.2, 4.2), (14.0, 4.2), (4.2, 14.0)]) {
          shape(Path()..addRRect(RRect.fromLTRBR(x, y, x + 5.8, y + 5.8, const Radius.circular(1.4))));
        }
        for (final (x, y) in const [(15.2, 15.2), (18.8, 15.2), (17.0, 17.0), (15.2, 18.8), (18.8, 18.8)]) {
          dot(x, y, 0.95);
        }
      case Glyph.pay:
        // A coin, and the arrow of money going in.
        shape(Path()..addOval(Rect.fromCircle(center: const Offset(12, 14.4), radius: 5.6)));
        canvas
          ..drawCircle(const Offset(12, 14.4), 2.6, line)
          ..drawLine(const Offset(12, 2.8), const Offset(12, 6.6), line)
          ..drawPath(
            Path()
              ..moveTo(10, 4.8)
              ..lineTo(12, 6.8)
              ..lineTo(14, 4.8),
            line,
          );
      case Glyph.members:
        shape(Path()..addOval(Rect.fromCircle(center: const Offset(9.2, 9), radius: 3.1)));
        canvas
          ..drawPath(
            Path()
              ..moveTo(3.6, 19)
              ..cubicTo(3.6, 15.7, 6, 13.6, 9.2, 13.6)
              ..cubicTo(12.4, 13.6, 14.8, 15.7, 14.8, 19),
            line,
          )
          ..drawArc(Rect.fromCircle(center: const Offset(16.4, 8.6), radius: 2.6), -2.2, 4.4, false, line)
          ..drawPath(
            Path()
              ..moveTo(16.8, 13.4)
              ..cubicTo(18.9, 13.7, 20.4, 15.5, 20.4, 18.2),
            line,
          );
      case Glyph.goal:
        // A flag on a hill: where the savings are going.
        canvas
          ..drawLine(const Offset(7, 20), const Offset(7, 4), line)
          ..drawPath(
            Path()
              ..moveTo(3.6, 20)
              ..lineTo(20.4, 20),
            line,
          );
        shape(
          Path()
            ..moveTo(7, 4.6)
            ..lineTo(17.6, 7.6)
            ..lineTo(7, 10.8)
            ..close(),
        );
    }
  }

  /// The members' ring from the brand mark: six arcs with gaps. [active] marks one turn.
  static void _ring(Canvas canvas, Paint line, double cx, double cy, double r, {Paint? active, int? skip}) {
    const step = 2 * math.pi / 6, gap = 0.5;
    final rect = Rect.fromCircle(center: Offset(cx, cy), radius: r);
    for (var i = 0; i < 6; i++) {
      if (i == skip) continue;
      final p = i == 1 && active != null
          ? (Paint()
              ..style = PaintingStyle.stroke
              ..strokeWidth = line.strokeWidth * 1.7
              ..strokeCap = StrokeCap.round
              ..color = line.color)
          : line;
      canvas.drawArc(rect, -math.pi / 2 + gap / 2 + i * step, step - gap, false, p);
    }
  }

  @override
  bool shouldRepaint(GlyphPainter old) => old.glyph != glyph || old.color != color || old.active != active;
}
