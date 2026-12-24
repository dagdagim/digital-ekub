import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter_riverpod/flutter_riverpod.dart';

/// How a photo of a document is judged before it is sent: a blurry photo of an ID is the most
/// common reason a check is sent back, and the customer can fix it in a second, right here.
///
/// The measure is the variance of the Laplacian (how strongly neighbouring pixels differ) on a
/// small grey copy, taken per tile: an ID card is only part of the picture, and a sharp card on
/// a plain table must not be called blurry because of the table. The score is the mean of the
/// sharpest quarter of the tiles.
abstract final class Sharpness {
  /// Width of the grey copy that is measured. Fixed, so scores of all photos compare.
  static const sampleWidth = 640;

  /// Below this the photo is blurry. Printed text in focus scores in the thousands; a photo
  /// smeared by a shaking hand or out of focus scores under 200. Set on the high side: calling a
  /// sharp photo blurry costs one more photo, while a blurry one sent costs a rejected check.
  static const blurryBelow = 160.0;

  /// Photos too small to judge (icons, thumbnails, test images) are never called blurry.
  static const minSide = 160;

  static const _grid = 4;

  /// The score of an RGBA image, or null when it is too small to judge.
  static double? score(Uint8List rgba, int width, int height) {
    if (width < minSide || height < minSide) return null;
    final grey = Float32List(width * height);
    for (var i = 0, p = 0; i < grey.length; i++, p += 4) {
      grey[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
    }
    final tileW = width ~/ _grid, tileH = height ~/ _grid;
    final tiles = <double>[];
    for (var ty = 0; ty < _grid; ty++) {
      for (var tx = 0; tx < _grid; tx++) {
        var sum = 0.0, sumSq = 0.0, n = 0;
        final x0 = tx * tileW + (tx == 0 ? 1 : 0), x1 = (tx + 1) * tileW - (tx == _grid - 1 ? 1 : 0);
        final y0 = ty * tileH + (ty == 0 ? 1 : 0), y1 = (ty + 1) * tileH - (ty == _grid - 1 ? 1 : 0);
        for (var y = y0; y < y1; y++) {
          final row = y * width;
          for (var x = x0; x < x1; x++) {
            final i = row + x;
            final lap = grey[i - 1] + grey[i + 1] + grey[i - width] + grey[i + width] - 4 * grey[i];
            sum += lap;
            sumSq += lap * lap;
            n++;
          }
        }
        if (n == 0) continue;
        final mean = sum / n;
        tiles.add(sumSq / n - mean * mean);
      }
    }
    if (tiles.isEmpty) return null;
    tiles.sort((a, b) => b.compareTo(a));
    final top = tiles.take((tiles.length / 4).ceil());
    return top.reduce((a, b) => a + b) / top.length;
  }

  /// Decodes [bytes] small (the phone's own decoder, fast) and scores them; null when the
  /// photo cannot be judged, which never stops the customer.
  static Future<double?> ofPhoto(Uint8List bytes) async {
    try {
      final codec = await ui.instantiateImageCodec(bytes, targetWidth: sampleWidth, allowUpscaling: false);
      final frame = await codec.getNextFrame();
      final image = frame.image;
      final data = await image.toByteData();
      final w = image.width, h = image.height;
      image.dispose();
      codec.dispose();
      if (data == null) return null;
      return score(data.buffer.asUint8List(), w, h);
    } on Object {
      return null;
    }
  }
}

/// Whether a photo is blurry; replaced in tests.
final blurryPhotoProvider = Provider<Future<bool> Function(Uint8List bytes)>(
  (ref) => (bytes) async {
    final s = await Sharpness.ofPhoto(bytes);
    return s != null && s < Sharpness.blurryBelow;
  },
);
