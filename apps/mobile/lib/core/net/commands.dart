import 'dart:convert';

import 'package:crypto/crypto.dart';

import '../auth/device.dart';
import '../storage/secret_store.dart';
import 'problem.dart';

/// Idempotency keys for financial and membership commands, kept until the command's outcome
/// is known (docs/16 Phase 6: no offline financial commands; keys persisted locally so a
/// retry after reconnecting is safe).
///
/// The same command (operation + inputs) gets the same key until the API answers it, even
/// across app restarts. The API applies a key at most once, so "try again" after a lost
/// answer can never pay twice. A changed input is a new command with a new key.
class CommandKeys {
  CommandKeys(this._store, {DateTime Function()? now}) : _now = now ?? DateTime.now;

  static const _key = 'ekub.pendingCommands';

  /// Matches the API's idempotency window; an older pending key starts over.
  static const ttl = Duration(hours: 24);

  final SecretStore _store;
  final DateTime Function() _now;

  Future<String> keyFor(String command) async {
    final pending = await _load();
    final id = _hash(command);
    final entry = pending[id];
    if (entry != null && _now().difference(entry.$2) < ttl) return entry.$1;
    final key = newUuid();
    pending[id] = (key, _now());
    await _save(pending);
    return key;
  }

  Future<void> done(String command) async {
    final pending = await _load();
    if (pending.remove(_hash(command)) != null) await _save(pending);
  }

  static String _hash(String command) => sha256.convert(utf8.encode(command)).toString();

  Future<Map<String, (String, DateTime)>> _load() async {
    final raw = await _store.read(_key);
    if (raw == null) return {};
    try {
      final now = _now();
      final out = <String, (String, DateTime)>{};
      for (final e in (jsonDecode(raw) as Map<String, dynamic>).entries) {
        final v = e.value as Map<String, dynamic>;
        final at = DateTime.parse(v['at'] as String);
        if (now.difference(at) < ttl) out[e.key] = (v['key'] as String, at);
      }
      return out;
    } on FormatException {
      return {};
    }
  }

  Future<void> _save(Map<String, (String, DateTime)> pending) => _store.write(
    _key,
    jsonEncode({
      for (final e in pending.entries) e.key: {'key': e.value.$1, 'at': e.value.$2.toUtc().toIso8601String()},
    }),
  );
}

/// Runs commands with persisted idempotency keys and turns failures into [ApiProblem]s.
class Commands {
  Commands(this._keys);

  final CommandKeys _keys;

  /// Sends [operation] with [input] (path ids and body). The key is released once the API has
  /// decided (success, or a 4xx refusal); it is kept when the outcome is unknown (offline,
  /// timeout, 5xx, request still in progress) so the retry reuses it.
  Future<T> run<T>(String operation, Object? input, Future<T> Function(String idempotencyKey) send) async {
    final command = '$operation ${canonicalJson(input)}';
    final key = await _keys.keyFor(command);
    try {
      final result = await send(key);
      await _keys.done(command);
      return result;
    } catch (e) {
      final problem = ApiProblem.from(e);
      final decided =
          !problem.isTransport &&
          problem.code != 'REQUEST_IN_PROGRESS' &&
          problem.code != ApiProblem.cancelled &&
          (problem.status ?? 500) < 500;
      if (decided) await _keys.done(command);
      throw problem;
    }
  }
}

/// JSON with object keys sorted, so equal inputs give equal command ids.
String canonicalJson(Object? value) => jsonEncode(_sorted(value));

Object? _sorted(Object? v) {
  if (v is Map) {
    final keys = v.keys.map((k) => '$k').toList()..sort();
    return {for (final k in keys) k: _sorted(v[k])};
  }
  if (v is List) return v.map(_sorted).toList();
  return v;
}
