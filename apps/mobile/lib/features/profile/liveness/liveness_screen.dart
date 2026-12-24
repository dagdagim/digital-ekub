import 'dart:async';
import 'dart:math' as math;
import 'dart:typed_data';

import 'package:camera/camera.dart';
import 'package:flutter/services.dart' show DeviceOrientation, HapticFeedback, SystemChrome, SystemUiOverlayStyle;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../app/lite_mode.dart';
import '../../../app/providers.dart';
import '../../../core/security/secure_screen.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/theme/theme.dart' show wideFont;
import '../../../shared/upload.dart';
import '../../../shared/widgets.dart';
import 'liveness_camera.dart';
import 'liveness_engine.dart';
import 'move_guide.dart';

/// What a finished live check hands to the ID form: the check, the straight face photo and one
/// photo per move, all uploaded (as KYC files) and ready to cite.
class LivenessResult {
  const LivenessResult({
    required this.checkId,
    required this.expiresAt,
    required this.selfieFileId,
    required this.frames,
    required this.preview,
  });

  final String checkId;
  final DateTime expiresAt;
  final String selfieFileId;

  /// (API move name, file id), in the check's order.
  final List<(String, String)> frames;

  /// The straight face photo, to show on the form.
  final Uint8List preview;
}

/// Opens the live check and returns its result, or null when the customer leaves it. Replaced
/// in tests, where there is no camera.
final livenessRunnerProvider = Provider<Future<LivenessResult?> Function(BuildContext context)>(
  (ref) =>
      (context) => Navigator.of(context).push<LivenessResult>(
        PageRouteBuilder(
          fullscreenDialog: true,
          transitionDuration: const Duration(milliseconds: 380),
          pageBuilder: (_, _, _) => const LivenessScreen(),
          transitionsBuilder: (_, a, _, child) => FadeTransition(
            opacity: CurvedAnimation(parent: a, curve: Curves.easeOut),
            child: child,
          ),
        ),
      ),
);

const _ink = Color(0xFF0E0F12);
const _gold = Color(0xFFFFC72C);
const _green = Color(0xFF8FDCAE);

/// The live face check. The API picks the moves; the camera follows the face on the phone; each
/// move turns its part of the ring green the moment it is seen, and the frame that saw it is
/// kept and uploaded while the person goes on. Screenshots are blocked.
class LivenessScreen extends ConsumerStatefulWidget {
  const LivenessScreen({super.key});

  @override
  ConsumerState<LivenessScreen> createState() => _LivenessScreenState();
}

enum _Phase { starting, running, sending, failed }

class _LivenessScreenState extends ConsumerState<LivenessScreen> with TickerProviderStateMixin {
  _Phase _phase = _Phase.starting;
  String? _problem;
  LiveCamera? _camera;
  LivenessEngine? _engine;
  String? _checkId;
  DateTime? _expiresAt;
  final _clock = Stopwatch();

  LiveHint _hint = LiveHint.findFace;
  double _hold = 0;
  var _struggling = false;

  /// Uploads by step (0 = straight face), started the moment each step passes.
  final _uploads = <int, Future<String>>{};
  final _photos = <int, Uint8List>{};

  /// Each attempt (a restart after losing the face) has its own number, so photos of an
  /// abandoned attempt are ignored when they finish.
  var _attempt = 0;

  /// The green pulse when a step passes.
  late final _pulse = AnimationController(vsync: this, duration: const Duration(milliseconds: 650));

  @override
  void initState() {
    super.initState();
    // The face is judged with the phone upright.
    unawaited(SystemChrome.setPreferredOrientations(const [DeviceOrientation.portraitUp]));
    unawaited(_start());
  }

  @override
  void dispose() {
    _pulse.dispose();
    unawaited(_camera?.close());
    unawaited(SystemChrome.setPreferredOrientations(const []));
    super.dispose();
  }

  Future<void> _start() async {
    final l = context.l10n;
    setState(() {
      _phase = _Phase.starting;
      _problem = null;
    });
    await _camera?.close();
    _camera = null;
    try {
      final check = await ref.read(apiProvider).verification.startLiveness();
      final moves = check.moves.map(LiveMove.fromApi).toList();
      if (moves.any((m) => m == null)) throw StateError('unknown move');
      _checkId = check.id;
      _expiresAt = check.expiresAt;
      _engine = LivenessEngine(moves.cast<LiveMove>());
    } on Object {
      if (mounted) _fail(l.liveStartFailed);
      return;
    }
    _uploads.clear();
    _photos.clear();
    _attempt++;
    final camera = LiveCamera();
    _camera = camera;
    try {
      await camera.start(_onSample);
    } on Object {
      if (mounted) _fail(l.liveCameraFailed);
      return;
    }
    if (!mounted) return;
    _clock
      ..reset()
      ..start();
    setState(() => _phase = _Phase.running);
  }

