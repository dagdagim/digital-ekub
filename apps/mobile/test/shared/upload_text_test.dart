import 'package:digital_ekub/l10n/app_localizations.dart';
import 'package:digital_ekub/shared/upload.dart';
import 'package:digital_ekub/shared/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  final l = lookupAppLocalizations(const Locale('en'));
  String text(String? reason) => uploadProblemText(l, UploadException(UploadFailure.rejected, reason: reason));

  test('a refused file says what to send instead, by the reason the API gives', () {
    expect(text('MALFORMED'), 'We could not read this picture. Take a new screenshot and send that.');
    expect(text('TYPE_MISMATCH'), l.uploadUnreadable);
    expect(text('HASH_MISMATCH'), 'The file did not arrive whole. Please try again.');
    expect(text('MALWARE'), l.uploadUnsafe);
    expect(text('TOO_LARGE'), l.uploadSize);
    // An API without a reason (or a new one) still gets a plain answer.
    expect(text(null), l.uploadRejected);
    expect(text('SOMETHING_NEW'), l.uploadRejected);
  });
}
