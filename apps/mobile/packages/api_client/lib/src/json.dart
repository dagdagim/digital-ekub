/// A JSON object from a decoded response. Throws [FormatException] for anything else, so a
/// contract mismatch fails loudly at the boundary instead of deep inside the app.
Map<String, dynamic> asJsonMap(Object? value) {
  if (value is Map<String, dynamic>) return value;
  if (value is Map) return value.cast<String, dynamic>();
  throw FormatException('Expected a JSON object, got ${value.runtimeType}');
}