  void _fail(String problem) => setState(() {
    _phase = _Phase.failed;
    _problem = problem;
  });

  void _onSample(LiveFrame frame, FaceSample sample) {
    final engine = _engine;
    if (!mounted || engine == null || _phase != _Phase.running) return;
    final u = engine.feed(sample, _clock.elapsed);
    if (u.restarted) {
      _uploads.clear();
      _photos.clear();
      _attempt++;
      unawaited(HapticFeedback.heavyImpact());
    }
    if (u.passed) {
      _keep(u.step, frame);
      _struggling = false;
      unawaited(HapticFeedback.mediumImpact());
      _pulse.forward(from: 0);
    }
    if (u.timedOut) _struggling = true;
    setState(() {
      _hint = u.hint;
      _hold = u.hold;
    });
    if (u.finished) unawaited(_finish());
  }

  /// Turns the frame that passed [step] into a photo and uploads it, while the person goes on.
  void _keep(int step, LiveFrame frame) {
    final attempt = _attempt;
    final api = ref.read(apiProvider);
    final lite = ref.read(liteModeProvider);
    _uploads[step] = () async {
      final jpeg = await frame.jpeg(maxSide: lite ? 960 : 1280);
      if (attempt == _attempt) _photos[step] = jpeg;
      return uploadFile(
        api,
        PickedFile(bytes: jpeg, contentType: 'image/jpeg', name: 'face-$step.jpg'),
        'KYC_DOCUMENT',
      );
    }();
  }

