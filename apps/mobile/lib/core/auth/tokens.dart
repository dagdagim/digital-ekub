import 'dart:convert';

import 'package:api_client/api_client.dart';

import '../storage/secret_store.dart';

/// The session's token pair (docs/10 §2: access 10 min; refresh 30 days, rotated on every use).
class Tokens {
  const Tokens({
    required this.access,
    required this.accessExpiresAt,
    required this.refresh,
    required this.refreshExpiresAt,
  });

  factory Tokens.fromResponse(TokensResponse t) => Tokens(
    access: t.accessToken,
    accessExpiresAt: t.accessTokenExpiresAt,
    refresh: t.refreshToken,
    refreshExpiresAt: t.refreshTokenExpiresAt,
  );

  factory Tokens.fromJson(Map<String, dynamic> j) => Tokens(
    access: j['access'] as String,
    accessExpiresAt: DateTime.parse(j['accessExpiresAt'] as String),
    refresh: j['refresh'] as String,
    refreshExpiresAt: DateTime.parse(j['refreshExpiresAt'] as String),
  );

  final String access;
  final DateTime accessExpiresAt;
  final String refresh;
  final DateTime refreshExpiresAt;

  /// The access token is good for at least [margin] more (refresh a little early, so a request
  /// never leaves with a token that expires in flight).
  bool accessUsable(DateTime now, {Duration margin = const Duration(seconds: 30)}) =>
      accessExpiresAt.isAfter(now.add(margin));

  bool refreshUsable(DateTime now) => refreshExpiresAt.isAfter(now);

  Map<String, dynamic> toJson() => {
    'access': access,
    'accessExpiresAt': accessExpiresAt.toUtc().toIso8601String(),
    'refresh': refresh,
    'refreshExpiresAt': refreshExpiresAt.toUtc().toIso8601String(),
  };
}

/// Tokens in the keystore, with an in-memory copy so each request does not hit the keystore.
class TokenStore {
  TokenStore(this._store);

  static const _key = 'ekub.tokens';
  final SecretStore _store;
  Tokens? _cached;
  bool _loaded = false;

  Future<Tokens?> read() async {
    if (_loaded) return _cached;
    final raw = await _store.read(_key);
    try {
      _cached = raw == null ? null : Tokens.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } on FormatException {
      _cached = null;
    }
    _loaded = true;
    return _cached;
  }

  Future<void> save(Tokens tokens) async {
    _cached = tokens;
    _loaded = true;
    await _store.write(_key, jsonEncode(tokens.toJson()));
  }

  Future<void> clear() async {
    _cached = null;
    _loaded = true;
    await _store.delete(_key);
  }
}
