/// The live face check, as rules over what the camera sees: no camera, no plugin, so every rule
/// is tested. The screen feeds it one [FaceSample] per camera frame and does what it says.
library;

/// A move of the check. The API picks them (in random order) for each attempt.
enum LiveMove {
  turnLeft('TURN_LEFT'),
  turnRight('TURN_RIGHT'),
  lookUp('LOOK_UP'),
  lookDown('LOOK_DOWN'),
  openMouth('OPEN_MOUTH'),
  blink('BLINK'),
  smile('SMILE');

  const LiveMove(this.api);

  /// The API's name of the move.
  final String api;

  static LiveMove? fromApi(String s) {
    for (final m in values) {
      if (m.api == s) return m;
    }
    return null;
  }
}

/// What face detection saw in one frame. Angles are in degrees, from the person's point of view:
/// [yaw] is positive when they turn their head to their own left, [pitch] when they look up.
/// Box values are fractions of the upright frame.
class FaceSample {
  const FaceSample({
    required this.faces,
    this.yaw = 0,
    this.pitch = 0,
    this.leftEyeOpen,
    this.rightEyeOpen,
    this.smiling,
    this.mouth,
    this.centerX = 0.5,
    this.centerY = 0.5,
    this.width = 0,
  });

  static const none = FaceSample(faces: 0);

  /// Faces in the frame; the values below are of the largest.
  final int faces;
  final double yaw, pitch;

  /// Probabilities 0–1, null when the detector could not tell.
  final double? leftEyeOpen, rightEyeOpen, smiling;

  /// How far the bottom lip is below the nose, over the face's height: grows as the mouth opens.
  final double? mouth;
  final double centerX, centerY, width;

  bool get eyesOpen => (leftEyeOpen ?? 1) > 0.55 && (rightEyeOpen ?? 1) > 0.55;
  bool get eyesClosed => (leftEyeOpen ?? 1) < 0.2 && (rightEyeOpen ?? 1) < 0.2;
}

/// What the person should be told right now.
enum LiveHint {
  /// No face in the frame.
  findFace,

  /// More than one face.
  oneFace,

  /// The face is too small: come closer.
  closer,

  /// The face is off to a side of the oval.
  center,

  /// Look straight at the camera (before starting, and between moves).
  lookStraight,

  /// Do the current move.
  doMove,

  /// The move is seen: hold it a moment.
  hold,
}

/// The engine's answer to one sample.
class LiveUpdate {
  const LiveUpdate({
    required this.hint,
    required this.step,
    this.hold = 0,
    this.passed = false,
    this.restarted = false,
    this.timedOut = false,
    this.finished = false,
  });

  final LiveHint hint;

  /// 0 is looking straight (the face photo), then one step per move.
  final int step;

  /// How far through holding the pose, 0–1.
  final double hold;

  /// This very frame completed [step]: keep it as that step's photo.
  final bool passed;

  /// The face was lost too long: the check starts again from looking straight.
  final bool restarted;

  /// The current step took too long.
  final bool timedOut;

  /// Every step is done.
  final bool finished;
}

/// The rules. Moves are judged against the person's own straight-ahead pose (taken at step 0),
/// so a phone held low or a face that rests in a smile still works.
class LivenessEngine {
  LivenessEngine(
    this.moves, {
    this.stepTimeout = const Duration(seconds: 20),
    this.lostAfter = const Duration(milliseconds: 1500),
  });

  final List<LiveMove> moves;
  final Duration stepTimeout;
  final Duration lostAfter;

  static const _straightHold = Duration(milliseconds: 700);
  static const _moveHold = Duration(milliseconds: 280);
  static const _turn = 24.0, _tilt = 14.0;

  int _step = 0;
  Duration? _stepStarted, _holdStarted, _lostSince;

  /// The move must start from the straight pose: a head still turned from the last move does
  /// not count for the next one.
  bool _armed = false;
  double _yaw0 = 0, _pitch0 = 0, _mouth0 = 0.3;
  bool _finished = false;

  int get step => _step;
  int get steps => moves.length + 1;

  /// The move of the current step, null for looking straight.
  LiveMove? get move => _step == 0 ? null : moves[_step - 1];

