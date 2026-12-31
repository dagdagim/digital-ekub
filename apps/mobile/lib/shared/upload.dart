import 'dart:async';
import 'dart:typed_data';

import 'package:api_client/api_client.dart';
import 'package:crypto/crypto.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

import '../app/lite_mode.dart';

/// What the API accepts (UploadIntentDto); the API checks again.
const uploadTypes = {'image/jpeg', 'image/png', 'application/pdf'};
const uploadMaxBytes = 10 * 1024 * 1024;

enum UploadStep { preparing, uploading, checking, ready }

/// Why an upload did not finish, for the customer's own words in the screen.
enum UploadFailure { type, size, transfer, slow, rejected }

class UploadException implements Exception {
  const UploadException(this.failure, {this.reason});

  final UploadFailure failure;

  /// Why the API refused the file (FileResponse.rejectReason), when it did.
  final String? reason;

  @override
  String toString() => 'UploadException($failure${reason == null ? '' : ', $reason'})';
}

/// A photo or file picked on the phone.
class PickedFile {
  const PickedFile({required this.bytes, required this.contentType, required this.name});

  final Uint8List bytes;
  final String contentType;
  final String name;
}

/// Takes or picks a photo ([pickPhoto]); replaced in tests, where there is no camera.
final photoPickerProvider = Provider<Future<PickedFile?> Function({required bool camera, bool lite})>(
  (ref) =>
      ({required camera, lite = false}) => pickPhoto(camera: camera, lite: lite),
);

/// Takes a photo with the camera or picks one from the gallery, made small enough to send
/// quickly (documents stay readable at 2400 px; at 1600 px in Lite mode, about a third of the
/// bytes). Null when the customer cancels.
Future<PickedFile?> pickPhoto({required bool camera, bool lite = false, ImagePicker? picker}) async {
  final side = lite ? LiteLimits.photoMaxSide : 2400.0;
  final x = await (picker ?? ImagePicker()).pickImage(
    source: camera ? ImageSource.camera : ImageSource.gallery,
    maxWidth: side,
    maxHeight: side,
    imageQuality: lite ? LiteLimits.photoQuality : 85,
  );
  if (x == null) return null;
  final bytes = await x.readAsBytes();
  final lower = x.name.toLowerCase();
  final type = x.mimeType ?? (lower.endsWith('.png') ? 'image/png' : 'image/jpeg');
  return PickedFile(bytes: bytes, contentType: type, name: x.name);
}

/// Uploads a file the way docs/10 §5 describes (the same steps as apps/web/src/lib/upload.ts):
/// the API hands out a short-lived pre-signed PUT for exactly this size, type and SHA-256; the
/// phone sends the bytes straight to the quarantine bucket; the API then scans the file and
/// releases it. Returns the file id once the scan is CLEAN.
Future<String> uploadFile(
  EkubApi api,
  PickedFile file,
  String purpose, {
  void Function(UploadStep step)? onStep,
  Dio? storage,
  Duration poll = const Duration(seconds: 1),
  Duration timeout = const Duration(seconds: 60),
}) async {
  if (!uploadTypes.contains(file.contentType)) throw const UploadException(UploadFailure.type);
  if (file.bytes.isEmpty || file.bytes.length > uploadMaxBytes) throw const UploadException(UploadFailure.size);
  onStep?.call(UploadStep.preparing);
  final intent = await api.files.intent(
    body: UploadIntentDto(
      purpose: purpose,
      contentType: file.contentType,
      sizeBytes: file.bytes.length,
      sha256: sha256.convert(file.bytes).toString(),
    ),
  );

  onStep?.call(UploadStep.uploading);
  // A bare client: the storage must never see the customer's API token.
  final put = storage ?? Dio();
  try {
    final res = await put.put<void>(
      intent.uploadUrl,
      data: Stream.fromIterable([file.bytes]),
      options: Options(
        headers: {...intent.uploadHeaders, Headers.contentLengthHeader: file.bytes.length},
        validateStatus: (_) => true,
        sendTimeout: const Duration(seconds: 60),
      ),
    );
    if ((res.statusCode ?? 500) >= 300) throw const UploadException(UploadFailure.transfer);
  } on DioException {
    throw const UploadException(UploadFailure.transfer);
  } finally {
    if (storage == null) put.close();
  }

  onStep?.call(UploadStep.checking);
  var current = await api.files.finalize(id: intent.fileId);
  final deadline = DateTime.now().add(timeout);
  while (current.scanStatus == 'PENDING') {
    if (DateTime.now().isAfter(deadline)) throw const UploadException(UploadFailure.slow);
    await Future<void>.delayed(poll);
    current = await api.files.get(id: intent.fileId);
  }
  if (current.scanStatus != 'CLEAN') throw UploadException(UploadFailure.rejected, reason: current.rejectReason);
  onStep?.call(UploadStep.ready);
  return current.id;
}
