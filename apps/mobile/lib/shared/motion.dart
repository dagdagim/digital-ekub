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
}

/// Soft depth for surfaces that sit above the page. Light paper casts a faint, wide shadow from
/// the ink colour; in the dark theme lines and surface steps carry depth instead, because shadows
/// do not read on dark.
abstract final class Depth {
  static List<BoxShadow> rest(BuildContext context) => _shadow(context, 0.05, 14, 4);

  /// The card in front: the one being looked at or pressed.
  static List<BoxShadow> lifted(BuildContext context) => _shadow(context, 0.10, 28, 12);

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

/// Page changes: the new page rises a few pixels as it fades in, the old one dims. Quiet enough
/// for many changes a day; still when motion is off.
class RiseTransitions extends PageTransitionsBuilder {
  const RiseTransitions();

  @override
  Duration get transitionDuration => const Duration(milliseconds: 280);

  @override
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) {
    if (!Motion.on(context)) return child;
    final enter = CurvedAnimation(parent: animation, curve: Motion.enter, reverseCurve: Curves.easeInCubic);
    final leave = CurvedAnimation(parent: secondaryAnimation, curve: Motion.enter);
    return FadeTransition(
      opacity: Tween<double>(begin: 1, end: 0.6).animate(leave),
      child: FadeTransition(
        opacity: enter,
        child: SlideTransition(
          position: Tween(begin: const Offset(0, 0.035), end: Offset.zero).animate(enter),
          child: child,
        ),
      ),
    );
  }
}
