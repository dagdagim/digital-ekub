import 'dart:convert';
import 'dart:typed_data';

import 'package:crypto/crypto.dart';
import 'package:dio/dio.dart';
import 'package:dio/io.dart';

/// Public-key pinning for the API host (docs/10 §9): the SHA-256 of the leaf certificate's
/// SubjectPublicKeyInfo, base64 (the HPKP / `openssl ... | base64` format). Pins include a
/// backup key so a key rotation does not lock users out. No pins → system trust only (local
/// development).
HttpClientAdapter pinnedAdapter(Set<String> pins) => IOHttpClientAdapter(
  validateCertificate: (cert, host, port) {
    if (pins.isEmpty) return true;
    if (cert == null) return false;
    final spki = subjectPublicKeyInfo(cert.der);
    return spki != null && pins.contains(base64.encode(sha256.convert(spki).bytes));
  },
);

/// The DER bytes of a certificate's SubjectPublicKeyInfo, or null if it cannot be found.
///
/// Certificate ::= SEQUENCE { tbsCertificate, signatureAlgorithm, signature }
/// TBSCertificate ::= SEQUENCE { [0] version OPTIONAL, serialNumber, signature, issuer,
///                               validity, subject, subjectPublicKeyInfo, ... }
Uint8List? subjectPublicKeyInfo(Uint8List der) {
  try {
    final cert = _Tlv.read(der, 0);
    final tbs = _Tlv.read(der, cert.contentStart);
    var at = tbs.contentStart;
    if (der[at] == 0xA0) at = _Tlv.read(der, at).end; // explicit version
    for (var i = 0; i < 5; i++) {
      at = _Tlv.read(der, at).end; // serial, signature, issuer, validity, subject
    }
    final spki = _Tlv.read(der, at);
    if (der[at] != 0x30) return null;
    return Uint8List.sublistView(der, at, spki.end);
  } on RangeError {
    return null;
  } on FormatException {
    return null;
  }
}

class _Tlv {
  const _Tlv(this.contentStart, this.end);

  final int contentStart;
  final int end;

  static _Tlv read(Uint8List b, int at) {
    var i = at + 1;
    var length = b[i++];
    if (length & 0x80 != 0) {
      final count = length & 0x7f;
      if (count == 0 || count > 4) throw const FormatException('Unsupported DER length');
      length = 0;
      for (var k = 0; k < count; k++) {
        length = (length << 8) | b[i++];
      }
    }
    if (i + length > b.length) throw const FormatException('Truncated DER');
    return _Tlv(i, i + length);
  }
}
