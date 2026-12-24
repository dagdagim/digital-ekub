import 'dart:math' as math;

import 'package:api_client/api_client.dart';
import 'package:flutter/scheduler.dart' show Ticker;
import 'package:flutter/services.dart' show HapticFeedback;
import 'package:material_ui/material_ui.dart';

import 'format.dart';
import 'glyphs.dart';
import 'motion.dart';
import 'theme/theme.dart' show ethiopicFallback, sansFont, wideFont;
import 'theme/tokens.dart';

/// The app's physical layer: surfaces that lean under a finger, the Ekub as a ring of coins that
/// turns, coins that press down, figures that roll into place. All of it is drawn from the brand
/// (members on a ring, the pot in the middle, the yellow of the turn) rather than borrowed
/// effects, and all of it goes still when motion is off.

// ---------------------------------------------------------------------------------------------
// Tilt

/// A surface that leans towards the finger in perspective, with a band of light crossing it as
/// it turns; it settles back when let go. On arrival the light sweeps across once. It listens to
/// raw pointers, so scrolling, buttons and drags inside keep working.
class TiltSurface extends StatefulWidget {
  const TiltSurface({
    super.key,
    required this.child,
    this.borderRadius = const BorderRadius.all(Radius.circular(Radii.xl)),
    this.maxTilt = 0.085,
    this.sheen = 0.32,
    this.intro = true,
  });

  final Widget child;
  final BorderRadius borderRadius;

  /// Radians at the edge.
  final double maxTilt;

  /// Strength of the light band, 0 for none.
  final double sheen;
  final bool intro;

  @override
  State<TiltSurface> createState() => _TiltSurfaceState();
}

