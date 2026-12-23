import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';

import 'package:pointycastle/export.dart';

import '../storage/secret_store.dart';
import 'read_cache.dart';

/// Encrypts every cached answer (AES-256-GCM) before it is written to the phone's storage.
///
/// The cache holds the member's name, date of birth and address, and the account number members
/// pay into; on a lost or rooted phone those files must be unreadable. The key lives in the
/// device keystore, never next to the files, and is destroyed with the cache at sign-out. The
/// request URL is bound in as associated data, so one entry cannot be passed off as another.
class SealedCacheStore implements CacheStore {
  SealedCacheStore(this.inner, this.secrets, {Random? random}) : _random = random ?? Random.secure();

  static const keyName = 'ekub.cache_key';

  final CacheStore inner;
  final SecretStore secrets;
  final Random _random;
  Future<Uint8List>? _key;

  Future<Uint8List> _loadKey() => _key ??= () async {
    final stored = await secrets.read(keyName);
    if (stored != null) return base64Decode(stored);
    // First use (or after sign-out): drop anything written before, which this key cannot open.
    await inner.clear();
    final fresh = _bytes(32);
    await secrets.write(keyName, base64Encode(fresh));
    return fresh;
  }();

  Uint8List _bytes(int n) => Uint8List.fromList(List<int>.generate(n, (_) => _random.nextInt(256)));

  static GCMBlockCipher _gcm(bool encrypt, Uint8List key, Uint8List iv, String aad) =>
      GCMBlockCipher(AESEngine())
        ..init(encrypt, AEADParameters(KeyParameter(key), 128, iv, Uint8List.fromList(utf8.encode(aad))));

  @override
  Future<void> put(String key, String value) async {
    final k = await _loadKey();
    final iv = _bytes(12);
    final sealed = _gcm(true, k, iv, key).process(Uint8List.fromList(utf8.encode(value)));
    await inner.put(key, base64Encode([...iv, ...sealed]));
  }

  @override
  Future<String?> get(String key) async {
    final raw = await inner.get(key);
    if (raw == null) return null;
    try {
      final bytes = base64Decode(raw);
      if (bytes.length < 12 + 16) return null;
      final k = await _loadKey();
      final plain = _gcm(false, k, bytes.sublist(0, 12), key).process(bytes.sublist(12));
      return utf8.decode(plain);
    } on Object {
      // Not ours, tampered with, or from before encryption: treat it as not cached.
      return null;
    }
  }

  @override
  Future<void> clear() async {
    _key = null;
    await secrets.delete(keyName);
    await inner.clear();
  }
}
