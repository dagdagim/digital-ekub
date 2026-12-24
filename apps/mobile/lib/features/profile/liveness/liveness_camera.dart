import 'dart:async';
import 'dart:io' show Platform;
import 'dart:isolate';
import 'dart:typed_data';

import 'package:camera/camera.dart';
import 'package:flutter/services.dart' show DeviceOrientation;
import 'package:google_mlkit_face_detection/google_mlkit_face_detection.dart';
import 'package:image/image.dart' as img;
import 'package:material_ui/material_ui.dart';

import 'liveness_engine.dart';

/// One camera frame, kept as it came (so the frame that passed a move can become its photo).
/// Plain data, so it can be sent to an isolate to be turned into a JPEG.
class LiveFrame {
  const LiveFrame({
    required this.bytes,
    required this.width,
    required this.height,
    required this.rotation,
    required this.nv21,
    required this.bytesPerRow,
  });

  /// NV21 (Android, rows packed to [width]) or BGRA (iOS, rows of [bytesPerRow]).
  final Uint8List bytes;
  final int width, height;

  /// Clockwise degrees that make the frame upright.
  final int rotation;
  final bool nv21;
  final int bytesPerRow;

  /// The frame as an upright JPEG, at most [maxSide] pixels on its long side. Runs off the UI
  /// thread. Front-camera frames are not mirrored: the photo shows the face as others see it.
  Future<Uint8List> jpeg({int maxSide = 1280}) => Isolate.run(() => _encode(this, maxSide));
}

Uint8List _encode(LiveFrame f, int maxSide) {
  img.Image image;
  if (f.nv21) {
    final w = f.width, h = f.height, src = f.bytes, frame = w * h;
    image = img.Image(width: w, height: h);
    for (var y = 0; y < h; y++) {
      final row = y * w, uvRow = frame + (y >> 1) * w;
      for (var x = 0; x < w; x++) {
        final luma = src[row + x].toDouble();
        final uv = uvRow + (x & ~1);
        final v = src[uv] - 128.0, u = src[uv + 1] - 128.0;
        image.setPixelRgb(
          x,
          y,
          (luma + 1.402 * v).clamp(0, 255),
          (luma - 0.344 * u - 0.714 * v).clamp(0, 255),
          (luma + 1.772 * u).clamp(0, 255),
        );
      }
    }
  } else {
    image = img.Image.fromBytes(
      width: f.width,
      height: f.height,
      bytes: f.bytes.buffer,
      rowStride: f.bytesPerRow,
      numChannels: 4,
      order: img.ChannelOrder.bgra,
    );
  }
  if (f.rotation % 360 != 0) image = img.copyRotate(image, angle: f.rotation);
  final long = image.width > image.height ? image.width : image.height;
  if (long > maxSide) {
    image = image.width >= image.height
        ? img.copyResize(image, width: maxSide, interpolation: img.Interpolation.average)
        : img.copyResize(image, height: maxSide, interpolation: img.Interpolation.average);
  }
  return img.encodeJpg(image, quality: 88);
}

/// The front camera and on-phone face detection (ML Kit: nothing leaves the phone while
/// following the face). Frames are judged one at a time; frames that arrive while one is being
/// judged are skipped, so slow phones simply judge fewer.
class LiveCamera {
  CameraController? _controller;
  final _detector = FaceDetector(
    options: FaceDetectorOptions(
      enableClassification: true,
      enableLandmarks: true,
      performanceMode: FaceDetectorMode.fast,
      minFaceSize: 0.15,
    ),
  );
  var _busy = false;
  var _closed = false;
  int _rotation = 0;

  CameraController? get controller => _controller;

  Future<void> start(void Function(LiveFrame frame, FaceSample sample) onSample) async {
    final cameras = await availableCameras();
    if (cameras.isEmpty) throw StateError('no camera');
    final camera = cameras.firstWhere((c) => c.lensDirection == CameraLensDirection.front, orElse: () => cameras.first);
    final controller = CameraController(
      camera,
      ResolutionPreset.high,
      enableAudio: false,
      imageFormatGroup: Platform.isAndroid ? ImageFormatGroup.nv21 : ImageFormatGroup.bgra8888,
    );
    _controller = controller;
    await controller.initialize();
    if (_closed) return;
    try {
      await controller.lockCaptureOrientation(DeviceOrientation.portraitUp);
    } on Object {
      // Not every phone can lock it; the screen itself is portrait only.
    }
    // The phone is held upright, so the frame needs the sensor's own turn.
    _rotation = camera.sensorOrientation % 360;
    await controller.startImageStream((image) {
      if (_busy || _closed) return;
      final frame = _frameOf(image);
      if (frame == null) return;
      _busy = true;
      unawaited(
        _detect(frame)
            .then((s) {
              if (!_closed) onSample(frame, s);
            })
            .catchError((Object _) {})
            .whenComplete(() => _busy = false),
      );
    });
  }

