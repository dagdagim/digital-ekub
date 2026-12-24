import 'package:dio/dio.dart';

/// An API error (`application/problem+json` with a `code`), or a transport failure.
class ApiProblem implements Exception {
  const ApiProblem({
    required this.code,
    this.status,
    this.title,
    this.detail,
    this.fields = const {},
    this.extensions = const {},
  });

  /// Codes for failures that never reached an answer from the API.
  static const offline = 'OFFLINE';
  static const timeout = 'TIMEOUT';
  static const unknown = 'UNKNOWN';
  static const cancelled = 'CANCELLED';

  final String code;
  final int? status;
  final String? title;
  final String? detail;

  /// Field → validation code, from the problem's `errors`.
  final Map<String, String> fields;

  /// The problem's other members (for example `reason` on SWAP_NOT_ALLOWED).
  final Map<String, Object?> extensions;

  /// The request may not have reached the API (or its answer was lost). Retrying a command
  /// with the same idempotency key is safe; the API applies it at most once.
  bool get isTransport => status == null && code != cancelled;

  static ApiProblem from(Object error) {
    if (error is ApiProblem) return error;
    if (error is DioException) {
      final res = error.response;
      if (res != null) {
        final data = res.data;
        if (data is Map && data['code'] is String) {
          final fields = <String, String>{};
          final errors = data['errors'];
          if (errors is List) {
            for (final e in errors.whereType<Map>()) {
              final field = e['field'];
              final code = e['code'] ?? e['message'];
              if (field is String && code != null) fields[field] = '$code';
            }
          }
          return ApiProblem(
            code: data['code'] as String,
            status: res.statusCode,
            title: data['title'] as String?,
            detail: data['detail'] as String?,
            fields: fields,
            extensions: {
              for (final MapEntry(:key, :value) in data.entries)
                if (key is String && !_standard.contains(key)) key: value,
            },
          );
        }
        return ApiProblem(code: unknown, status: res.statusCode);
      }
      return ApiProblem(
        code: switch (error.type) {
          DioExceptionType.connectionTimeout ||
          DioExceptionType.sendTimeout ||
          DioExceptionType.receiveTimeout => timeout,
          DioExceptionType.cancel => cancelled,
          DioExceptionType.connectionError => offline,
          _ => error.error is ApiProblem ? (error.error! as ApiProblem).code : offline,
        },
      );
    }
    return const ApiProblem(code: unknown);
  }

  static const _standard = {'type', 'title', 'status', 'detail', 'instance', 'code', 'errors'};

  @override
  String toString() => 'ApiProblem($code${status == null ? '' : ', $status'})';
}
