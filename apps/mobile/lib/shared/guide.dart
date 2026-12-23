import 'dart:async';
import 'dart:math' as math;

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../app/providers.dart';
import '../l10n/app_localizations.dart';
import 'theme/tokens.dart';

/// One step of a screen's guide: what to look at ([target], a [GuideTarget] id on the screen) and
/// what it is for. A step without a target, or whose target is not on screen, shows in the middle.
class GuideStep {
  const GuideStep(this.title, this.body, {this.target});

  final String title, body;
  final String? target;
}

/// Whether guides open by themselves. Off unless main() turns it on, so tests and previews start
/// on the plain screen.
final guidesOnProvider = Provider<bool>((ref) => false);

/// What main() read from the keystore: the guides already seen, and whether tips are turned off.
final initialGuidesProvider = Provider<GuideMemory>((ref) => const GuideMemory());

class GuideMemory {
  const GuideMemory({this.seen = const {}, this.off = false});

  final Set<String> seen;
  final bool off;

  static const seenKey = 'ekub.guides.seen';
  static const offKey = 'ekub.guides.off';

  static Future<GuideMemory> load(Future<String?> Function(String key) read) async {
    final seen = await read(seenKey);
    return GuideMemory(
      seen: seen == null || seen.isEmpty ? const {} : seen.split(',').toSet(),
      off: await read(offKey) == '1',
    );
  }
}

final guideMemoryProvider = NotifierProvider<GuideMemoryController, GuideMemory>(GuideMemoryController.new);

/// Each guide opens once by itself; the help button opens it again at any time.
class GuideMemoryController extends Notifier<GuideMemory> {
  @override
  GuideMemory build() => ref.read(initialGuidesProvider);

  Future<void> seen(String id) async {
    if (state.seen.contains(id)) return;
    state = GuideMemory(seen: {...state.seen, id}, off: state.off);
    await ref.read(secretStoreProvider).write(GuideMemory.seenKey, state.seen.join(','));
  }

  /// Tips off: no guide opens by itself (the help buttons still work).
  Future<void> setOff(bool off) async {
    state = GuideMemory(seen: state.seen, off: off);
    await ref.read(secretStoreProvider).write(GuideMemory.offKey, off ? '1' : '0');
  }

  /// Every guide opens again, once, on its screen.
  Future<void> reset() async {
    state = const GuideMemory();
    final store = ref.read(secretStoreProvider);
    await store.delete(GuideMemory.seenKey);
    await store.write(GuideMemory.offKey, '0');
  }
}

/// Wraps a screen: opens its guide the first time the screen is shown (once [ready], when its
/// data is on screen), and lets [GuideButton] open it again.
class ScreenGuide extends ConsumerStatefulWidget {
  const ScreenGuide({super.key, required this.id, required this.steps, required this.child, this.ready = true});

  /// Remembered once seen; one per screen.
  final String id;
  final List<GuideStep> Function(AppLocalizations l) steps;
  final bool ready;
  final Widget child;

  static ScreenGuideState? maybeOf(BuildContext context) => context.findAncestorStateOfType<ScreenGuideState>();

  @override
  ConsumerState<ScreenGuide> createState() => ScreenGuideState();
}

class ScreenGuideState extends ConsumerState<ScreenGuide> {
  final _targets = <String, BuildContext>{};
  Timer? _timer;
  var _open = false;

  void _register(String id, BuildContext context) => _targets[id] = context;
  void _unregister(String id, BuildContext context) {
    if (_targets[id] == context) _targets.remove(id);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Tab pages stay built while hidden; a hidden page waits until its tab is opened.
    TickerMode.valuesOf(context).enabled;
    _schedule();
  }

  @override
  void didUpdateWidget(ScreenGuide oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.ready && !oldWidget.ready) _schedule();
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  bool get _wanted {
    final memory = ref.read(guideMemoryProvider);
    return ref.read(guidesOnProvider) && !memory.off && !memory.seen.contains(widget.id);
  }

  void _schedule() {
    if (_open || !widget.ready || !_wanted) return;
    _timer?.cancel();
    // A moment for the screen to settle, so the guide never covers it while it is still moving.
    _timer = Timer(const Duration(milliseconds: 700), () {
      if (!mounted || _open || !_wanted || !_visible) return;
      // Someone already typing is not interrupted.
      final focus = FocusManager.instance.primaryFocus?.context?.widget;
      if (focus is EditableText) return;
      show();
    });
  }