  /// Starts the current step's clock again (after a pause, such as a retry).
  void resetClock() => _stepStarted = null;

  LiveUpdate feed(FaceSample s, Duration t) {
    if (_finished) return LiveUpdate(hint: LiveHint.doMove, step: _step, finished: true);
    _stepStarted ??= t;
    if (t - _stepStarted! > stepTimeout) {
      _stepStarted = t;
      _holdStarted = null;
      return LiveUpdate(hint: LiveHint.lookStraight, step: _step, timedOut: true);
    }

    if (s.faces == 0) {
      _holdStarted = null;
      _lostSince ??= t;
      if (_step > 0 && t - _lostSince! > lostAfter) {
        _restart(t);
        return const LiveUpdate(hint: LiveHint.findFace, step: 0, restarted: true);
      }
      return LiveUpdate(hint: LiveHint.findFace, step: _step);
    }
    _lostSince = null;
    if (s.faces > 1) {
      _holdStarted = null;
      return LiveUpdate(hint: LiveHint.oneFace, step: _step);
    }
    if (s.width < 0.28) return _notYet(LiveHint.closer);
    if ((s.centerX - 0.5).abs() > 0.2 || (s.centerY - 0.5).abs() > 0.22) return _notYet(LiveHint.center);

    final m = move;
    if (m == null) return _straight(s, t);

    final dy = s.yaw - _yaw0, dp = s.pitch - _pitch0;
    if (!_armed) {
      final mouth = s.mouth;
      final rested =
          dy.abs() < 12 &&
          dp.abs() < 9 &&
          s.eyesOpen &&
          (mouth == null || mouth < _mouth0 + 0.04) &&
          (m != LiveMove.smile || (s.smiling ?? 0) < 0.5);
      if (!rested) return _notYet(LiveHint.lookStraight);
      _armed = true;
    }
    final mouth = s.mouth;
    final doing = switch (m) {
      LiveMove.turnLeft => dy > _turn,
      LiveMove.turnRight => dy < -_turn,
      LiveMove.lookUp => dp > _tilt && dy.abs() < 20,
      LiveMove.lookDown => dp < -_tilt && dy.abs() < 20,
      LiveMove.openMouth =>
        mouth != null && mouth > _mouth0 * 1.22 && mouth > _mouth0 + 0.06 && dy.abs() < 18 && dp.abs() < 18,
      LiveMove.blink => s.eyesClosed && dy.abs() < 18,
      LiveMove.smile => (s.smiling ?? 0) > 0.8 && dy.abs() < 18,
    };
    if (!doing) return _notYet(LiveHint.doMove);
    // A blink is over in a fifth of a second: the frame that sees it closed is the proof.
    final need = m == LiveMove.blink ? Duration.zero : _moveHold;
    return _holding(t, need);
  }

  LiveUpdate _straight(FaceSample s, Duration t) {
    final straight = s.yaw.abs() < 12 && s.pitch.abs() < 16 && s.eyesOpen && (s.smiling ?? 0) < 0.85;
    if (!straight) return _notYet(LiveHint.lookStraight);
    final u = _holding(t, _straightHold);
    if (u.passed) {
      _yaw0 = s.yaw;
      _pitch0 = s.pitch;
      _mouth0 = s.mouth ?? _mouth0;
    }
    return u;
  }

  LiveUpdate _holding(Duration t, Duration need) {
    _holdStarted ??= t;
    final held = t - _holdStarted!;
    if (held < need) {
      return LiveUpdate(hint: LiveHint.hold, step: _step, hold: held.inMicroseconds / need.inMicroseconds);
    }
    final done = _step;
    _holdStarted = null;
    _stepStarted = t;
    _armed = false;
    _step++;
    _finished = _step >= steps;
    return LiveUpdate(hint: LiveHint.hold, step: done, hold: 1, passed: true, finished: _finished);
  }

  LiveUpdate _notYet(LiveHint hint) {
    _holdStarted = null;
    return LiveUpdate(hint: hint, step: _step);
  }

  void _restart(Duration t) {
    _step = 0;
    _stepStarted = t;
    _holdStarted = null;
    _lostSince = null;
    _armed = false;
  }
}
