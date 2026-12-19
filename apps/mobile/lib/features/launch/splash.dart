import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../../shared/brand.dart';

const _green = Color(0xFF1C5A43);
const _mint = Color(0xFFE7F1EB);
const _gold = Color(0xFFE6B65E);

/// The start-up splash, continuing from the native one (the same mark, size and green): the
/// ring tips back in perspective, the turn goes once round the members, the pot rises, the name
/// comes in, and the whole thing lifts away to show the app.
class LaunchSplash extends StatefulWidget {
  const LaunchSplash({super.key, required this.child});

  final Widget child;

  @override
  State<LaunchSplash> createState() => _LaunchSplashState();
}

class _LaunchSplashState extends State<LaunchSplash> with SingleTickerProviderStateMixin {
  late final AnimationController _t = AnimationController(vsync: this, duration: const Duration(milliseconds: 2300));
  bool _done = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_t.isAnimating || _done) return;
    if (MediaQuery.disableAnimationsOf(context)) _t.duration = const Duration(milliseconds: 700);
    _t.forward().whenComplete(() {
      if (mounted) setState(() => _done = true);
    });
  }

  @override
  void dispose() {
    _t.dispose();
    super.dispose();
  }

  static double _seg(double v, double a, double b, [Curve curve = Curves.easeInOutCubic]) =>
      curve.transform(((v - a) / (b - a)).clamp(0.0, 1.0));

  @override
  Widget build(BuildContext context) {
    if (_done) return widget.child;
    final still = MediaQuery.disableAnimationsOf(context);
    return Stack(
      children: [
        widget.child,
        AnimatedBuilder(
          animation: _t,
          builder: (context, _) {
            final v = _t.value;
            final tilt = still ? 0.0 : _seg(v, 0.08, 0.36);
            final turn = still ? 0.0 : _seg(v, 0.2, 0.72, Curves.easeInOut) * 6;
            final rise = still ? 0.0 : _seg(v, 0.3, 0.55, Curves.easeOutBack);
            final name = _seg(v, 0.45, 0.68, Curves.easeOutCubic);
            final out = _seg(v, 0.8, 1.0, Curves.easeInCubic);
            const mark = 150.0;
            return IgnorePointer(
              ignoring: v > 0.8,
              child: Opacity(
                opacity: 1 - out,
                child: ColoredBox(
                  color: _green,
                  child: Transform.scale(
                    scale: 1 + out * 0.08,
                    child: Center(
                      child: SizedBox(
                        height: mark + 120,
                        child: Stack(
                          alignment: Alignment.topCenter,
                          clipBehavior: Clip.none,
                          children: [
                            Transform(
                              alignment: Alignment.center,
                              transform: Matrix4.identity()
                                ..setEntry(3, 2, 0.0022)
                                ..rotateX(tilt * 1.02)
                                ..rotateZ(tilt * -0.35),
                              child: CustomPaint(
                                size: const Size.square(mark),
                                painter: BrandMarkPainter(
                                  ring: _mint,
                                  gold: _gold,
                                  coin: _mint,
                                  rim: _green,
                                  turn: turn,
                                  showCoin: tilt < 0.02,
                                ),
                              ),
                            ),
                            if (tilt >= 0.02)
                              Positioned(
                                top: mark / 2 - 18 - rise * 34,
                                child: Transform(
                                  alignment: Alignment.center,
                                  transform: Matrix4.identity()
                                    ..setEntry(3, 2, 0.003)
                                    ..rotateX((1 - rise) * 1.02)
                                    ..rotateY(_seg(v, 0.5, 0.8) * math.pi * 2),
                                  child: const _SplashCoin(size: 36),
                                ),
                              ),
                            Positioned(
                              top: mark + 18 - (1 - name) * 10,
                              child: Opacity(
                                opacity: name,
                                child: Column(
                                  children: [
                                    Text(
                                      'Digital Ekub',
                                      style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                                        color: const Color(0xFFF2F4F0),
                                        fontSize: 30,
                                        letterSpacing: -0.6,
                                        decoration: TextDecoration.none,
                                      ),
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      'ዲጂታል ዕቁብ',
                                      style: Theme.of(context).textTheme.titleSmall?.copyWith(
                                        color: const Color(0xFFA9C9B8),
                                        fontSize: 15,
                                        decoration: TextDecoration.none,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            );
          },
        ),
      ],
    );
  }
}

class _SplashCoin extends StatelessWidget {
  const _SplashCoin({required this.size});

  final double size;

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(
      shape: BoxShape.circle,
      color: _mint,
      border: Border.all(color: _gold, width: 3),
      boxShadow: const [BoxShadow(color: Color(0x40000000), blurRadius: 14, offset: Offset(0, 8))],
    ),
    alignment: Alignment.center,
    child: Container(
      width: size * 0.52,
      height: size * 0.52,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(color: _green.withValues(alpha: 0.5), width: 2),
      ),
    ),
  );
}
