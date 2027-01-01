import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_tts/flutter_tts.dart';

/// Says a short line aloud with the phone's own text-to-speech.
abstract interface class Speaker {
  /// Says [text] in [languageCode] when the phone has a voice for it, otherwise [english].
  Future<void> say(String text, {required String english, required String languageCode});
}

class DeviceSpeaker implements Speaker {
  FlutterTts? _tts;

  @override
  Future<void> say(String text, {required String english, required String languageCode}) async {
    try {
      final tts = _tts ??= FlutterTts();
      final own = switch (languageCode) {
        'am' => 'am-ET',
        'om' => 'om-ET',
        _ => 'en-US',
      };
      final hasOwn = own == 'en-US' || await tts.isLanguageAvailable(own) == true;
      await tts.setLanguage(hasOwn ? own : 'en-US');
      await tts.setSpeechRate(0.45);
      await tts.stop();
      await tts.speak(hasOwn ? text : english);
    } on Object catch (_) {
      // No speech engine (or none installed): the words are on the screen anyway.
    }
  }
}

final speakerProvider = Provider<Speaker>((ref) => DeviceSpeaker());
