import 'dart:async';

import 'package:api_client/api_client.dart';
import 'package:dio/dio.dart';

import '../auth/tokens.dart';

/// Asks the customer for their PIN and calls [verify] with it. [verify] throws the API's
/// problem for a wrong PIN, so the prompt can say so and let them try again. Completes with
/// `true` once verified, `false` if the customer cancels.
typedef StepUpPrompt = Future<bool> Function(Future<void> Function(String pin) verify);

/// Operations that run without a session (sign-in steps, public receipt check).
const publicOperations = {
  'Auth_login',
  'Auth_register',
  'Auth_verifyOtp',
  'Auth_completeRegistration',
  'Auth_deviceVerified',
  'Auth_refresh',
  'Auth_pinResetStart',
  'Auth_pinResetComplete',
  'ReceiptVerification_verify',
};

const _retriedAfterRefresh = 'ekub.retriedAfterRefresh';
const _retriedAfterStepUp = 'ekub.retriedAfterStepUp';

/// Bearer tokens, single-flight refresh and PIN step-up (docs/10 §2, docs/16 Phase 6).
///
/// * Every authenticated request carries the access token; a token about to expire is
///   refreshed first.
/// * Concurrent requests share one refresh: the refresh token rotates on every use and the API
///   revokes the session when an old one is reused, so two refreshes must never race.
/// * `TOKEN_EXPIRED` → refresh once and repeat the request.
/// * `STEP_UP_REQUIRED` → ask for the PIN once (shared by concurrent requests) and repeat the
///   request unchanged, with the same `Idempotency-Key`.
/// * A revoked or unusable session ends the session. A network failure never does: offline is
///   not signed out.
class AuthInterceptor extends Interceptor {
  AuthInterceptor({
    required this.tokens,
    required this.refreshClient,
    required this.onSessionEnded,
    DateTime Function()? now,
  }) : _now = now ?? DateTime.now;

  final TokenStore tokens;

  /// A Dio without this interceptor (same base URL), used only for the refresh call.
  final Dio refreshClient;

  /// Called once when the API says the session is over (revoked, expired, reused token).
  final void Function(String reason) onSessionEnded;

  /// Set by the UI once it can show a PIN prompt.
  StepUpPrompt? stepUpPrompt;

  /// The Dio this interceptor is attached to, used to repeat requests and to verify the PIN.
  late Dio client;

  final DateTime Function() _now;
  Future<Tokens?>? _refreshing;
  Future<bool>? _steppingUp;

  static bool _isPublic(RequestOptions o) => publicOperations.contains(o.extra[ApiExtra.operationId]);

  @override
  Future<void> onRequest(RequestOptions options, RequestInterceptorHandler handler) async {
    if (_isPublic(options)) return handler.next(options);
    try {
      var current = await tokens.read();
      if (current != null && !current.accessUsable(_now())) current = await refresh();
      if (current != null) options.headers['Authorization'] = 'Bearer ${current.access}';
      handler.next(options);
    } on DioException catch (e) {
      // Offline while refreshing: fail this request as a transport error (read caches may
      // still answer it), keep the session.
      handler.reject(_rebase(e, options), true);
    }
  }

  @override
  Future<void> onError(DioException err, ErrorInterceptorHandler handler) async {
    final response = err.response;
    final options = err.requestOptions;
    if (response?.statusCode != 401 || _isPublic(options)) return handler.next(err);
    final data = response!.data;
    final code = data is Map ? data['code'] as String? : null;
    try {
      if ((code == 'TOKEN_EXPIRED' || code == 'UNAUTHENTICATED') &&
          options.extra[_retriedAfterRefresh] != true &&
          await tokens.read() != null) {
        final next = await refresh();
        if (next == null) return handler.next(err);
        return handler.resolve(await _repeat(options, _retriedAfterRefresh));
      }
      if (code == 'STEP_UP_REQUIRED' && options.extra[_retriedAfterStepUp] != true) {
        final prompt = stepUpPrompt;
        if (prompt == null) return handler.next(err);
        final verified = await (_steppingUp ??= prompt(_verifyPin).whenComplete(() => _steppingUp = null));
        if (!verified) return handler.next(err);
        return handler.resolve(await _repeat(options, _retriedAfterStepUp));
      }
      if (code == 'SESSION_REVOKED' ||
          code == 'REFRESH_TOKEN_INVALID' ||
          code == 'TOKEN_EXPIRED' ||
          code == 'UNAUTHENTICATED') {
        await _end(code!);
      }
      handler.next(err);
    } on DioException catch (e) {
      handler.next(e);
    }
  }

  /// Refreshes the token pair; concurrent callers share one call. Returns null when the session
  /// is over. Throws [DioException] when the API cannot be reached.
  Future<Tokens?> refresh() => _refreshing ??= _refresh().whenComplete(() => _refreshing = null);

  Future<Tokens?> _refresh() async {
    final current = await tokens.read();
    if (current == null) return null;
    if (!current.refreshUsable(_now())) {
      await _end('REFRESH_TOKEN_INVALID');
      return null;
    }
    try {
      final fresh = await AuthApi(refreshClient).refresh(body: RefreshDto(refreshToken: current.refresh));
      final next = Tokens.fromResponse(fresh);
      await tokens.save(next);
      return next;
    } on DioException catch (e) {
      final status = e.response?.statusCode;
      if (status == 401 || status == 403) {
        final data = e.response?.data;
        await _end(data is Map ? (data['code'] as String? ?? 'REFRESH_TOKEN_INVALID') : 'REFRESH_TOKEN_INVALID');
        return null;
      }
      rethrow;
    }
  }

  Future<void> _verifyPin(String pin) async {
    await AuthApi(client).stepUp(body: StepUpDto(pin: pin));
  }

  Future<Response<Object?>> _repeat(RequestOptions options, String flag) {
    final again = options.copyWith(
      headers: Map.of(options.headers)..remove('Authorization'),
      extra: {...options.extra, flag: true},
    );
    return client.fetch<Object?>(again);
  }

  Future<void> _end(String reason) async {
    if (await tokens.read() == null) return;
    await tokens.clear();
    onSessionEnded(reason);
  }

  static DioException _rebase(DioException e, RequestOptions options) =>
      DioException(requestOptions: options, type: e.type, error: e.error, message: e.message);
}
