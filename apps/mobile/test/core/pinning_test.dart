import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:crypto/crypto.dart';
import 'package:digital_ekub/core/security/pinning.dart';
import 'package:flutter_test/flutter_test.dart';

// Expected pins computed with openssl, independently of the code under test:
//   openssl x509 -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64
const ecPin = 'jjNuG6EYzv3J9q5pZHgHORrM+vyMro0NOGEx+sZ3Jhw=';
const rsaPin = 'zDPW9+QoIkTJQq2I2UnZnYvr/iNGSKa1xWJj9rOeZuw=';

Uint8List fixture(String name) => base64.decode(File('test/fixtures/$name').readAsStringSync().trim());

String pinOf(Uint8List der) => base64.encode(sha256.convert(subjectPublicKeyInfo(der)!).bytes);

void main() {
  test('extracts the SubjectPublicKeyInfo of an EC certificate', () {
    expect(pinOf(fixture('ec-cert.der.b64')), ecPin);
  });

  test('extracts the SubjectPublicKeyInfo of an RSA certificate (long-form lengths)', () {
    expect(pinOf(fixture('rsa-cert.der.b64')), rsaPin);
  });

  test('returns null for bytes that are not a certificate', () {
    expect(subjectPublicKeyInfo(Uint8List.fromList([0x30, 0x03, 0x02, 0x01])), isNull);
    expect(subjectPublicKeyInfo(Uint8List(0)), isNull);
  });
}
