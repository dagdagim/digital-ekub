import 'dart:math' as math;

import 'package:flutter/services.dart' show SystemUiOverlayStyle;
import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../../shared/theme/theme.dart';
import '../../shared/ui.dart';

/// The welcome pages, shown once before the first sign-in: what an Ekub is, how payments are
/// kept on the record, and how the pot goes round. Each page has a small drawing that moves the
/// way the idea does; the drawings turn in perspective as the pages are swiped.
///
/// They are always dark, whatever the phone's theme: the app's own ink, lit from behind the
/// drawing with the pot's yellow, as the evening after the yellow splash. No new colours: the dark
/// palette, its yellow, and white.
class OnboardingScreen extends StatefulWidget {
  const OnboardingScreen({super.key, required this.onCreateAccount, required this.onSignIn});

  final VoidCallback onCreateAccount;
  final VoidCallback onSignIn;

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final _pages = PageController();
  int _index = 0;

  static const _count = 3;

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  void _next() {
    if (_index == _count - 1) {
      widget.onCreateAccount();
      return;
    }
    _pages.nextPage(duration: const Duration(milliseconds: 420), curve: Curves.easeOutCubic);
  }

  @override
  Widget build(BuildContext context) => Theme(
    data: buildTheme(Brightness.dark),
    child: AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Builder(builder: _content),
    ),
  );

  Widget _content(BuildContext context) {
    final l = AppLocalizations.of(context);
    final c = context.colors;
    final text = Theme.of(context).textTheme;
    final last = _index == _count - 1;
    final copy = [
      (l.onboardCircleTitle, l.onboardCircleBody),
      (l.onboardRecordTitle, l.onboardRecordBody),
      (l.onboardPotTitle, l.onboardPotBody),
    ];
    final tags = [l.onboardCircleTag, l.onboardRecordTag, l.onboardPotTag];
    return Scaffold(
      backgroundColor: c.sunken,
      body: DecoratedBox(
        // A soft yellow light behind the drawing, falling off into the ink.
        decoration: BoxDecoration(
          gradient: RadialGradient(
            center: const Alignment(0, -0.38),
            radius: 0.95,
            colors: [Color.alphaBlend(c.gold.withValues(alpha: 0.13), c.surface), c.canvas, c.sunken],
            stops: const [0, 0.55, 1],
          ),
        ),
        child: SafeArea(
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(Space.s5, Space.s3, Space.s2, 0),
                child: Row(
                  children: [
                    const BrandMark(size: 26),
                    const SizedBox(width: Space.s2),
                    Text(l.appTitle, style: text.titleMedium?.copyWith(letterSpacing: 0.2)),
                    const Spacer(),
                    AnimatedOpacity(
                      opacity: last ? 0 : 1,
                      duration: const Duration(milliseconds: 200),
                      child: TextButton(
                        key: const ValueKey('onboarding-skip'),
                        onPressed: last ? null : widget.onSignIn,
                        child: Text(l.onboardSkip),
                      ),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: PageView.builder(
                  controller: _pages,
                  itemCount: _count,
                  onPageChanged: (i) => setState(() => _index = i),
                  itemBuilder: (context, i) => _Page(
                    index: i,
                    controller: _pages,
                    art: switch (i) {
                      0 => const _CircleArt(),
                      1 => const _RecordArt(),
                      _ => const _PotArt(),
                    },
                    tag: tags[i],
                    title: copy[i].$1,
                    body: copy[i].$2,
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(Space.s6, Space.s2, Space.s6, Space.s4),
                child: Column(
                  children: [
                    Semantics(
                      label: l.onboardStep('${_index + 1}', '$_count'),
                      child: Row(
                        children: [
                          for (var i = 0; i < _count; i++)
                            Expanded(
                              flex: i == _index ? 3 : 1,
                              child: AnimatedContainer(
                                duration: const Duration(milliseconds: 320),
                                curve: Curves.easeOutCubic,
                                margin: const EdgeInsets.symmetric(horizontal: 3),
                                height: 3,
                                decoration: BoxDecoration(
                                  color: i <= _index ? c.gold : c.lineStrong,
                                  borderRadius: BorderRadius.circular(2),
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                    const SizedBox(height: Space.s6),
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton(
                        key: const ValueKey('onboarding-next'),
                        onPressed: _next,
                        style: FilledButton.styleFrom(
                          backgroundColor: c.gold,
                          foregroundColor: EkubColors.sunInk,
                          minimumSize: const Size.fromHeight(56),
                          shape: const StadiumBorder(),
                          textStyle: text.titleSmall?.copyWith(fontWeight: FontWeight.w700, letterSpacing: 0.2),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(last ? l.createAccount : l.onboardNext),
                            const SizedBox(width: Space.s2),
                            const Icon(Icons.arrow_forward_rounded, size: 20),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: Space.s2),
                    TextButton(
                      key: const ValueKey('onboarding-sign-in'),
                      onPressed: widget.onSignIn,
                      child: Text(l.onboardHaveAccount),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// One page: the drawing turns and slides with the swipe, the words follow a little faster.
class _Page extends StatelessWidget {
  const _Page({
    required this.index,
    required this.controller,
    required this.art,
    required this.tag,
    required this.title,
    required this.body,
  });

  final int index;
  final PageController controller;
  final Widget art;
  final String tag, title, body;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final text = Theme.of(context).textTheme;
    return AnimatedBuilder(
      animation: controller,
      builder: (context, child) {
        final page = controller.hasClients && controller.position.haveDimensions
            ? controller.page ?? controller.initialPage.toDouble()
            : 0.0;
        final d = (index - page).clamp(-1.0, 1.0);
        final width = MediaQuery.sizeOf(context).width;
        return Column(
          children: [
            Expanded(
              child: Opacity(
                opacity: (1 - d.abs() * 0.7).clamp(0.0, 1.0),
                child: Transform(
                  alignment: d > 0 ? Alignment.centerLeft : Alignment.centerRight,
                  transform: Matrix4.identity()
                    ..setEntry(3, 2, 0.0012)
                    ..translateByDouble(d * width * 0.18, 0, 0, 1)
                    ..rotateY(d * -0.75),
                  child: art,
                ),
              ),
            ),
            Transform.translate(
              offset: Offset(d * width * 0.35, 0),
              child: Container(
                // The same height on every page, so titles line up as the pages turn.
                constraints: const BoxConstraints(minHeight: 208),
                alignment: Alignment.topLeft,
                padding: const EdgeInsets.fromLTRB(Space.s6, Space.s4, Space.s6, 0),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // "01 — THE CIRCLE": a numbered chapter line in the pot's yellow.
                    Row(
                      children: [
                        Text(
                          '0${index + 1}',
                          style: text.labelLarge?.copyWith(
                            color: c.gold,
                            fontWeight: FontWeight.w700,
                            letterSpacing: 1.6,
                            fontFeatures: const [FontFeature.tabularFigures()],
                          ),
                        ),
                        Container(
                          width: 28,
                          height: 1.5,
                          margin: const EdgeInsets.symmetric(horizontal: Space.s3),
                          color: c.gold.withValues(alpha: 0.7),
                        ),
                        Flexible(
                          child: Text(
                            tag.toUpperCase(),
                            overflow: TextOverflow.ellipsis,
                            style: text.labelLarge?.copyWith(
                              color: c.gold,
                              fontWeight: FontWeight.w600,
                              letterSpacing: 2.4,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: Space.s4),
                    Text(title, style: text.headlineMedium?.copyWith(fontSize: 30, height: 1.12, letterSpacing: -0.6)),
                    const SizedBox(height: Space.s3),
                    Text(body, style: text.bodyLarge?.copyWith(color: c.ink2, height: 1.55)),
                  ],
                ),
              ),
            ),
          ],
        );
      },
    );
  }
}

/// A loop that runs while its page is on screen and stays still under reduced motion.
mixin _Looping<T extends StatefulWidget> on State<T>, SingleTickerProviderStateMixin<T> {
  Duration get period;
  late final AnimationController loop = AnimationController(vsync: this, duration: period);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      loop.value = 0.35;
      loop.stop();
    } else if (!loop.isAnimating) {
      loop.repeat();
    }
  }

  @override
  void dispose() {
    loop.dispose();
    super.dispose();
  }
}

/// Members of the drawings, by the first letter of an Ethiopian name.
const _initials = ['ሀ', 'መ', 'ሰ', 'ዮ', 'ት', 'ብ'];

Color _tint(BuildContext context, int i) => avatarTone(context, i).$1;

class _Member extends StatelessWidget {
  const _Member(this.index, {this.size = 44, this.ring});

  final int index;
  final double size;
  final Color? ring;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: _tint(context, index),
        border: Border.all(color: ring ?? c.surface, width: ring == null ? 2 : 3),
        boxShadow: [BoxShadow(color: c.ink.withValues(alpha: 0.10), blurRadius: 10, offset: const Offset(0, 4))],
      ),
      child: Text(
        _initials[index % 6],
        style: TextStyle(color: c.ink, fontSize: size * 0.38, fontWeight: FontWeight.w600, height: 1),
      ),
    );
  }
}

/// Page 1: six members turn around the pot on a tilted ring; whoever passes the front holds the
/// gold turn.
class _CircleArt extends StatefulWidget {
  const _CircleArt();

  @override
  State<_CircleArt> createState() => _CircleArtState();
}

class _CircleArtState extends State<_CircleArt> with SingleTickerProviderStateMixin, _Looping<_CircleArt> {
  @override
  Duration get period => const Duration(seconds: 18);

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return LayoutBuilder(
      builder: (context, box) {
        final side = math.min(box.maxWidth, box.maxHeight * 1.25);
        final rx = side * 0.41, ry = rx * 0.36;
        final center = Offset(box.maxWidth / 2, box.maxHeight * 0.54);
        return AnimatedBuilder(
          animation: loop,
          builder: (context, _) {
            final base = loop.value * 2 * math.pi;
            final members = [for (var i = 0; i < 6; i++) (i: i, a: base + i * math.pi / 3)]
              ..sort((x, y) => math.sin(x.a).compareTo(math.sin(y.a)));
            // The member nearest the front holds the turn.
            final front = members.last.i;
            Widget place(({int i, double a}) m) {
              final depth = (math.sin(m.a) + 1) / 2;
              final size = 40 + 18 * depth;
              final p = center + Offset(math.cos(m.a) * rx, math.sin(m.a) * ry);
              return Positioned(
                left: p.dx - size / 2,
                top: p.dy - size / 2 - 6,
                child: Opacity(
                  opacity: 0.55 + 0.45 * depth,
                  child: _Member(m.i, size: size, ring: m.i == front ? c.gold : null),
                ),
              );
            }

            return Stack(
              clipBehavior: Clip.none,
              children: [
                Positioned.fill(
                  child: CustomPaint(
                    painter: _OrbitPainter(center: center, rx: rx, ry: ry, track: c.lineStrong, shade: c.ink),
                  ),
                ),
                for (final m in members.where((m) => math.sin(m.a) < 0)) place(m),
                Positioned(
                  left: center.dx - 36,
                  top: center.dy - 52,
                  child: _CoinStack(width: 72, coins: 4 + (math.sin(base * 3) > 0 ? 1 : 0)),
                ),
                for (final m in members.where((m) => math.sin(m.a) >= 0)) place(m),
              ],
            );
          },
        );
      },
    );
  }
}

class _OrbitPainter extends CustomPainter {
  _OrbitPainter({required this.center, required this.rx, required this.ry, required this.track, required this.shade});

  final Offset center;
  final double rx, ry;
  final Color track, shade;

  @override
  void paint(Canvas canvas, Size size) {
    final oval = Rect.fromCenter(center: center, width: rx * 2, height: ry * 2);
    canvas.drawOval(
      oval.shift(const Offset(0, 14)).inflate(6),
      Paint()
        ..color = shade.withValues(alpha: 0.05)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 12),
    );
    // The ring, in six pieces like the mark.
    const gap = 0.22;
    for (var i = 0; i < 6; i++) {
      canvas.drawArc(
        oval,
        i * math.pi / 3 + gap / 2,
        math.pi / 3 - gap,
        false,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 3
          ..strokeCap = StrokeCap.round
          ..color = track,
      );
    }
  }

  @override
  bool shouldRepaint(_OrbitPainter old) => old.center != center || old.rx != rx || old.track != track;
}

/// The pot: a short stack of coins seen from slightly above.
class _CoinStack extends StatelessWidget {
  const _CoinStack({required this.width, required this.coins});

  final double width;
  final int coins;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return CustomPaint(
      size: Size(width, width * 0.9),
      painter: _CoinStackPainter(coins: coins, face: c.gold, edge: const Color(0xFFD99B00), mark: EkubColors.sunInk),
    );
  }
}

class _CoinStackPainter extends CustomPainter {
  _CoinStackPainter({required this.coins, required this.face, required this.edge, required this.mark});

  final int coins;
  final Color face, edge, mark;

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width, h = w * 0.36, thick = w * 0.09;
    final bottom = size.height - h / 2;
    for (var k = 0; k < coins; k++) {
      final cy = bottom - k * thick;
      final top = Rect.fromCenter(center: Offset(w / 2, cy - thick), width: w, height: h);
      final low = Rect.fromCenter(center: Offset(w / 2, cy), width: w, height: h);
      final side = Path()
        ..addArc(low, 0, math.pi)
        ..lineTo(0, cy - thick)
        ..arcTo(top, math.pi, -math.pi, false)
        ..close();
      canvas.drawPath(side, Paint()..color = edge);
      canvas.drawOval(top, Paint()..color = face);
      canvas.drawOval(
        top.deflate(w * 0.1),
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.4
          ..color = edge.withValues(alpha: 0.7),
      );
      if (k == coins - 1) {
        canvas.drawOval(Rect.fromCenter(center: top.center, width: w * 0.22, height: h * 0.22), Paint()..color = mark);
      }
    }
  }

  @override
  bool shouldRepaint(_CoinStackPainter old) => old.coins != coins || old.face != face;
}

/// Page 2: this round's sheet, floating, ticks itself off member by member as receipts are
/// confirmed; last round's sheet sits behind it.
class _RecordArt extends StatefulWidget {
  const _RecordArt();

  @override
  State<_RecordArt> createState() => _RecordArtState();
}

class _RecordArtState extends State<_RecordArt> with SingleTickerProviderStateMixin, _Looping<_RecordArt> {
  @override
  Duration get period => const Duration(milliseconds: 6400);

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return AnimatedBuilder(
      animation: loop,
      builder: (context, _) {
        final v = loop.value;
        final bob = math.sin(v * 2 * math.pi);
        final confirmed = (v * 6).floor().clamp(0, 4);
        Widget sheet({required bool back}) => Transform(
          alignment: Alignment.center,
          transform: Matrix4.identity()
            ..setEntry(3, 2, 0.0014)
            ..translateByDouble(back ? 26 : 0, back ? -22 : bob * 6, 0, 1)
            ..rotateX(back ? 0.42 : 0.32 + bob * 0.03)
            ..rotateY(back ? -0.46 : -0.36 + bob * 0.05)
            ..rotateZ(back ? 0.07 : 0.02),
          child: _Sheet(round: back ? 2 : 3, confirmed: back ? 4 : confirmed, faded: back),
        );
        // Scaled down to fit short screens; never up.
        return Center(
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: SizedBox(
              width: 300,
              height: 330,
              child: Stack(
                alignment: Alignment.center,
                children: [
                  Positioned(
                    bottom: 4,
                    child: Container(
                      width: 200 - bob * 12,
                      height: 18,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(100),
                        boxShadow: [BoxShadow(color: c.ink.withValues(alpha: 0.10), blurRadius: 18)],
                      ),
                    ),
                  ),
                  sheet(back: true),
                  sheet(back: false),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}

class _Sheet extends StatelessWidget {
  const _Sheet({required this.round, required this.confirmed, this.faded = false});

  final int round, confirmed;
  final bool faded;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Opacity(
      opacity: faded ? 0.55 : 1,
      child: Container(
        width: 232,
        padding: const EdgeInsets.all(Space.s4),
        decoration: BoxDecoration(
          color: c.surface,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: c.line),
          boxShadow: [BoxShadow(color: c.ink.withValues(alpha: 0.10), blurRadius: 24, offset: const Offset(0, 12))],
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const BrandMark(size: 20),
                const SizedBox(width: Space.s2),
                Text(
                  '$round / 6',
                  style: TextStyle(color: c.ink2, fontSize: 13, fontWeight: FontWeight.w600),
                ),
                const SizedBox(width: Space.s2),
                Expanded(
                  child: Text(
                    '2,500 ETB',
                    textAlign: TextAlign.end,
                    maxLines: 1,
                    overflow: TextOverflow.fade,
                    softWrap: false,
                    style: TextStyle(
                      color: c.ink,
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: Space.s3),
            Divider(height: 1, color: c.line),
            for (var i = 0; i < 5; i++)
              Padding(
                padding: const EdgeInsets.only(top: Space.s3),
                child: Row(
                  children: [
                    _Member(i, size: 28),
                    const SizedBox(width: Space.s3),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          _Bar(width: 70.0 + (i * 23) % 40, color: c.lineStrong),
                          const SizedBox(height: 5),
                          _Bar(width: 44.0 + (i * 17) % 26, color: c.line),
                        ],
                      ),
                    ),
                    AnimatedSwitcher(
                      duration: const Duration(milliseconds: 260),
                      transitionBuilder: (child, a) => ScaleTransition(scale: a, child: child),
                      child: i < confirmed
                          ? Icon(Icons.check_circle_rounded, key: const ValueKey('ok'), size: 22, color: c.good)
                          : Icon(Icons.schedule_rounded, key: const ValueKey('wait'), size: 20, color: c.ink3),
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

class _Bar extends StatelessWidget {
  const _Bar({required this.width, required this.color});

  final double width;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
    width: width,
    height: 7,
    decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(4)),
  );
}

/// Page 3: the members stand in the agreed order and the pot hops along them, one round at a
/// time, turning over as it goes; each one who has received it is ticked.
class _PotArt extends StatefulWidget {
  const _PotArt();

  @override
  State<_PotArt> createState() => _PotArtState();
}

class _PotArtState extends State<_PotArt> with SingleTickerProviderStateMixin, _Looping<_PotArt> {
  @override
  Duration get period => const Duration(milliseconds: 8400);

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return LayoutBuilder(
      builder: (context, box) {
        final w = math.min(box.maxWidth, 380.0);
        final left = (box.maxWidth - w) / 2 + 28;
        final span = w - 56;
        final baseY = box.maxHeight * 0.66;
        Offset slot(int i) {
          final x = i / 5;
          // A shallow arc, as if the members stood round a table seen from the side.
          return Offset(left + span * x, baseY - math.sin(x * math.pi) * 46);
        }

        return AnimatedBuilder(
          animation: loop,
          builder: (context, _) {
            final v = loop.value * 7; // six hops, then a rest
            final at = v.floor().clamp(0, 5);
            final hop = (v - v.floor()).clamp(0.0, 1.0);
            final moving = v < 6 && hop > 0.55;
            final k = moving ? Curves.easeInOut.transform((hop - 0.55) / 0.45) : 0.0;
            final from = slot(at), to = slot(math.min(at + 1, 5));
            final coinAt = Offset.lerp(from, to, k)! - Offset(0, 64 + math.sin(k * math.pi) * 38);
            final received = v >= 6 ? 6 : at + (moving && k > 0.9 ? 1 : 0);
            return Stack(
              clipBehavior: Clip.none,
              children: [
                Positioned.fill(
                  child: CustomPaint(
                    painter: _PathPainter(points: [for (var i = 0; i < 6; i++) slot(i)], color: c.lineStrong),
                  ),
                ),
                for (var i = 0; i < 6; i++) ...[
                  Positioned(
                    left: slot(i).dx - 24,
                    top: slot(i).dy - 24,
                    child: _Member(i, size: 48, ring: i == at && v < 6 ? c.gold : null),
                  ),
                  Positioned(
                    left: slot(i).dx - 11,
                    top: slot(i).dy + 30,
                    child: Container(
                      width: 22,
                      height: 22,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: i < received ? c.good : c.surface,
                        border: Border.all(color: i < received ? c.good : c.lineStrong),
                      ),
                      child: i < received
                          ? Icon(Icons.check_rounded, size: 14, color: c.surface)
                          : Text(
                              '${i + 1}',
                              style: TextStyle(fontSize: 11, color: c.ink2, fontWeight: FontWeight.w600),
                            ),
                    ),
                  ),
                ],
                if (v < 6)
                  Positioned(
                    left: coinAt.dx - 22,
                    top: coinAt.dy - 22,
                    child: Transform(
                      alignment: Alignment.center,
                      transform: Matrix4.identity()
                        ..setEntry(3, 2, 0.004)
                        ..rotateY(k * math.pi * 2)
                        ..rotateX(0.25),
                      child: const _PotCoin(size: 44),
                    ),
                  ),
              ],
            );
          },
        );
      },
    );
  }
}

class _PathPainter extends CustomPainter {
  _PathPainter({required this.points, required this.color});

  final List<Offset> points;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..strokeWidth = 2
      ..strokeCap = StrokeCap.round;
    for (var i = 0; i < points.length - 1; i++) {
      final a = points[i], b = points[i + 1];
      // Dotted: the order is agreed, the steps are not yet taken.
      for (var t = 0.22; t < 0.8; t += 0.09) {
        canvas.drawCircle(Offset.lerp(a, b, t)!, 1.6, paint);
      }
    }
  }

  @override
  bool shouldRepaint(_PathPainter old) => old.points != points || old.color != color;
}

class _PotCoin extends StatelessWidget {
  const _PotCoin({required this.size});

  final double size;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: c.gold,
        border: Border.all(color: EkubColors.sunInk, width: 2),
        boxShadow: [BoxShadow(color: c.gold.withValues(alpha: 0.35), blurRadius: 16, offset: const Offset(0, 8))],
      ),
      child: BrandMark(size: size * 0.6, onSun: true),
    );
  }
}
