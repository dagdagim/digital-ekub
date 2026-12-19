import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/security/secure_screen.dart';
import '../../shared/errors.dart';
import '../../shared/widgets.dart';

/// The PIN prompt for step-up (docs/10 §2). [verify] calls the API; a wrong PIN shows the API's
/// message and lets the customer try again. Returns whether the PIN was verified.
Future<bool> showStepUpDialog(BuildContext context, Future<void> Function(String pin) verify) async {
  final ok = await showDialog<bool>(
    context: context,
    barrierDismissible: false,
    builder: (_) => _StepUpDialog(verify: verify),
  );
  return ok ?? false;
}

class _StepUpDialog extends StatefulWidget {
  const _StepUpDialog({required this.verify});

  final Future<void> Function(String pin) verify;

  @override
  State<_StepUpDialog> createState() => _StepUpDialogState();
}

class _StepUpDialogState extends State<_StepUpDialog> {
  final _pin = TextEditingController();
  var _busy = false;
  String? _error;

  @override
  void dispose() {
    _pin.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final l = context.l10n;
    if (!RegExp(r'^\d{6}$').hasMatch(_pin.text)) {
      setState(() => _error = l.invalidPin);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.verify(_pin.text);
      if (mounted) Navigator.of(context).pop(true);
    } on Object catch (e) {
      _pin.clear();
      if (mounted) setState(() => _error = problemText(l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    return SecureScreen(
      child: AlertDialog(
        icon: Icon(Icons.lock_outline, color: context.colors.accent),
        title: Text(l.stepUpTitle),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(l.stepUpHint),
            const SizedBox(height: Space.s4),
            TextField(
              key: const Key('stepUp.pin'),
              controller: _pin,
              autofocus: true,
              obscureText: true,
              keyboardType: TextInputType.number,
              maxLength: 6,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              decoration: InputDecoration(labelText: l.pinLabel, errorText: _error, counterText: ''),
              onSubmitted: (_) => _submit(),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: _busy ? null : () => Navigator.of(context).pop(false), child: Text(l.cancel)),
          FilledButton(key: const Key('stepUp.confirm'), onPressed: _busy ? null : _submit, child: Text(l.confirm)),
        ],
      ),
    );
  }
}
