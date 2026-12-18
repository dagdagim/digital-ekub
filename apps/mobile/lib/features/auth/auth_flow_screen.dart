import 'package:api_client/api_client.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../app/session.dart';
import '../../core/phone.dart';
import '../../core/security/secure_screen.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/errors.dart';
import '../../shared/widgets.dart';

enum AuthMode { login, register, reset }

enum _Step { start, otp, pin, done }

/// Sign-in (phone + PIN; a new phone also confirms an SMS code), registration (phone → SMS
/// code → PIN) and PIN reset (phone → SMS code → new PIN), docs/10 §2.
class AuthFlowScreen extends ConsumerStatefulWidget {
  const AuthFlowScreen({super.key, required this.mode});

  final AuthMode mode;

  @override
  ConsumerState<AuthFlowScreen> createState() => _AuthFlowScreenState();
}

class _AuthFlowScreenState extends ConsumerState<AuthFlowScreen> {
  final _phone = TextEditingController();
  final _pin = TextEditingController();
  final _confirm = TextEditingController();
  final _code = TextEditingController();
  var _step = _Step.start;
  var _locale = 'am';
  var _acceptTerms = false;
  var _busy = false;
  String? _phoneE164;
  String? _challengeId;
  String? _continuation;
  String? _error;
  final Map<String, String> _fieldErrors = {};

