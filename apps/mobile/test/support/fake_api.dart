import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';

/// One request the fake API received.
class Seen {
  Seen(this.options, this.body);

  final RequestOptions options;
  final Object? body;

  String get method => options.method;
  String get path => options.uri.path;
  String? header(String name) => options.headers[name] as String?;
}

/// A scripted answer: status + JSON body, or a transport failure.
class Reply {
  const Reply(this.status, [this.body]) : offline = false;
  const Reply.offline() : status = 0, body = null, offline = true;

  final int status;
  final Object? body;
  final bool offline;

  static Reply problem(int status, String code) =>
      Reply(status, {'type': 'about:blank', 'title': code, 'status': status, 'code': code});
}

typedef Route = FutureOr<Reply> Function(Seen request);

/// An HttpClientAdapter that answers from [routes] keyed `METHOD /path` (first match wins; a
/// trailing `*` matches a prefix) and records every request.
class FakeApi implements HttpClientAdapter {
  final Map<String, Route> routes = {};
  final List<Seen> seen = [];

  void on(String route, Route answer) => routes[route] = answer;

  List<Seen> calls(String method, String path) => seen.where((s) => s.method == method && s.path == path).toList();

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    Object? body;
    if (requestStream != null) {
      final bytes = await requestStream.fold<List<int>>([], (a, b) => a..addAll(b));
      if (bytes.isNotEmpty) body = jsonDecode(utf8.decode(bytes));
    } else if (options.data != null) {
      body = options.data is String ? jsonDecode(options.data as String) : options.data;
    }
    final request = Seen(options, body);
    seen.add(request);
    final key = '${options.method} ${options.uri.path}';
    Route? route = routes[key];
    route ??= routes.entries
        .where((e) => e.key.endsWith('*') && key.startsWith(e.key.substring(0, e.key.length - 1)))
        .map((e) => e.value)
        .firstOrNull;
    if (route == null) throw StateError('No fake route for $key');
    final reply = await route(request);
    if (reply.offline) {
      throw DioException.connectionError(requestOptions: options, reason: 'fake offline');
    }
    return ResponseBody.fromString(
      reply.body == null ? '' : jsonEncode(reply.body),
      reply.status,
      headers: {
        Headers.contentTypeHeader: [reply.status >= 400 ? 'application/problem+json' : 'application/json'],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

/// Tokens as the API returns them; [n] tells pairs apart.
Map<String, Object?> tokensJson(int n, {DateTime? now, Duration access = const Duration(minutes: 15)}) {
  final t = now ?? DateTime.now();
  return {
    'accessToken': 'access-$n',
    'accessTokenExpiresAt': t.add(access).toUtc().toIso8601String(),
    'refreshToken': 'refresh-$n',
    'refreshTokenExpiresAt': t.add(const Duration(days: 30)).toUtc().toIso8601String(),
  };
}
