// Regenerates lib/src/*.g.dart from the API contract:  dart run tool/generate.dart
import 'dart:convert';
import 'dart:io';

import 'generator.dart';

/// The contract, relative to packages/api_client.
const contractPath = '../../../../packages/api-contracts/openapi/openapi.v1.json';

Map<String, dynamic> readContract([String path = contractPath]) =>
    jsonDecode(File(path).readAsStringSync()) as Map<String, dynamic>;

void main() {
  final files = generate(readContract());
  for (final e in files.entries) {
    File(e.key).writeAsStringSync(e.value);
    stdout.writeln('wrote ${e.key} (${const LineSplitter().convert(e.value).length} lines)');
  }
}
