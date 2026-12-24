import 'dart:io' show Platform;

import 'package:flutter/services.dart' show HapticFeedback;
import 'package:material_ui/material_ui.dart';

import 'theme/tokens.dart';

/// How the app moves. Short and calm: things settle into place, nothing bounces for show. Every
/// piece here goes still when the phone asks for less motion or the member turns Lite mode on
/// (app.dart sets `disableAnimations` for Lite mode), so callers never check that themselves.
abstract final class Motion {
  static const quick = Duration(milliseconds: 120);
  static const base = Duration(milliseconds: 220);
  static const slow = Duration(milliseconds: 360);

  /// Things arriving: fast out, gentle landing.
  static const enter = Curves.easeOutCubic;

  /// Things answering a touch: a little past, then back.
  static const answer = Curves.easeOutBack;

  /// Whether to animate at all.
  static bool on(BuildContext context) => !MediaQuery.disableAnimationsOf(context);

  /// [d], or nothing when motion is off.
  static Duration of(BuildContext context, Duration d) => on(context) ? d : Duration.zero;

  static final bool _underTest = Platform.environment.containsKey('FLUTTER_TEST');

  /// Whether slow, endless movement (a ring turning on its own) may run. Never in widget tests,
  /// where a loop that never settles would hold every pumpAndSettle.
  static bool ambient(BuildContext context) => on(context) && !_underTest;
}

/// Soft depth for surfaces that sit above the page. Light paper casts a faint, wide shadow from
/// the ink colour; in the dark theme lines and surface steps carry depth instead, because shadows
/// do not read on dark.
abstract final class Depth {
  static List<BoxShadow> rest(BuildContext context) => _shadow(context, 0.055, 26, 10);

  /// The card in front: the one being looked at or pressed.
  static List<BoxShadow> lifted(BuildContext context) => _shadow(context, 0.11, 38, 18);

  static List<BoxShadow> _shadow(BuildContext context, double alpha, double blur, double y) {
    if (Theme.of(context).brightness == Brightness.dark) return const [];
    final ink = context.colors.ink;
    return [
      BoxShadow(
        color: ink.withValues(alpha: alpha * 0.8),
        blurRadius: 2,
        offset: const Offset(0, 1),
      ),
      BoxShadow(
        color: ink.withValues(alpha: alpha),
        blurRadius: blur,
        offset: Offset(0, y),
      ),
    ];
  }
}

/// A surface that answers a touch: it sinks a little while pressed and gives a light tick. It keeps
/// the ink ripple, the button role and keyboard use of [InkWell].
class Pressable extends StatefulWidget {
  const Pressable({
    super.key,
    required this.child,
    required this.onTap,
    this.color,
    this.borderRadius = const BorderRadius.all(Radius.circular(Radii.lg)),
    this.side,
    this.shadow = false,
    this.scale = 0.97,
    this.semanticLabel,
  });

  final Widget child;
  final VoidCallback? onTap;
  final Color? color;
  final BorderRadius borderRadius;
  final BorderSide? side;

  /// Rest on the page with a soft shadow, lifted while pressed.
  final bool shadow;
  final double scale;
  final String? semanticLabel;

  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable> {
  var _down = false;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final motion = Motion.on(context);
    final shape = RoundedRectangleBorder(
      borderRadius: widget.borderRadius,
      side: widget.side ?? BorderSide(color: c.line),
    );
    Widget body = Material(
      color: widget.color ?? c.surface,
      shape: shape,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: widget.onTap == null
            ? null
            : () {
                HapticFeedback.selectionClick();
                widget.onTap!();
              },
        onHighlightChanged: (v) => setState(() => _down = v),
        child: widget.child,
      ),
    );
    if (widget.shadow) {
      body = AnimatedContainer(
        duration: Motion.of(context, Motion.base),
        curve: Motion.enter,
        decoration: BoxDecoration(
          borderRadius: widget.borderRadius,
          boxShadow: _down ? Depth.lifted(context) : Depth.rest(context),
        ),
        child: body,
      );
    }
    if (widget.semanticLabel != null) body = Semantics(label: widget.semanticLabel, child: body);
    if (!motion) return body;
    return AnimatedScale(
      scale: _down ? widget.scale : 1,
      duration: _down ? Motion.quick : Motion.base,
      curve: _down ? Curves.easeOut : Motion.answer,
      child: body,
    );
  }
}