  Future<void> _finish() async {
    final l = context.l10n;
    final engine = _engine!;
    _clock.stop();
    setState(() => _phase = _Phase.sending);
    await _camera?.close();
    _camera = null;
    try {
      final ids = <int, String>{};
      for (final e in _uploads.entries) {
        ids[e.key] = await e.value;
      }
      if (!mounted) return;
      unawaited(HapticFeedback.heavyImpact());
      Navigator.of(context).pop(
        LivenessResult(
          checkId: _checkId!,
          expiresAt: _expiresAt!,
          selfieFileId: ids[0]!,
          frames: [for (var i = 0; i < engine.moves.length; i++) (engine.moves[i].api, ids[i + 1]!)],
          preview: _photos[0]!,
        ),
      );
    } on Object catch (e) {
      if (mounted) _fail(e is UploadException ? uploadProblemText(l, e) : l.liveSendFailed);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final engine = _engine;
    final step = engine?.step ?? 0;
    final total = engine?.steps ?? 5;
    return SecureScreen(
      child: AnnotatedRegion(
        value: SystemUiOverlayStyle.light,
        child: Scaffold(
          backgroundColor: _ink,
          body: Stack(
            children: [
              const Positioned.fill(child: _Backdrop()),
              SafeArea(
                child: Column(
                  children: [
                    _TopBar(
                      title: l.liveTitle,
                      step: _phase == _Phase.running ? l.liveStep('${math.min(step + 1, total)}', '$total') : null,
                    ),
                    Expanded(
                      child: Center(
                        child: _FaceWindow(
                          controller: _camera?.controller,
                          running: _phase == _Phase.running,
                          done: _phase == _Phase.sending,
                          steps: total,
                          step: step,
                          hold: _hold,
                          aligned: _hint == LiveHint.doMove || _hint == LiveHint.hold,
                          pulse: _pulse,
                        ),
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(Space.s5, 0, Space.s5, Space.s4),
                      child: AnimatedSwitcher(
                        duration: const Duration(milliseconds: 260),
                        child: switch (_phase) {
                          _Phase.starting => _Message(
                            key: const ValueKey('starting'),
                            text: l.liveStarting,
                            busy: true,
                          ),
                          _Phase.sending => _Message(key: const ValueKey('sending'), text: l.liveSending, busy: true),
                          _Phase.failed => _Failed(
                            key: const ValueKey('failed'),
                            text: _problem ?? l.liveStartFailed,
                            onRetry: _start,
                          ),
                          _Phase.running => _Instruction(
                            key: ValueKey('step$step'),
                            move: engine?.move,
                            hint: _hint,
                            struggling: _struggling,
                          ),
                        },
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(Space.s6, 0, Space.s6, Space.s4),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(Icons.lock_outline, size: 14, color: Colors.white.withValues(alpha: 0.5)),
                          const SizedBox(width: Space.s2),
                          Flexible(
                            child: Text(
                              l.livePrivate,
                              textAlign: TextAlign.center,
                              style: TextStyle(color: Colors.white.withValues(alpha: 0.55), fontSize: 12.5),
                            ),
                          ),
                        ],
                      ),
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

/// A soft gold light from above, behind everything.
class _Backdrop extends StatelessWidget {
  const _Backdrop();

  @override
  Widget build(BuildContext context) => const DecoratedBox(
    decoration: BoxDecoration(
      gradient: RadialGradient(center: Alignment(0, -0.75), radius: 1.1, colors: [Color(0xFF2A2416), _ink]),
    ),
  );
}

class _TopBar extends StatelessWidget {
  const _TopBar({required this.title, this.step});

  final String title;
  final String? step;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(Space.s2, Space.s2, Space.s4, 0),
    child: Row(
      children: [
        IconButton(
          key: const Key('live.close'),
          tooltip: context.l10n.close,
          onPressed: () => Navigator.of(context).maybePop(),
          icon: const Icon(Icons.close, color: Colors.white),
        ),
        Expanded(
          child: Text(
            title,
            textAlign: TextAlign.center,
            style: TextStyle(
              color: Colors.white,
              fontFamily: wideFont,
              fontWeight: FontWeight.w800,
              fontSize: 16,
              letterSpacing: 0.2,
            ),
          ),
        ),
        SizedBox(
          width: 64,
          child: step == null
              ? null
              : Text(
                  step!,
                  textAlign: TextAlign.end,
                  style: TextStyle(color: Colors.white.withValues(alpha: 0.6), fontWeight: FontWeight.w600),
                ),
        ),
      ],
    ),
  );
}

/// The camera in an oval, ringed by one segment per step: green when passed, gold filling while
/// the current one is held, faint for the rest.
class _FaceWindow extends StatelessWidget {
  const _FaceWindow({
    required this.controller,
    required this.running,
    required this.done,
    required this.steps,
    required this.step,
    required this.hold,
    required this.aligned,
    required this.pulse,
  });

  final CameraController? controller;
  final bool running, done, aligned;
  final int steps, step;
  final double hold;
  final Animation<double> pulse;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      final w = math.min(box.maxWidth * 0.74, (box.maxHeight - 24) / 1.3).clamp(160.0, 330.0);
      final h = w * 1.3;
      final c = controller;
      final live = c != null && c.value.isInitialized && running;
      return SizedBox(
        width: w + 36,
        height: h + 36,
        child: AnimatedBuilder(
          animation: pulse,
          builder: (context, child) => CustomPaint(
            foregroundPainter: _RingPainter(
              steps: steps,
              step: done ? steps : step,
              hold: hold,
              aligned: aligned,
              pulse: pulse.value,
            ),
            child: child,
          ),
          child: Center(
            child: ClipOval(
              child: SizedBox(
                width: w,
                height: h,
                child: ColoredBox(
                  color: const Color(0xFF15171C),
                  child: live
                      ? FittedBox(
                          fit: BoxFit.cover,
                          child: SizedBox(
                            width: c.value.previewSize?.height ?? w,
                            height: c.value.previewSize?.width ?? h,
                            child: CameraPreview(c),
                          ),
                        )
                      : Center(
                          child: done
                              ? const Icon(Icons.check_rounded, color: _green, size: 72)
                              : Icon(
                                  Icons.face_retouching_natural,
                                  color: Colors.white.withValues(alpha: 0.18),
                                  size: 72,
                                ),
                        ),
                ),
              ),
            ),
          ),
        ),
      );
    },
  );
}

class _RingPainter extends CustomPainter {
  _RingPainter({
    required this.steps,
    required this.step,
    required this.hold,
    required this.aligned,
    required this.pulse,
  });

  final int steps, step;
  final double hold, pulse;
  final bool aligned;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Rect.fromLTWH(10, 10, size.width - 20, size.height - 20);
    // The oval's edge: gold while the face is placed, white otherwise.
    final edge = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2
      ..color = (aligned ? _gold : Colors.white).withValues(alpha: aligned ? 0.75 : 0.25);
    canvas.drawOval(rect.deflate(8), edge);

    // A green glow that swells and fades as a step passes.
    if (pulse > 0 && pulse < 1) {
      final glow = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 10 * (1 - pulse) + 2
        ..color = _green.withValues(alpha: 0.55 * (1 - pulse))
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 8);
      canvas.drawOval(rect.inflate(6 * pulse), glow);
    }

    const gap = 0.09;
    final sweep = (2 * math.pi - gap * steps) / steps;
    final base = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 6
      ..strokeCap = StrokeCap.round;
    for (var i = 0; i < steps; i++) {
      final start = -math.pi / 2 + gap / 2 + i * (sweep + gap);
      if (i < step) {
        canvas.drawArc(rect, start, sweep, false, base..color = _green);
      } else {
        canvas.drawArc(rect, start, sweep, false, base..color = Colors.white.withValues(alpha: 0.14));
        if (i == step && hold > 0) {
          canvas.drawArc(rect, start, sweep * hold.clamp(0, 1), false, base..color = _gold);
        }
      }
    }
  }

  @override
  bool shouldRepaint(_RingPainter old) =>
      old.step != step || old.hold != hold || old.aligned != aligned || old.pulse != pulse || old.steps != steps;
}

/// The guide and the words for the current step, and what to fix right now.
class _Instruction extends StatelessWidget {
  const _Instruction({super.key, required this.move, required this.hint, required this.struggling});

  final LiveMove? move;
  final LiveHint hint;
  final bool struggling;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final fix = switch (hint) {
      LiveHint.findFace => l.liveHintFindFace,
      LiveHint.oneFace => l.liveHintOneFace,
      LiveHint.closer => l.liveHintCloser,
      LiveHint.center => l.liveHintCenter,
      LiveHint.lookStraight => move == null ? l.liveHintHoldStill : l.liveHintStraightFirst,
      LiveHint.doMove => struggling ? l.liveStruggle : null,
      LiveHint.hold => l.liveHintHold,
    };
    final good = hint == LiveHint.hold;
    return EnterUp(
      child: Row(
        children: [
          Container(
            width: 96,
            height: 96,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: Colors.white.withValues(alpha: 0.04),
              border: Border.all(color: _gold.withValues(alpha: 0.22)),
            ),
            child: Center(child: MoveGuide(move: move, size: 78)),
          ),
          const SizedBox(width: Space.s4),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  moveText(l, move),
                  key: const Key('live.instruction'),
                  style: TextStyle(
                    color: Colors.white,
                    fontFamily: wideFont,
                    fontWeight: FontWeight.w800,
                    fontSize: 22,
                    height: 1.15,
                  ),
                ),
                const SizedBox(height: Space.s2),
                AnimatedSwitcher(
                  duration: const Duration(milliseconds: 200),
                  child: Text(
                    fix ?? ' ',
                    key: ValueKey(fix),
                    style: TextStyle(
                      color: good ? _gold : Colors.white.withValues(alpha: 0.7),
                      fontSize: 15,
                      fontWeight: good ? FontWeight.w700 : FontWeight.w500,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// The instruction for a move, or for looking straight.
String moveText(AppLocalizations l, LiveMove? move) => switch (move) {
  null => l.liveStraight,
  LiveMove.turnLeft => l.liveTurnLeft,
  LiveMove.turnRight => l.liveTurnRight,
  LiveMove.lookUp => l.liveLookUp,
  LiveMove.lookDown => l.liveLookDown,
  LiveMove.openMouth => l.liveOpenMouth,
  LiveMove.blink => l.liveBlink,
  LiveMove.smile => l.liveSmile,
};

class _Message extends StatelessWidget {
  const _Message({super.key, required this.text, this.busy = false});

  final String text;
  final bool busy;

  @override
  Widget build(BuildContext context) => SizedBox(
    height: 96,
    child: Row(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        if (busy) ...[
          const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2.4, color: _gold)),
          const SizedBox(width: Space.s3),
        ],
        Flexible(
          child: Text(
            text,
            style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w600),
          ),
        ),
      ],
    ),
  );
}

class _Failed extends StatelessWidget {
  const _Failed({super.key, required this.text, required this.onRetry});

  final String text;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => Column(
    mainAxisSize: MainAxisSize.min,
    children: [
      Text(
        text,
        textAlign: TextAlign.center,
        style: const TextStyle(color: Colors.white, fontSize: 15.5, height: 1.35),
      ),
      const SizedBox(height: Space.s3),
      FilledButton(
        key: const Key('live.retry'),
        style: FilledButton.styleFrom(backgroundColor: _gold, foregroundColor: _ink),
        onPressed: onRetry,
        child: Text(context.l10n.retry),
      ),
    ],
  );
}
