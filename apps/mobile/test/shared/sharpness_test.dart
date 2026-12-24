import 'dart:math' as math;
import 'dart:typed_data';

import 'package:digital_ekub/shared/sharpness.dart';
import 'package:flutter_test/flutter_test.dart';

/// A card-like picture: a plain "table" with, in one corner region, dark strokes on a light
/// card (like printed text), as RGBA.
Uint8List card(int w, int h) {
  final out = Uint8List(w * h * 4);
  final rnd = math.Random(3);
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) {
      final onCard = x > w * 0.2 && x < w * 0.8 && y > h * 0.3 && y < h * 0.7;
      var v = onCard ? 235 : 120;
      if (onCard && (y ~/ 6).isEven && ((x ~/ 3) % 5 != 0) && rnd.nextDouble() > 0.35) v = 30;
      final i = (y * w + x) * 4;
      out[i] = out[i + 1] = out[i + 2] = v;
      out[i + 3] = 255;
    }
  }
  return out;
}

/// A box blur of [r] pixels each way: what a shaken or out-of-focus photo looks like.
Uint8List blur(Uint8List src, int w, int h, int r) {
  final out = Uint8List.fromList(src);
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) {
      var sum = 0, n = 0;
      for (var dy = -r; dy <= r; dy++) {
        for (var dx = -r; dx <= r; dx++) {
          final xx = (x + dx).clamp(0, w - 1), yy = (y + dy).clamp(0, h - 1);
          sum += src[(yy * w + xx) * 4];
          n++;
        }
      }
      final i = (y * w + x) * 4;
      out[i] = out[i + 1] = out[i + 2] = sum ~/ n;
    }
  }
  return out;
}

void main() {
  const w = 640, h = 440;

  test('a card in focus is sharp; the same card blurred is not', () {
    final sharp = card(w, h);
    final sharpScore = Sharpness.score(sharp, w, h)!;
    expect(sharpScore, greaterThan(Sharpness.blurryBelow));
    // Slightly soft still passes; a shaken photo (a 9-pixel smear at the measured size) does not.
    expect(Sharpness.score(blur(sharp, w, h, 1), w, h)!, greaterThan(Sharpness.blurryBelow));
    expect(Sharpness.score(blur(sharp, w, h, 4), w, h)!, lessThan(Sharpness.blurryBelow));
  });

  test('a sharp card on a plain table is not called blurry because of the table', () {
    // The card fills only the middle; most tiles are the plain table.
    expect(Sharpness.score(card(w, h), w, h)!, greaterThan(Sharpness.blurryBelow));
  });

  test('pictures too small to judge are never called blurry', () {
    expect(Sharpness.score(Uint8List(100 * 100 * 4), 100, 100), isNull);
  });
}