/// Arrives from a little below, fading in. [index] staggers a list, so rows land one after the
/// other; past the sixth they arrive together, so a long list is never slow to read.
class EnterUp extends StatelessWidget {
  const EnterUp({super.key, required this.child, this.index = 0, this.distance = 14});

  final Widget child;
  final int index;
  final double distance;

  static const _step = 45;

  @override
  Widget build(BuildContext context) {
    if (!Motion.on(context)) return child;
    final delay = _step * index.clamp(0, 6);
    final total = Motion.slow.inMilliseconds + delay;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: Duration(milliseconds: total),
      curve: Interval(delay / total, 1, curve: Motion.enter),
      child: child,
      builder: (context, v, child) => Opacity(
        opacity: v,
        child: Transform.translate(offset: Offset(0, (1 - v) * distance), child: child),
      ),
    );
  }
}

/// Page changes with depth: the new page comes forward from slightly behind the glass as it
/// fades in, and the page it covers sinks back and dims, so pages read as layers, not slides.
/// Still when motion is off.
class RiseTransitions extends PageTransitionsBuilder {
  const RiseTransitions();

  @override
  Duration get transitionDuration => const Duration(milliseconds: 340);

  @override
  Duration get reverseTransitionDuration => const Duration(milliseconds: 260);

  @override
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) {
    if (!Motion.on(context)) return child;
    final enter = CurvedAnimation(parent: animation, curve: Curves.easeOutQuart, reverseCurve: Curves.easeInCubic);
    final leave = CurvedAnimation(parent: secondaryAnimation, curve: Curves.easeOutCubic);
    return AnimatedBuilder(
      animation: Listenable.merge([enter, leave]),
      child: child,
      builder: (context, child) {
        final e = enter.value, l = leave.value;
        return Opacity(
          opacity: (e * (1 - 0.45 * l)).clamp(0.0, 1.0),
          child: Transform(
            alignment: Alignment.center,
            transform: Matrix4.identity()
              ..setEntry(3, 2, 0.0009)
              ..translateByDouble(0.0, (1 - e) * 26, 0.0, 1.0)
              ..scaleByDouble(0.94 + 0.06 * e - 0.04 * l, 0.94 + 0.06 * e - 0.04 * l, 1.0, 1.0)
              ..rotateX((1 - e) * 0.06),
            child: child,
          ),
        );
      },
    );
  }
}

/// Switching tabs: the tab that comes up settles in from a hair below and behind. The pages keep
/// their state (the same child is kept); only the arrival is animated.
class TabArrival extends StatefulWidget {
  const TabArrival({super.key, required this.index, required this.child});

  final int index;
  final Widget child;

  @override
  State<TabArrival> createState() => _TabArrivalState();
}

class _TabArrivalState extends State<TabArrival> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 380),
    value: 1,
  );

  @override
  void didUpdateWidget(TabArrival old) {
    super.didUpdateWidget(old);
    if (old.index != widget.index && Motion.on(context)) _c.forward(from: 0);
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: _c,
    child: widget.child,
    builder: (context, child) {
      final v = Curves.easeOutCubic.transform(_c.value);
      if (v >= 1) return child!;
      return Opacity(
        opacity: 0.25 + 0.75 * v,
        child: Transform(
          alignment: Alignment.topCenter,
          transform: Matrix4.identity()
            ..translateByDouble(0.0, (1 - v) * 14, 0.0, 1.0)
            ..scaleByDouble(0.975 + 0.025 * v, 0.975 + 0.025 * v, 1.0, 1.0),
          child: child,
        ),
      );
    },
  );
}