class _TiltSurfaceState extends State<TiltSurface> with SingleTickerProviderStateMixin {
  late final AnimationController _intro = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1700),
  );
  var _target = Offset.zero;
  var _down = false;
  var _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_started) {
      _started = true;
      if (widget.intro && widget.sheen > 0 && Motion.on(context)) _intro.forward();
    }
  }

  @override
  void dispose() {
    _intro.dispose();
    super.dispose();
  }

  void _point(PointerEvent e) {
    final box = context.findRenderObject() as RenderBox?;
    if (box == null || !box.hasSize) return;
    final p = box.globalToLocal(e.position);
    setState(() {
      _down = true;
      _target = Offset(
        (p.dx / box.size.width * 2 - 1).clamp(-1.0, 1.0),
        (p.dy / box.size.height * 2 - 1).clamp(-1.0, 1.0),
      );
    });
  }

  void _release(PointerEvent _) => setState(() {
    _down = false;
    _target = Offset.zero;
  });

  @override
  Widget build(BuildContext context) {
    if (!Motion.on(context)) return widget.child;
    return Listener(
      onPointerDown: _point,
      onPointerMove: _point,
      onPointerUp: _release,
      onPointerCancel: _release,
      child: AnimatedScale(
        scale: _down ? 0.985 : 1,
        duration: _down ? Motion.quick : Motion.slow,
        curve: _down ? Curves.easeOut : Motion.answer,
        child: TweenAnimationBuilder<Offset>(
          tween: Tween(begin: Offset.zero, end: _target),
          duration: _down ? const Duration(milliseconds: 150) : const Duration(milliseconds: 650),
          curve: _down ? Curves.easeOut : Motion.answer,
          child: widget.child,
          builder: (context, t, child) => Transform(
            alignment: Alignment.center,
            // The touched side sinks: with this perspective a negative z comes closer.
            transform: Matrix4.identity()
              ..setEntry(3, 2, 0.0011)
              ..rotateX(t.dy * widget.maxTilt)
              ..rotateY(-t.dx * widget.maxTilt),
            child: widget.sheen <= 0
                ? child
                : Stack(
                    children: [
                      child!,
                      Positioned.fill(
                        child: IgnorePointer(
                          child: AnimatedBuilder(
                            animation: _intro,
                            builder: (context, _) => _Sheen(
                              borderRadius: widget.borderRadius,
                              tilt: t,
                              intro: _intro.isAnimating ? _intro.value : null,
                              strength: widget.sheen,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
          ),
        ),
      ),
    );
  }
}

class _Sheen extends StatelessWidget {
  const _Sheen({required this.borderRadius, required this.tilt, required this.intro, required this.strength});

  final BorderRadius borderRadius;
  final Offset tilt;
  final double? intro;
  final double strength;

  @override
  Widget build(BuildContext context) {
    final double centre, alpha;
    if (intro != null) {
      final v = Curves.easeInOutCubic.transform(intro!);
      centre = -0.25 + 1.5 * v;
      alpha = math.sin(math.pi * v) * strength;
    } else {
      centre = 0.5 - tilt.dx * 0.42 - tilt.dy * 0.22;
      alpha = (tilt.distance / 1.4).clamp(0.0, 1.0) * strength;
    }
    if (alpha <= 0.01) return const SizedBox.expand();
    final white = Colors.white;
    return ClipRRect(
      borderRadius: borderRadius,
      child: DecoratedBox(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: const Alignment(-1, -0.6),
            end: const Alignment(1, 0.6),
            colors: [
              white.withValues(alpha: 0),
              white.withValues(alpha: alpha),
              white.withValues(alpha: 0),
            ],
            stops: [(centre - 0.2).clamp(0.0, 1.0), centre.clamp(0.0, 1.0), (centre + 0.2).clamp(0.0, 1.0)],
          ),
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------------------------
// The Ekub as a ring of coins

/// The Ekub seen from a little above: one coin per member standing on a ring, the pot in the
/// middle, a line from the pot to the member whose round it is (their coin lifted, in white),
/// rounds already paid out in ink with a tick, the customer's own turn ringed. It turns slowly on
/// its own and can be spun with a finger; a coin passing the front gives a light tick.
class EkubOrbit extends StatefulWidget {
  const EkubOrbit({
    super.key,
    required this.members,
    required this.current,
    this.mine,
    this.ground = const Color(0xFFFFC72C),
    this.ink = EkubColors.sunInk,
    this.height = 132,
    this.semanticLabel,
  });

  /// Coins on the ring (members, one turn each).
  final int members;

  /// 0-based: the round in progress, whose member receives the pot.
  final int current;

  /// 0-based payout position of the customer, if known.
  final int? mine;

  /// The surface the ring stands on; far coins fade towards it.
  final Color ground;
  final Color ink;
  final double height;
  final String? semanticLabel;

  @override
  State<EkubOrbit> createState() => _EkubOrbitState();
}

class _EkubOrbitState extends State<EkubOrbit> with SingleTickerProviderStateMixin {
  late double _angle = _restAngle();
  double _velocity = 0;
  var _dragging = false;
  var _ambient = false;
  int? _front;
  Duration? _last;
  late final Ticker _ticker = createTicker(_tick);

  int get _n => widget.members.clamp(3, 30);

  /// At rest the coin whose round it is stands front right, so the pot and the line to it show.
  double _restAngle() => math.pi / 2 - 0.62 - 2 * math.pi * widget.current.clamp(0, 29) / widget.members.clamp(3, 30);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _ambient = Motion.ambient(context);
    _wake();
  }

  @override
  void didUpdateWidget(EkubOrbit old) {
    super.didUpdateWidget(old);
    if (old.current != widget.current || old.members != widget.members) _angle = _restAngle();
  }

  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }

  void _wake() {
    if ((_ambient || _velocity != 0) && !_ticker.isActive) {
      _last = null;
      _ticker.start();
    }
  }

  void _tick(Duration elapsed) {
    final dt = _last == null ? 0.0 : (elapsed - _last!).inMicroseconds / 1e6;
    _last = elapsed;
    if (_dragging) return;
    setState(() {
      _angle += (_velocity + (_ambient ? 2 * math.pi / 56 : 0)) * dt;
      _velocity *= math.pow(0.08, dt).toDouble();
      if (_velocity.abs() < 0.02) _velocity = 0;
    });
    _detent();
    if (!_ambient && _velocity == 0) _ticker.stop();
  }

  /// A light tick each time another coin comes round to the front.
  void _detent() {
    final step = 2 * math.pi / _n;
    final front = (((math.pi / 2 - _angle) / step).round()) % _n;
    if (_front != null && front != _front && (_dragging || _velocity.abs() > 0.4)) HapticFeedback.selectionClick();
    _front = front;
  }

  double get _radius => (context.size?.width ?? 300) * 0.42;

  @override
  Widget build(BuildContext context) {
    final label = widget.semanticLabel;
    final paint = CustomPaint(
      size: Size(double.infinity, widget.height),
      painter: _OrbitPainter(
        n: _n,
        current: widget.current.clamp(0, _n - 1),
        mine: widget.mine,
        angle: _angle,
        ground: widget.ground,
        ink: widget.ink,
      ),
    );
    return Semantics(
      label: label,
      image: true,
      child: ExcludeSemantics(
        child: !Motion.on(context)
            ? paint
            : GestureDetector(
                behavior: HitTestBehavior.opaque,
                onHorizontalDragStart: (_) {
                  _dragging = true;
                  _velocity = 0;
                },
                onHorizontalDragUpdate: (d) {
                  setState(() => _angle += d.delta.dx / _radius);
                  _detent();
                },
                onHorizontalDragEnd: (d) {
                  _dragging = false;
                  _velocity = ((d.primaryVelocity ?? 0) / _radius).clamp(-14.0, 14.0);
                  _wake();
                },
                onHorizontalDragCancel: () => _dragging = false,
                child: paint,
              ),
      ),
    );
  }
}

class _OrbitPainter extends CustomPainter {
  _OrbitPainter({
    required this.n,
    required this.current,
    required this.mine,
    required this.angle,
    required this.ground,
    required this.ink,
  });

  final int n, current;
  final int? mine;
  final double angle;
  final Color ground, ink;

  static const _cream = Color(0xFFFFFBF0);

  @override
  void paint(Canvas canvas, Size size) {
    final cx = size.width / 2;
    final cy = size.height * 0.56;
    final rx = size.width * 0.42;
    final ry = math.min(rx * 0.28, size.height * 0.27);
    final coinR = (2 * math.pi * rx / n * 0.26).clamp(7.0, 19.0);

    // The floor: a soft shadow the ring stands on.
    canvas.drawOval(
      Rect.fromCenter(center: Offset(cx, cy + ry * 0.35), width: rx * 2.3, height: ry * 2.5),
      Paint()
        ..color = ink.withValues(alpha: 0.08)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 16),
    );
    canvas.drawOval(
      Rect.fromCenter(center: Offset(cx, cy), width: rx * 2, height: ry * 2),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.2
        ..color = ink.withValues(alpha: 0.22),
    );

    final coins = [
      for (var i = 0; i < n; i++)
        (i: i, x: math.cos(angle + 2 * math.pi * i / n), z: math.sin(angle + 2 * math.pi * i / n)),
    ]..sort((a, b) => a.z.compareTo(b.z));

    var potDone = false;
    for (final c in coins) {
      if (!potDone && c.z >= 0) {
        _pot(canvas, cx, cy, coinR, rx, ry);
        potDone = true;
      }
      _coin(canvas, c.i, cx + rx * c.x, cy + ry * c.z, c.z, coinR);
    }
    if (!potDone) _pot(canvas, cx, cy, coinR, rx, ry);
  }

  void _pot(Canvas canvas, double cx, double cy, double coinR, double rx, double ry) {
    // The hand: from the pot to the member whose round it is.
    final t = angle + 2 * math.pi * current / n;
    final depth = (math.sin(t) + 1) / 2;
    final s = 0.64 + 0.36 * depth;
    final to = Offset(cx + rx * math.cos(t), cy + ry * math.sin(t) - 14 * s);
    final from = Offset(cx, cy - coinR * 0.9);
    final hand = Paint()
      ..color = ink.withValues(alpha: 0.55)
      ..strokeWidth = 1.4
      ..strokeCap = StrokeCap.round;
    const dash = 4.0, gap = 4.0;
    final d = to - from;
    final len = d.distance;
    if (len > 1) {
      final u = d / len;
      for (var p = 0.0; p < len - coinR * s; p += dash + gap) {
        canvas.drawLine(from + u * p, from + u * math.min(p + dash, len), hand);
      }
    }

    // The pot: a short stack of coins lying flat.
    final pr = coinR * 1.25;
    for (var k = 0; k < 3; k++) {
      final y = cy - k * 4.0;
      canvas.drawOval(
        Rect.fromCenter(center: Offset(cx, y + 3), width: pr * 2, height: pr * 0.72),
        Paint()..color = Color.lerp(_cream, ink, 0.28)!,
      );
      canvas.drawOval(
        Rect.fromCenter(center: Offset(cx, y), width: pr * 2, height: pr * 0.72),
        Paint()..color = _cream,
      );
      canvas.drawOval(
        Rect.fromCenter(center: Offset(cx, y), width: pr * 2, height: pr * 0.72),
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1
          ..color = ink.withValues(alpha: 0.55),
      );
    }
    canvas.drawOval(
      Rect.fromCenter(center: Offset(cx, cy - 8), width: pr * 0.9, height: pr * 0.3),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1
        ..color = ink.withValues(alpha: 0.45),
    );
  }

  void _coin(Canvas canvas, int i, double x, double floorY, double z, double coinR) {
    final depth = (z + 1) / 2;
    final s = 0.64 + 0.36 * depth;
    final r = coinR * s;
    final isCurrent = i == current;
    final lift = isCurrent ? 14 * s : 0.0;
    final centre = Offset(x, floorY - r * 0.55 - lift);
    final fog = (1 - depth) * 0.42;

    // Its shadow on the floor (stays down when the coin is lifted).
    canvas.drawOval(
      Rect.fromCenter(center: Offset(x, floorY + 1), width: r * 1.7, height: r * 0.45),
      Paint()
        ..color = ink.withValues(alpha: (isCurrent ? 0.10 : 0.16) * (0.4 + 0.6 * depth))
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 3),
    );

    final Color face, edge;
    if (i < current) {
      face = ink;
      edge = Colors.black;
    } else if (isCurrent) {
      face = Colors.white;
      edge = const Color(0xFFD9A300);
    } else {
      face = Color.lerp(ground, ink, 0.16)!;
      edge = Color.lerp(ground, ink, 0.34)!;
    }
    Color fogged(Color c) => Color.lerp(c, ground, fog)!;

    // Thickness: the edge shows to the lower right, light comes from the upper left.
    canvas.drawCircle(centre + Offset(1.6 * s, 2.2 * s), r, Paint()..color = fogged(edge));
    final rect = Rect.fromCircle(center: centre, radius: r);
    canvas.drawCircle(
      centre,
      r,
      Paint()
        ..shader = RadialGradient(
          center: const Alignment(-0.4, -0.5),
          radius: 1.1,
          colors: [fogged(Color.lerp(face, Colors.white, i < current ? 0.12 : 0.35)!), fogged(face)],
        ).createShader(rect),
    );
    // Rim and a highlight on the upper left.
    canvas.drawCircle(
      centre,
      r * 0.78,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = math.max(0.8, r * 0.07)
        ..color = fogged(i < current ? Colors.white.withValues(alpha: 0.16) : ink.withValues(alpha: 0.14)),
    );
    canvas.drawArc(
      Rect.fromCircle(center: centre, radius: r * 0.9),
      math.pi * 1.05,
      math.pi * 0.5,
      false,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeWidth = math.max(0.8, r * 0.1)
        ..color = Colors.white.withValues(alpha: (i < current ? 0.22 : 0.55) * (1 - fog)),
    );

    if (i < current) {
      final tick = Path()
        ..moveTo(centre.dx - r * 0.36, centre.dy + r * 0.02)
        ..lineTo(centre.dx - r * 0.08, centre.dy + r * 0.3)
        ..lineTo(centre.dx + r * 0.4, centre.dy - r * 0.28);
      canvas.drawPath(
        tick,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = math.max(1.2, r * 0.16)
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round
          ..color = fogged(ground),
      );
    }
    if (isCurrent) {
      canvas.drawCircle(centre, r * 0.42, Paint()..color = Color.lerp(ground, Colors.white, 0.1)!);
    }
    if (i == mine) {
      canvas.drawCircle(
        centre,
        r + 3.5 * s,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.6
          ..color = fogged(ink),
      );
    }
  }

  @override
  bool shouldRepaint(_OrbitPainter old) =>
      old.angle != angle || old.n != n || old.current != current || old.mine != mine || old.ground != ground;
}

// ---------------------------------------------------------------------------------------------
// Figures

/// The big amount on a screen, its digits rolling up into place like a counter, the right-hand
/// ones last. Ends as a plain [MoneyText]-style string (screen readers hear only that).
class RollingMoney extends StatelessWidget {
  const RollingMoney(this.money, {super.key, this.color, this.fontSize = 44});

  final MoneyResponse money;
  final Color? color;
  final double fontSize;

  @override
  Widget build(BuildContext context) {
    final locale = Localizations.maybeLocaleOf(context)?.languageCode ?? 'en';
    final text = formatMoney(money, locale);
    final space = text.lastIndexOf(' ');
    final amount = space < 0 ? text : text.substring(0, space);
    final currency = space < 0 ? '' : text.substring(space);
    final ink = color ?? context.colors.ink;
    final style = TextStyle(
      fontFamily: wideFont,
      fontFamilyFallback: ethiopicFallback,
      fontSize: fontSize,
      height: 1.08,
      fontWeight: FontWeight.w800,
      color: ink,
      letterSpacing: fontSize * -0.035,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
    final unit = TextStyle(
      fontFamily: sansFont,
      fontFamilyFallback: ethiopicFallback,
      fontSize: math.max(14, fontSize * 0.42),
      fontWeight: FontWeight.w600,
      color: ink.withValues(alpha: 0.78),
    );
    final whole = Text.rich(
      TextSpan(
        children: [
          TextSpan(text: amount, style: style),
          TextSpan(text: currency, style: unit),
        ],
      ),
      maxLines: 1,
      softWrap: false,
    );
    if (!Motion.on(context)) return whole;
    final digits = amount.split('');
    return Semantics(
      label: text,
      child: ExcludeSemantics(
        child: TweenAnimationBuilder<double>(
          tween: Tween(begin: 0, end: 1),
          duration: const Duration(milliseconds: 1250),
          builder: (context, t, _) {
            if (t >= 1) return whole;
            final h = fontSize * 1.08;
            var k = 0;
            return Row(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.baseline,
              textBaseline: TextBaseline.alphabetic,
              children: [
                for (final ch in digits)
                  if (int.tryParse(ch) case final int d)
                    _Digit(digit: d, t: _stagger(t, k++, digits.length), height: h, style: style)
                  else
                    Text(ch, style: style),
                Text(currency, style: unit),
              ],
            );
          },
        ),
      ),
    );
  }

  static double _stagger(double t, int i, int n) {
    final start = 0.05 * i / math.max(1, n - 1);
    final end = 0.62 + 0.38 * i / math.max(1, n - 1);
    return Curves.easeOutCubic.transform(((t - start) / (end - start)).clamp(0.0, 1.0));
  }
}

class _Digit extends StatelessWidget {
  const _Digit({required this.digit, required this.t, required this.height, required this.style});

  final int digit;
  final double t, height;
  final TextStyle style;

  @override
  Widget build(BuildContext context) {
    // Rolls through one full turn of the wheel before settling on its digit.
    final pos = (10 + digit) * t;
    final base = pos.floor();
    final frac = pos - base;
    return SizedBox(
      height: height,
      child: ClipRect(
        child: Stack(
          children: [
            Opacity(opacity: 0, child: Text('$digit', style: style)),
            Positioned(
              top: -frac * height,
              left: 0,
              child: Column(
                children: [
                  for (var k = 0; k < 2; k++)
                    SizedBox(
                      height: height,
                      child: Text('${(base + k) % 10}', style: style),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------------------------
// Coins as buttons

/// A round coin standing a few millimetres proud of the page: it presses down under the finger
/// (its edge disappears) and gives a tick. [primary] is the yellow one.
class CoinButton extends StatefulWidget {
  const CoinButton({super.key, required this.glyph, required this.label, required this.onTap, this.primary = false});

  final Glyph glyph;
  final String label;
  final VoidCallback onTap;
  final bool primary;

  @override
  State<CoinButton> createState() => _CoinButtonState();
}

class _CoinButtonState extends State<CoinButton> {
  var _down = false;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final face = widget.primary ? c.gold : (dark ? c.surface2 : c.surface);
    final edge = widget.primary
        ? const Color(0xFFC99A0E)
        : (dark ? Colors.black : Color.lerp(c.lineStrong, c.ink, 0.12)!);
    final iconColor = widget.primary ? EkubColors.sunInk : c.ink;
    const size = 62.0, lip = 4.0;
    final press = _down && Motion.on(context) ? lip - 1 : 0.0;
    return Semantics(
      button: true,
      label: widget.label,
      child: ExcludeSemantics(
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTapDown: (_) => setState(() => _down = true),
          onTapCancel: () => setState(() => _down = false),
          onTapUp: (_) => setState(() => _down = false),
          onTap: () {
            HapticFeedback.lightImpact();
            widget.onTap();
          },
          child: Column(
            children: [
              SizedBox(
                width: size,
                height: size + lip,
                child: Stack(
                  children: [
                    Positioned(
                      top: lip,
                      child: Container(
                        width: size,
                        height: size,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: edge,
                          boxShadow: dark
                              ? null
                              : [
                                  BoxShadow(
                                    color: (widget.primary ? const Color(0xFFB98A00) : c.ink).withValues(
                                      alpha: _down ? 0.10 : 0.18,
                                    ),
                                    blurRadius: _down ? 6 : 14,
                                    offset: Offset(0, _down ? 3 : 7),
                                  ),
                                ],
                        ),
                      ),
                    ),
                    AnimatedPositioned(
                      duration: Motion.of(context, Motion.quick),
                      curve: Curves.easeOut,
                      top: press,
                      child: Container(
                        width: size,
                        height: size,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          gradient: RadialGradient(
                            center: const Alignment(-0.35, -0.45),
                            radius: 1.0,
                            colors: [Color.lerp(face, Colors.white, widget.primary ? 0.32 : 0.6)!, face],
                          ),
                          border: Border.all(
                            color: widget.primary ? const Color(0xFFE5B21C) : (dark ? c.lineStrong : c.line),
                          ),
                        ),
                        child: GlyphIcon(widget.glyph, color: iconColor, size: 26),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: Space.s2),
              Text(
                widget.label,
                textAlign: TextAlign.center,
                maxLines: 2,
                style: Theme.of(context).textTheme.labelMedium?.copyWith(color: c.ink, fontWeight: FontWeight.w600),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------------------------
// Banknote texture

/// The fine engraved rosette of a banknote, very faint: it gives money surfaces the feel of
/// printed security paper.
class Guilloche extends StatelessWidget {
  const Guilloche({super.key, required this.color, this.size = 220, this.loops = 14});

  final Color color;
  final double size;
  final int loops;

  @override
  Widget build(BuildContext context) => IgnorePointer(
    child: CustomPaint(size: Size.square(size), painter: _GuillochePainter(color, loops)),
  );
}

class _GuillochePainter extends CustomPainter {
  _GuillochePainter(this.color, this.loops);

  final Color color;
  final int loops;

  @override
  void paint(Canvas canvas, Size size) {
    final c = size.center(Offset.zero);
    final r = size.width / 2;
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 0.6
      ..isAntiAlias = true
      ..color = color;
    // Two engraved bands, each a set of the same wave shifted in phase, so the lines interlace.
    for (final (base, amp, k, lines) in [(0.72, 0.15, loops, 9), (0.42, 0.07, loops ~/ 2 + 1, 6)]) {
      for (var j = 0; j < lines; j++) {
        final phase = 2 * math.pi * j / (lines * k);
        final path = Path();
        const steps = 720;
        for (var s = 0; s <= steps; s++) {
          final a = 2 * math.pi * s / steps;
          final rr = r * (base + amp * math.sin(k * a + phase * k));
          final p = c + Offset(math.cos(a), math.sin(a)) * rr;
          s == 0 ? path.moveTo(p.dx, p.dy) : path.lineTo(p.dx, p.dy);
        }
        canvas.drawPath(path, paint);
      }
    }
  }

  @override
  bool shouldRepaint(_GuillochePainter old) => old.color != color || old.loops != loops;
}