  @override
  void initState() {
    super.initState();
    final reason = ref.read(sessionProvider.notifier).endedReason;
    if (widget.mode == AuthMode.login && reason != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) setState(() => _error = context.l10n.sessionEnded);
      });
    }
  }

  @override
  void dispose() {
    for (final c in [_phone, _pin, _confirm, _code]) {
      c.dispose();
    }
    super.dispose();
  }

  EkubApi get _api => ref.read(apiProvider);

  Future<void> _run(Future<void> Function() action) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await action();
    } on Object catch (e) {
      if (mounted) setState(() => _error = problemText(context.l10n, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  bool _validateStart() {
    final l = context.l10n;
    _fieldErrors.clear();
    _phoneE164 = normalisePhone(_phone.text);
    if (_phoneE164 == null) _fieldErrors['phone'] = l.invalidPhone;
    if (widget.mode == AuthMode.login && !isPin(_pin.text)) _fieldErrors['pin'] = l.invalidPin;
    setState(() {});
    return _fieldErrors.isEmpty;
  }

  Future<void> _start() async {
    if (!_validateStart()) return;
    final device = ref.read(deviceProvider).toDto();
    await _run(() async {
      switch (widget.mode) {
        case AuthMode.login:
          final r = await _api.auth.login(
            body: LoginDto(phone: _phoneE164!, pin: _pin.text, device: device),
          );
          _pin.clear();
          if (r.authResponse != null) return _signedIn(r.authResponse!.tokens);
          _challengeId = r.loginChallengeResponse!.challengeId;
        case AuthMode.register:
          final c = await _api.auth.register(
            body: RegisterDto(phone: _phoneE164!, locale: _locale, device: device),
          );
          _challengeId = c.challengeId;
        case AuthMode.reset:
          final c = await _api.auth.pinResetStart(body: PinResetStartDto(phone: _phoneE164!));
          _challengeId = c.challengeId;
      }
      setState(() => _step = _Step.otp);
    });
  }

  Future<void> _verify() async {
    if (!RegExp(r'^\d{6}$').hasMatch(_code.text)) {
      setState(() => _fieldErrors['code'] = context.l10n.invalidOtp);
      return;
    }
    await _run(() async {
      final c = await _api.auth.verifyOtp(
        body: VerifyOtpDto(challengeId: _challengeId!, code: _code.text),
      );
      _code.clear();
      if (c.purpose == 'LOGIN_NEW_DEVICE') {
        final auth = await _api.auth.deviceVerified(body: ContinuationDto(continuationToken: c.continuationToken));
        return _signedIn(auth.tokens);
      }
      _continuation = c.continuationToken;
      setState(() => _step = _Step.pin);
    });
  }

  Future<void> _finish() async {
    final l = context.l10n;
    _fieldErrors.clear();
    if (!isPin(_pin.text)) _fieldErrors['pin'] = l.invalidPin;
    if (_confirm.text != _pin.text) _fieldErrors['confirm'] = l.pinsDiffer;
    if (widget.mode == AuthMode.register && !_acceptTerms) _fieldErrors['terms'] = l.mustAcceptTerms;
    setState(() {});
    if (_fieldErrors.isNotEmpty) return;
    final env = ref.read(envProvider);
    await _run(() async {
      if (widget.mode == AuthMode.register) {
        final auth = await _api.auth.completeRegistration(
          body: CompleteRegistrationDto(
            continuationToken: _continuation!,
            pin: _pin.text,
            acceptedTermsVersion: env.termsVersion,
            acceptedPrivacyVersion: env.privacyVersion,
          ),
        );
        return _signedIn(auth.tokens);
      }
      await _api.auth.pinResetComplete(
        body: PinResetCompleteDto(continuationToken: _continuation!, newPin: _pin.text),
      );
      _pin.clear();
      _confirm.clear();
      setState(() => _step = _Step.done);
    });
  }

  Future<void> _signedIn(TokensResponse tokens) async {
    _pin.clear();
    _confirm.clear();
    await ref.read(sessionProvider.notifier).signedIn(tokens);
    // The router moves to the home screen when the session changes.
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final title = switch (widget.mode) {
      AuthMode.login => l.signIn,
      AuthMode.register => l.createAccount,
      AuthMode.reset => l.resetPin,
    };
    return SecureScreen(
      child: Scaffold(
        appBar: AppBar(title: Text(l.appTitle)),
        body: SafeArea(
          child: ListView(
            padding: const EdgeInsets.all(24),
            children: [
              Text(title, style: Theme.of(context).textTheme.headlineSmall),
              const SizedBox(height: 16),
              ..._fields(l),
              if (_error != null)
                Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
                ),
              const SizedBox(height: 16),
              if (_step != _Step.done)
                FilledButton(
                  key: const Key('auth.submit'),
                  onPressed: _busy
                      ? null
                      : switch (_step) {
                          _Step.start => _start,
                          _Step.otp => _verify,
                          _ => _finish,
                        },
                  child: _busy
                      ? const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2))
                      : Text(switch (_step) {
                          _Step.start => widget.mode == AuthMode.login ? l.signIn : l.continueLabel,
                          _Step.otp => l.verify,
                          _ => l.savePin,
                        }),
                ),
              const SizedBox(height: 16),
              ..._links(l),
            ],
          ),
        ),
      ),
    );
  }

  List<Widget> _fields(AppLocalizations l) => switch (_step) {
    _Step.start => [
      TextField(
        key: const Key('auth.phone'),
        controller: _phone,
        keyboardType: TextInputType.phone,
        autofillHints: const [AutofillHints.telephoneNumber],
        decoration: InputDecoration(labelText: l.phoneLabel, hintText: l.phoneHint, errorText: _fieldErrors['phone']),
      ),
      if (widget.mode == AuthMode.login) _pinField(_pin, l.pinLabel, 'pin', const Key('auth.pin')),
      if (widget.mode == AuthMode.register)
        DropdownButtonFormField<String>(
          initialValue: _locale,
          decoration: InputDecoration(labelText: l.language),
          items: const [
            DropdownMenuItem(value: 'am', child: Text('አማርኛ')),
            DropdownMenuItem(value: 'en', child: Text('English')),
          ],
          onChanged: (v) => setState(() => _locale = v ?? 'am'),
        ),
    ],
    _Step.otp => [
      Text(widget.mode == AuthMode.login ? l.newDeviceOtp : l.otpSent),
      TextField(
        key: const Key('auth.code'),
        controller: _code,
        keyboardType: TextInputType.number,
        autofillHints: const [AutofillHints.oneTimeCode],
        maxLength: 6,
        inputFormatters: [FilteringTextInputFormatter.digitsOnly],
        decoration: InputDecoration(labelText: l.otpLabel, errorText: _fieldErrors['code']),
      ),
    ],
    _Step.pin => [
      _pinField(_pin, l.newPinLabel, 'pin', const Key('auth.newPin')),
      _pinField(_confirm, l.confirmPinLabel, 'confirm', const Key('auth.confirmPin')),
      if (widget.mode == AuthMode.register)
        CheckboxListTile(
          key: const Key('auth.terms'),
          contentPadding: EdgeInsets.zero,
          value: _acceptTerms,
          onChanged: (v) => setState(() => _acceptTerms = v ?? false),
          title: Text(l.acceptTerms),
          subtitle: _fieldErrors['terms'] == null ? null : Text(_fieldErrors['terms']!),
        ),
    ],
    _Step.done => [Text(l.pinChanged)],
  };

  Widget _pinField(TextEditingController c, String label, String field, Key key) => TextField(
    key: key,
    controller: c,
    obscureText: true,
    keyboardType: TextInputType.number,
    maxLength: 6,
    enableSuggestions: false,
    autocorrect: false,
    inputFormatters: [FilteringTextInputFormatter.digitsOnly],
    decoration: InputDecoration(labelText: label, errorText: _fieldErrors[field]),
  );

  List<Widget> _links(AppLocalizations l) => [
    if (widget.mode != AuthMode.login) TextButton(onPressed: () => context.go('/auth/login'), child: Text(l.signIn)),
    if (widget.mode != AuthMode.register)
      TextButton(onPressed: () => context.go('/auth/register'), child: Text(l.createAccount)),
    if (widget.mode != AuthMode.reset) TextButton(onPressed: () => context.go('/auth/reset'), child: Text(l.forgotPin)),
  ];
}
