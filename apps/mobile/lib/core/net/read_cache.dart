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
/// In Lite mode a copy kept within [liteReuseFor] is used without asking the network at all,
/// and requests carry `Save-Data: on`. Commands are never cached or queued.
class ReadCacheInterceptor extends Interceptor {
  ReadCacheInterceptor({
    required this.store,
    required this.onReachability,
    this.isLite = _never,
    this.liteReuseFor = const Duration(seconds: 60),
    this.now = DateTime.now,
  });

  final CacheStore store;

  /// `true` when the API answered, `false` when it could not be reached.
  final void Function(bool reachable) onReachability;

  final bool Function() isLite;
  final Duration liteReuseFor;
  final DateTime Function() now;

  static bool _never() => false;

  /// One copy per account: a relative's answers (X-On-Behalf-Of) are kept apart from the customer's.
  static String _key(RequestOptions o) {
    final who = o.headers['X-On-Behalf-Of'];
    return who is String ? '$who ${o.uri}' : o.uri.toString();
  }

  /// Entries are `{"t": savedAtMillis, "d": body}`; older entries (the body alone) have no age.
  static ({int? savedAt, Object? data}) _decode(String raw) {
    final v = jsonDecode(raw);
    if (v is Map<String, dynamic> && v.length == 2 && v['t'] is int && v.containsKey('d')) {
      return (savedAt: v['t'] as int, data: v['d']);
    }
    return (savedAt: null, data: v);
  }

  /// Files (a payment screenshot) are never kept on the phone: they are fetched each time.
  static bool _private(RequestOptions o) => o.responseType == ResponseType.bytes;

  @override
  Future<void> onRequest(RequestOptions options, RequestInterceptorHandler handler) async {
    if (!isLite() || _private(options)) return handler.next(options);
    options.headers['Save-Data'] = 'on';
    if (options.method == 'GET') {
      final cached = await store.get(_key(options));
      if (cached != null) {
        final entry = _decode(cached);
        final age = entry.savedAt == null ? null : now().millisecondsSinceEpoch - entry.savedAt!;
        if (age != null && age >= 0 && age < liteReuseFor.inMilliseconds) {
          return handler.resolve(Response<Object?>(requestOptions: options, statusCode: 200, data: entry.data));
        }
      }
    }
    handler.next(options);
  }

  @override
  Future<void> onResponse(Response<dynamic> response, ResponseInterceptorHandler handler) async {
    onReachability(true);
    final o = response.requestOptions;
    if (o.method == 'GET' && !_private(o) && response.statusCode == 200 && response.data != null) {
      await store.put(_key(o), jsonEncode({'t': now().millisecondsSinceEpoch, 'd': response.data}));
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
    if (o.method == 'GET' && !_private(o)) {
      final cached = await store.get(_key(o));
      if (cached != null) {
        return handler.resolve(
          Response<Object?>(
            requestOptions: o,
            statusCode: 200,
            data: _decode(cached).data,
            extra: {fromCacheExtra: true},
          ),
        );
      }
    }
    handler.next(err);
  }
}
