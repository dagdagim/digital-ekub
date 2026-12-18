import 'dart:io';
import 'dart:math';

import 'package:api_client/api_client.dart';

import '../storage/secret_store.dart';

/// This installation, as the API knows it (docs/10 §2: a device becomes trusted after an SMS
/// code; signing in from a new one needs PIN + code).
class DeviceIdentity {
  const DeviceIdentity({required this.installationId, required this.platform, this.osVersion, this.appVersion});

  static const _key = 'ekub.installationId';

  final String installationId;

  /// `ANDROID` or `IOS`.
  final String platform;
  final String? osVersion;
  final String? appVersion;

  /// Reads the installation id, creating it on first launch. It lives in the keystore, so it
  /// survives app updates but not a reinstall: a reinstalled app is a new device.
  static Future<DeviceIdentity> load(SecretStore store, {String? appVersion, String? platform}) async {
    var id = await store.read(_key);
    if (id == null) {
      id = _uuidV4();
      await store.write(_key, id);
    }
    return DeviceIdentity(
      installationId: id,
      platform: platform ?? (Platform.isIOS ? 'IOS' : 'ANDROID'),
      osVersion: _clip(Platform.operatingSystemVersion),
      appVersion: appVersion,
    );
  }

  DeviceDto toDto() =>
      DeviceDto(installationId: installationId, platform: platform, osVersion: osVersion, appVersion: appVersion);

  static String? _clip(String s) => s.isEmpty ? null : (s.length > 64 ? s.substring(0, 64) : s);

  static String _uuidV4() {
    final r = Random.secure();
    final b = List<int>.generate(16, (_) => r.nextInt(256));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    final h = b.map((x) => x.toRadixString(16).padLeft(2, '0')).join();
    return '${h.substring(0, 8)}-${h.substring(8, 12)}-${h.substring(12, 16)}-'
        '${h.substring(16, 20)}-${h.substring(20)}';
  }
}

/// A random UUID v4 (idempotency keys, installation id).
String newUuid() => DeviceIdentity._uuidV4();