  LiveFrame? _frameOf(CameraImage image) {
    final w = image.width, h = image.height;
    if (Platform.isAndroid) {
      final Uint8List nv21;
      if (image.planes.length == 1) {
        nv21 = _packed(image.planes.first.bytes, w, h, image.planes.first.bytesPerRow);
      } else if (image.planes.length == 3) {
        nv21 = _fromYuv420(image, w, h);
      } else {
        return null;
      }
      return LiveFrame(bytes: nv21, width: w, height: h, rotation: _rotation, nv21: true, bytesPerRow: w);
    }
    final plane = image.planes.first;
    return LiveFrame(
      bytes: plane.bytes,
      width: w,
      height: h,
      rotation: _rotation,
      nv21: false,
      bytesPerRow: plane.bytesPerRow,
    );
  }

  /// NV21 with rows padded to [stride] becomes NV21 packed to [w].
  static Uint8List _packed(Uint8List src, int w, int h, int stride) {
    if (stride == w) return src;
    final out = Uint8List(w * h * 3 ~/ 2);
    for (var y = 0; y < h; y++) {
      out.setRange(y * w, y * w + w, src, y * stride);
    }
    final uvSrc = stride * h, uvOut = w * h;
    for (var y = 0; y < h ~/ 2; y++) {
      out.setRange(uvOut + y * w, uvOut + y * w + w, src, uvSrc + y * stride);
    }
    return out;
  }

  /// Three-plane YUV 420 (what some phones give whatever is asked) becomes packed NV21.
  static Uint8List _fromYuv420(CameraImage image, int w, int h) {
    final yP = image.planes[0], uP = image.planes[1], vP = image.planes[2];
    final out = Uint8List(w * h * 3 ~/ 2);
    for (var y = 0; y < h; y++) {
      out.setRange(y * w, y * w + w, yP.bytes, y * yP.bytesPerRow);
    }
    final uvPixel = uP.bytesPerPixel ?? 1;
    var o = w * h;
    for (var y = 0; y < h ~/ 2; y++) {
      for (var x = 0; x < w ~/ 2; x++) {
        final i = y * uP.bytesPerRow + x * uvPixel;
        out[o++] = vP.bytes[i];
        out[o++] = uP.bytes[i];
      }
    }
    return out;
  }

  Future<FaceSample> _detect(LiveFrame f) async {
    final input = InputImage.fromBytes(
      bytes: f.bytes,
      metadata: InputImageMetadata(
        size: Size(f.width.toDouble(), f.height.toDouble()),
        rotation: InputImageRotationValue.fromRawValue(f.rotation) ?? InputImageRotation.rotation0deg,
        format: f.nv21 ? InputImageFormat.nv21 : InputImageFormat.bgra8888,
        bytesPerRow: f.bytesPerRow,
      ),
    );
    final faces = await _detector.processImage(input);
    if (faces.isEmpty) return FaceSample.none;
    final face = faces.reduce(
      (a, b) => a.boundingBox.width * a.boundingBox.height >= b.boundingBox.width * b.boundingBox.height ? a : b,
    );
    final upright = f.rotation == 90 || f.rotation == 270;
    final fw = (upright ? f.height : f.width).toDouble(), fh = (upright ? f.width : f.height).toDouble();
    final box = face.boundingBox;
    final nose = face.landmarks[FaceLandmarkType.noseBase]?.position;
    final lip = face.landmarks[FaceLandmarkType.bottomMouth]?.position;
    return FaceSample(
      faces: faces.length,
      // ML Kit: positive when the face turns towards the right of the (unmirrored) frame,
      // which is the person's own left.
      yaw: face.headEulerAngleY ?? 0,
      pitch: face.headEulerAngleX ?? 0,
      leftEyeOpen: face.leftEyeOpenProbability,
      rightEyeOpen: face.rightEyeOpenProbability,
      smiling: face.smilingProbability,
      mouth: nose != null && lip != null && box.height > 0 ? (lip.y - nose.y) / box.height : null,
      centerX: box.center.dx / fw,
      centerY: box.center.dy / fh,
      width: box.width / fw,
    );
  }

  Future<void> close() async {
    _closed = true;
    final c = _controller;
    _controller = null;
    try {
      if (c != null && c.value.isStreamingImages) await c.stopImageStream();
    } on Object {
      // Already stopped.
    }
    await c?.dispose();
    await _detector.close();
  }
}