  bool get _visible => TickerMode.valuesOf(context).enabled && (ModalRoute.of(context)?.isCurrent ?? true);

  /// Opens the guide from its first step.
  Future<void> show() async {
    if (_open) return;
    final l = AppLocalizations.of(context);
    final steps = widget.steps(l);
    if (steps.isEmpty) return;
    _open = true;
    final memory = ref.read(guideMemoryProvider.notifier);
    final navigator = Navigator.of(context, rootNavigator: true);
    final turnOff = await navigator.push<bool>(
      PageRouteBuilder<bool>(
        opaque: false,
        barrierDismissible: false,
        transitionDuration: const Duration(milliseconds: 220),
        reverseTransitionDuration: const Duration(milliseconds: 160),
        pageBuilder: (_, _, _) => _GuideOverlay(steps: steps, targetOf: (id) => _targets[id]),
        transitionsBuilder: (_, animation, _, child) => FadeTransition(opacity: animation, child: child),
      ),
    );
    _open = false;
    await memory.seen(widget.id);
    if (turnOff ?? false) await memory.setOff(true);
  }

  @override
  Widget build(BuildContext context) => widget.child;
}

/// Marks a part of the screen a guide step can point at.
class GuideTarget extends StatefulWidget {
  const GuideTarget({super.key, required this.id, required this.child});

  final String id;
  final Widget child;

  @override
  State<GuideTarget> createState() => _GuideTargetState();
}

class _GuideTargetState extends State<GuideTarget> {
  ScreenGuideState? _guide;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _guide = ScreenGuide.maybeOf(context)?.._register(widget.id, context);
  }

  @override
  void dispose() {
    _guide?._unregister(widget.id, context);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.child;
}

/// The help button for an app bar: opens the screen's guide again.
class GuideButton extends StatelessWidget {
  const GuideButton({super.key});

  @override
  Widget build(BuildContext context) => IconButton(
    key: const Key('guide.open'),
    tooltip: AppLocalizations.of(context).guideHelp,
    icon: const Icon(Icons.help_outline),
    onPressed: () => ScreenGuide.maybeOf(context)?.show(),
  );
}

class _GuideOverlay extends StatefulWidget {
  const _GuideOverlay({required this.steps, required this.targetOf});

  final List<GuideStep> steps;
  final BuildContext? Function(String id) targetOf;

  @override
  State<_GuideOverlay> createState() => _GuideOverlayState();
}

