/// Keys the generated operations put in Dio's `RequestOptions.extra`, so interceptors know
/// which call they handle without parsing paths.
abstract final class ApiExtra {
  /// The OpenAPI operationId, e.g. `Contributions_pay`.
  static const operationId = 'ekub.operationId';

  /// The operation needs a recent PIN step-up.
  static const stepUp = 'ekub.stepUp';

  /// The operation takes an `Idempotency-Key` header.
  static const idempotent = 'ekub.idempotent';
}
