import 'package:digital_ekub/app/router.dart';
import 'package:digital_ekub/app/session.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  String? go(SessionStatus s, String location) => guard(s, Uri.parse(location));

  test('signed out: only the sign-in pages; a deep link is kept for after sign-in', () {
    expect(go(SessionStatus.signedOut, '/auth/login'), isNull);
    expect(go(SessionStatus.signedOut, '/auth/register'), isNull);
    expect(go(SessionStatus.signedOut, '/home'), '/auth/login');
    expect(go(SessionStatus.signedOut, '/contributions/o1'), '/auth/login?from=%2Fcontributions%2Fo1');
  });

  test('signed in: never the sign-in pages; returns to the kept deep link', () {
    expect(go(SessionStatus.signedIn, '/auth/login'), '/home');
    expect(go(SessionStatus.signedIn, '/auth/login?from=%2Fcontributions%2Fo1'), '/contributions/o1');
    expect(go(SessionStatus.signedIn, '/ekubs/g1'), isNull);
    expect(go(SessionStatus.signedIn, '/'), '/home');
  });

  test('a kept link never leaves the app', () {
    expect(go(SessionStatus.signedIn, '/auth/login?from=https%3A%2F%2Fevil.test'), '/home');
    expect(go(SessionStatus.signedIn, '/auth/login?from=%2F%2Fevil.test'), '/home');
    expect(go(SessionStatus.signedIn, '/auth/login?from=%2Fauth%2Freset'), '/home');
  });
}
