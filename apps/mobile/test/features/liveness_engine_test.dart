import 'package:digital_ekub/features/profile/liveness/liveness_engine.dart';
import 'package:flutter_test/flutter_test.dart';

FaceSample face({
  double yaw = 0,
  double pitch = 0,
  double eyes = 0.95,
  double smile = 0.05,
  double mouth = 0.3,
  double width = 0.42,
  int faces = 1,
}) => FaceSample(
  faces: faces,
  yaw: yaw,
  pitch: pitch,
  leftEyeOpen: eyes,
  rightEyeOpen: eyes,
  smiling: smile,
  mouth: mouth,
  width: width,
);

Duration ms(int v) => Duration(milliseconds: v);

/// Looks straight long enough to pass step 0; returns the time after it.
int straightDone(LivenessEngine e, {double pitch = 0}) {
  expect(e.feed(face(pitch: pitch), ms(0)).passed, isFalse);
  final u = e.feed(face(pitch: pitch), ms(800));
  expect(u.passed, isTrue);
  expect(u.step, 0);
  return 800;
}

void main() {
  test('looking straight, then each move in order; each passing frame is flagged', () {
    final e = LivenessEngine([LiveMove.turnLeft, LiveMove.blink, LiveMove.openMouth, LiveMove.smile]);
    expect(e.steps, 5);
    var t = straightDone(e);

    expect(e.move, LiveMove.turnLeft);
    expect(e.feed(face(), ms(t += 100)).hint, LiveHint.doMove);
    expect(e.feed(face(yaw: 30), ms(t += 100)).hint, LiveHint.hold);
    final turned = e.feed(face(yaw: 32), ms(t += 300));
    expect(turned.passed, isTrue);
    expect(turned.step, 1);

    // A blink is caught on the one frame that sees the eyes shut.
    expect(e.feed(face(), ms(t += 100)).hint, LiveHint.doMove);
    final blink = e.feed(face(eyes: 0.05), ms(t += 60));
    expect(blink.passed, isTrue);
    expect(blink.step, 2);

    e.feed(face(), ms(t += 100));
    expect(e.feed(face(mouth: 0.33), ms(t += 100)).hint, LiveHint.doMove, reason: 'barely open is not open');
    e.feed(face(mouth: 0.42), ms(t += 100));
    expect(e.feed(face(mouth: 0.43), ms(t += 300)).passed, isTrue);

    e.feed(face(), ms(t += 100));
    e.feed(face(smile: 0.95), ms(t += 100));
    final last = e.feed(face(smile: 0.96), ms(t += 300));
    expect(last.passed, isTrue);
    expect(last.finished, isTrue);
  });

  test('the wrong way does not count', () {
    final e = LivenessEngine([LiveMove.turnRight]);
    var t = straightDone(e);
    e.feed(face(), ms(t += 100));
    // Turning to their own left (positive yaw) when asked to turn right.
    expect(e.feed(face(yaw: 35), ms(t += 100)).hint, LiveHint.doMove);
    expect(e.feed(face(yaw: 35), ms(t += 500)).passed, isFalse);
    e.feed(face(yaw: -30), ms(t += 100));
    expect(e.feed(face(yaw: -30), ms(t += 300)).passed, isTrue);
  });

  test('each move starts from facing the camera again', () {
    final e = LivenessEngine([LiveMove.turnLeft, LiveMove.lookDown]);
    var t = straightDone(e);
    e.feed(face(), ms(t += 100));
    e.feed(face(yaw: 30), ms(t += 100));
    expect(e.feed(face(yaw: 30), ms(t += 300)).passed, isTrue);
    // Still turned, and now also looking down: not yet, face the camera first.
    expect(e.feed(face(yaw: 30, pitch: -25), ms(t += 100)).hint, LiveHint.lookStraight);
    e.feed(face(), ms(t += 100));
    e.feed(face(pitch: -25), ms(t += 100));
    expect(e.feed(face(pitch: -25), ms(t += 300)).passed, isTrue);
  });

  test('moves are judged from the person’s own straight pose (a phone held low)', () {
    final e = LivenessEngine([LiveMove.lookDown]);
    var t = straightDone(e, pitch: -10);
    e.feed(face(pitch: -10), ms(t += 100));
    // 10 degrees further down than their own straight is not enough…
    e.feed(face(pitch: -20), ms(t += 100));
    expect(e.feed(face(pitch: -20), ms(t += 400)).passed, isFalse);
    // …26 is.
    e.feed(face(pitch: -10), ms(t += 100));
    e.feed(face(pitch: -26), ms(t += 100));
    expect(e.feed(face(pitch: -26), ms(t += 300)).passed, isTrue);
  });

  test('a second face pauses; a lost face starts again; a small face is asked closer', () {
    final e = LivenessEngine([LiveMove.smile, LiveMove.blink]);
    var t = straightDone(e);
    expect(e.feed(face(faces: 2), ms(t += 100)).hint, LiveHint.oneFace);
    expect(e.feed(face(width: 0.15), ms(t += 100)).hint, LiveHint.closer);
    expect(e.feed(FaceSample.none, ms(t += 100)).hint, LiveHint.findFace);
    final lost = e.feed(FaceSample.none, ms(t += 1600));
    expect(lost.restarted, isTrue);
    expect(e.step, 0);
    expect(e.move, isNull);
  });

  test('a step that takes too long says so, and goes on', () {
    final e = LivenessEngine([LiveMove.lookUp], stepTimeout: const Duration(seconds: 5));
    var t = straightDone(e);
    expect(e.feed(face(), ms(t += 4000)).timedOut, isFalse);
    expect(e.feed(face(), ms(t += 2000)).timedOut, isTrue);
    e.feed(face(), ms(t += 100));
    e.feed(face(pitch: 20), ms(t += 100));
    expect(e.feed(face(pitch: 20), ms(t += 300)).finished, isTrue);
  });

  test('the API names of the moves', () {
    expect(LiveMove.values.map((m) => m.api), [
      'TURN_LEFT',
      'TURN_RIGHT',
      'LOOK_UP',
      'LOOK_DOWN',
      'OPEN_MOUTH',
      'BLINK',
      'SMILE',
    ]);
    expect(LiveMove.fromApi('OPEN_MOUTH'), LiveMove.openMouth);
    expect(LiveMove.fromApi('WINK'), isNull);
  });
}