class _GuideOverlayState extends State<_GuideOverlay> {
  var _i = 0;
  Rect? _hole;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _focus());
  }

  /// Scrolls the step's target into view, then cuts the hole around it.
  Future<void> _focus() async {
    final id = widget.steps[_i].target;
    final target = id == null ? null : widget.targetOf(id);
    if (target == null || !target.mounted) {
      if (mounted) setState(() => _hole = null);
      return;
    }
    if (Scrollable.maybeOf(target) != null) {
      await Scrollable.ensureVisible(
        target,
        alignment: 0.3,
        duration: const Duration(milliseconds: 250),
        curve: Curves.easeOutCubic,
      );
    }
    if (!mounted || !target.mounted) return;
    final box = target.findRenderObject();
    if (box is! RenderBox || !box.hasSize) return setState(() => _hole = null);
    final topLeft = box.localToGlobal(Offset.zero);
    setState(() => _hole = (topLeft & box.size).inflate(6));
  }

  void _go(int i) {
    setState(() {
      _i = i;
      _hole = null;
    });
    WidgetsBinding.instance.addPostFrameCallback((_) => _focus());
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final step = widget.steps[_i];
    final last = _i == widget.steps.length - 1;
    final size = MediaQuery.sizeOf(context);
    final pad = MediaQuery.paddingOf(context);
    final hole = _hole;
    // The card sits below the highlighted part, or above it when that is low on the screen.
    final below = hole == null || hole.center.dy < size.height * 0.55;
    final card = Material(
      color: c.surface,
      elevation: 8,
      shadowColor: Colors.black38,
      borderRadius: BorderRadius.circular(Radii.lg),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(Space.s5, Space.s4, Space.s3, Space.s3),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                for (var n = 0; n < widget.steps.length; n++)
                  AnimatedContainer(
                    duration: const Duration(milliseconds: 200),
                    margin: const EdgeInsets.only(right: 4),
                    width: n == _i ? 18 : 6,
                    height: 6,
                    decoration: BoxDecoration(
                      color: n == _i ? c.gold : c.lineStrong,
                      borderRadius: BorderRadius.circular(3),
                    ),
                  ),
                const Spacer(),
                Text(l.guideStep('${_i + 1}', '${widget.steps.length}'), style: t.labelSmall),
                const SizedBox(width: Space.s2),
              ],
            ),
            const SizedBox(height: Space.s3),
            Semantics(header: true, child: Text(step.title, style: t.titleMedium)),
            const SizedBox(height: Space.s1),
            Padding(
              padding: const EdgeInsets.only(right: Space.s2),
              child: Text(step.body, style: t.bodyMedium?.copyWith(color: c.ink2)),
            ),
            const SizedBox(height: Space.s3),
            Row(
              children: [
                TextButton(
                  key: const Key('guide.skip'),
                  onPressed: () => Navigator.of(context).pop(false),
                  style: TextButton.styleFrom(foregroundColor: c.ink3),
                  child: Text(last ? l.guideClose : l.guideSkip),
                ),
                const Spacer(),
                if (_i > 0)
                  TextButton(key: const Key('guide.back'), onPressed: () => _go(_i - 1), child: Text(l.guideBack)),
                const SizedBox(width: Space.s1),
                FilledButton(
                  key: const Key('guide.next'),
                  onPressed: last ? () => Navigator.of(context).pop(false) : () => _go(_i + 1),
                  child: Text(last ? l.guideDone : l.guideNext),
                ),
              ],
            ),
            if (_i == 0)
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton(
                  key: const Key('guide.off'),
                  onPressed: () => Navigator.of(context).pop(true),
                  style: TextButton.styleFrom(
                    foregroundColor: c.ink3,
                    textStyle: t.bodySmall,
                    visualDensity: VisualDensity.compact,
                  ),
                  child: Text(l.guideTurnOff),
                ),
              ),
          ],
        ),
      ),
    );
    return Semantics(
      scopesRoute: true,
      namesRoute: true,
      explicitChildNodes: true,
      label: l.guideHelp,
      child: Stack(
        children: [
          Positioned.fill(
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () {},
              // A step with nothing to point at dims the whole screen; the hole slides between targets.
              child: hole == null
                  ? CustomPaint(painter: _Dim(hole: null, ring: c.gold))
                  : TweenAnimationBuilder<Rect?>(
                      tween: RectTween(end: hole),
                      duration: const Duration(milliseconds: 240),
                      curve: Curves.easeOutCubic,
                      builder: (_, rect, _) => CustomPaint(
                        painter: _Dim(hole: rect, ring: c.gold),
                      ),
                    ),
            ),
          ),
          AnimatedPositioned(
            duration: const Duration(milliseconds: 240),
            curve: Curves.easeOutCubic,
            left: Space.s4,
            right: Space.s4,
            top: hole == null
                ? null
                : below
                ? math.min(hole.bottom + Space.s3, size.height - pad.bottom - 260)
                : null,
            bottom: hole == null
                ? pad.bottom + Space.s8
                : below
                ? null
                : math.max(size.height - hole.top + Space.s3, pad.bottom + Space.s4),
            child: SafeArea(top: false, bottom: false, child: card),
          ),
        ],
      ),
    );
  }
}

/// The dimmed screen with a clear, ringed window around the step's target.
class _Dim extends CustomPainter {
  const _Dim({required this.hole, required this.ring});

  final Rect? hole;
  final Color ring;

  @override
  void paint(Canvas canvas, Size size) {
    final dim = Paint()..color = Colors.black.withValues(alpha: 0.58);
    final all = Path()..addRect(Offset.zero & size);
    final h = hole;
    if (h == null) {
      canvas.drawPath(all, dim);
      return;
    }
    final window = RRect.fromRectAndRadius(h, const Radius.circular(Radii.md + 4));
    canvas.drawPath(Path.combine(PathOperation.difference, all, Path()..addRRect(window)), dim);
    canvas.drawRRect(
      window,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.5
        ..color = ring,
    );
  }

  @override
  bool shouldRepaint(_Dim old) => old.hole != hole || old.ring != ring;
}
