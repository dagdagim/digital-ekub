import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';
import 'package:dio/dio.dart';

/// Where the last good answers of GET requests are kept (the app's private storage).
abstract interface class CacheStore {
  Future<String?> get(String key);
  Future<void> put(String key, String value);
  Future<void> clear();
}

class MemoryCacheStore implements CacheStore {
  final Map<String, String> values = {};

  @override
  Future<String?> get(String key) async => values[key];

  @override
  Future<void> put(String key, String value) async => values[key] = value;

  @override
  Future<void> clear() async => values.clear();
}

/// One file per request URL (hashed) in the app's private support directory.
class FileCacheStore implements CacheStore {
  FileCacheStore(this.directory);

  final Directory directory;

  File _file(String key) => File('${directory.path}/${sha256.convert(utf8.encode(key))}.json');

  @override
  Future<String?> get(String key) async {
    final f = _file(key);
    try {
      return await f.exists() ? await f.readAsString() : null;
    } on FileSystemException {
      return null;
    }
  }

  @override
  Future<void> put(String key, String value) async {
    try {
      await directory.create(recursive: true);
      await _file(key).writeAsString(value, flush: false);
    } on FileSystemException {
      // A cache that cannot be written is only a cache.
    }
  }

  @override
  Future<void> clear() async {
    try {
      if (await directory.exists()) await directory.delete(recursive: true);
    } on FileSystemException {
      // Best effort.
    }
  }
}

/// Marks a response served from the cache.
const fromCacheExtra = 'ekub.fromCache';

/// Read caching (docs/16 Phase 6): successful GET answers are kept; when the API cannot be
/// reached, a GET is answered from the last kept copy and the app shows that it is offline.
/// Commands are never cached or queued.
class ReadCacheInterceptor extends Interceptor {
  ReadCacheInterceptor({required this.store, required this.onReachability});

  final CacheStore store;

  /// `true` when the API answered, `false` when it could not be reached.
  final void Function(bool reachable) onReachability;

  static String _key(RequestOptions o) => o.uri.toString();

  @override
  Future<void> onResponse(Response<dynamic> response, ResponseInterceptorHandler handler) async {
    onReachability(true);
    final o = response.requestOptions;
    if (o.method == 'GET' && response.statusCode == 200 && response.data != null) {
      await store.put(_key(o), jsonEncode(response.data));
    }
    handler.next(response);
  }

  @override
  Future<void> onError(DioException err, ErrorInterceptorHandler handler) async {
    if (err.response != null) {
      onReachability(true);
      return handler.next(err);
    }
    if (err.type == DioExceptionType.cancel) return handler.next(err);
    onReachability(false);
    final o = err.requestOptions;
    if (o.method == 'GET') {
      final cached = await store.get(_key(o));
      if (cached != null) {
        return handler.resolve(
          Response<Object?>(
            requestOptions: o,
            statusCode: 200,
            data: jsonDecode(cached),
            extra: {fromCacheExtra: true},
          ),
        );
      }
    }
    handler.next(err);
  }
}
