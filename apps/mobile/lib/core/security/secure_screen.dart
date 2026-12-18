import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

/// Blocks screenshots and the app-switcher preview while [child] is shown (docs/10 §9: PIN and
/// payout-account screens). Android: `FLAG_SECURE` (MainActivity.kt). iOS has no equivalent
/// switch; the call is a no-op there until a native implementation is added.
class SecureScreen extends StatefulWidget {
  const SecureScreen({super.key, required this.child});

  static const channel = MethodChannel('et.digitalekub/secure_screen');

  final Widget child;

  @override
  State<SecureScreen> createState() => _SecureScreenState();
}

class _SecureScreenState extends State<SecureScreen> {
  @override
  void initState() {
    super.initState();
    _call('enable');
  }

  @override
  void dispose() {
    _call('disable');
    super.dispose();
  }

  static Future<void> _call(String method) async {
    try {
      await SecureScreen.channel.invokeMethod<void>(method);
    } on MissingPluginException {
      // iOS, tests.
    } on PlatformException {
      // Never block the screen on this.
    }
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
