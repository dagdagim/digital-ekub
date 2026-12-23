import 'package:flutter_riverpod/flutter_riverpod.dart';

/// The relative the customer is acting for (proxies). Held in memory only: closing the app
/// returns to the customer's own account.
class ActingFor {
  const ActingFor({required this.userId, required this.name});

  final String userId;
  final String name;
}

final actingForProvider = NotifierProvider<ActingForController, ActingFor?>(ActingForController.new);

class ActingForController extends Notifier<ActingFor?> {
  static final _uuid = RegExp(r'^[0-9a-f-]{36}$', caseSensitive: false);

  @override
  ActingFor? build() => null;

  /// Start acting for a relative, or with null go back to the customer's own account.
  void set(ActingFor? who) => state = who != null && _uuid.hasMatch(who.userId) ? who : null;
}

/// The header naming the relative, sent on every call except the sign-in steps, which are always
/// the customer's own (the API checks the relationship on every request).
Map<String, String> onBehalfHeaders(ActingFor? who, String path) =>
    who == null || RegExp(r'^/api/v1/auth/').hasMatch(path) ? const {} : {'X-On-Behalf-Of': who.userId};
