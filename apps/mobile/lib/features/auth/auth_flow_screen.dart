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
  late var _locale = ref.read(localeProvider)?.languageCode ?? 'am';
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
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final steps = widget.mode == AuthMode.login ? 0 : 3;
    final stepIndex = switch (_step) {
      _Step.start => 1,
      _Step.otp => 2,
      _ => 3,
    };
    return SecureScreen(
      child: ScreenGuide(
        id: 'auth-${widget.mode.name}',
        steps: (l) => switch (widget.mode) {
          AuthMode.login => [
            GuideStep(l.guideLoginTitle, l.guideLoginBody, target: 'form'),
            GuideStep(l.guideLoginNewPhoneTitle, l.guideLoginNewPhoneBody),
            GuideStep(l.guideLoginForgotTitle, l.guideLoginForgotBody),
          ],
          AuthMode.register => [
            GuideStep(l.guideRegisterTitle, l.guideRegisterBody, target: 'form'),
            GuideStep(l.guideRegisterPinTitle, l.guideRegisterPinBody),
          ],
          AuthMode.reset => [GuideStep(l.guideResetTitle, l.guideResetBody, target: 'form')],
        },
        child: Scaffold(
          body: SafeArea(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(Space.s6, Space.s8, Space.s6, Space.s6),
              children: [
                Row(
                  children: [
                    const BrandMark(size: 32),
                    const SizedBox(width: Space.s3),
                    Expanded(child: Text(l.appTitle, style: t.titleMedium)),
                    const GuideButton(),
                  ],
                ),
                const SizedBox(height: Space.s10),
                if (steps > 0 && _step != _Step.done) ...[
                  Text('$stepIndex / $steps', style: t.labelSmall),
                  const SizedBox(height: Space.s2),
                  Row(
                    children: [
                      for (var i = 1; i <= steps; i++) ...[
                        if (i > 1) const SizedBox(width: Space.s1),
                        Expanded(
                          child: Container(
                            height: 3,
                            decoration: BoxDecoration(
                              color: i <= stepIndex ? c.accent : c.line,
                              borderRadius: BorderRadius.circular(2),
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                  const SizedBox(height: Space.s5),
                ],
                Semantics(header: true, child: Text(title, style: t.headlineMedium)),
                const SizedBox(height: Space.s6),
                GuideTarget(
                  id: 'form',
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      for (final f in _fields(l))
                        Padding(
                          padding: const EdgeInsets.only(bottom: Space.s4),
                          child: f,
                        ),
                    ],
                  ),
                ),
                if (_error != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: Space.s4),
                    child: Semantics(
                      liveRegion: true,
                      child: NoticeBox(text: _error!, tone: NoticeTone.bad),
                    ),
                  ),
                const SizedBox(height: Space.s2),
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
                        ? SizedBox.square(
                            dimension: 20,
                            child: CircularProgressIndicator(strokeWidth: 2, color: c.accentInk),
                          )
                        : Text(switch (_step) {
                            _Step.start => widget.mode == AuthMode.login ? l.signIn : l.continueLabel,
                            _Step.otp => l.verify,
                            _ => l.savePin,
                          }),
                  ),
                const SizedBox(height: Space.s6),
                Divider(color: c.line),
                const SizedBox(height: Space.s2),
                Wrap(alignment: WrapAlignment.center, spacing: Space.s2, children: _links(l)),
              ],
            ),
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
            DropdownMenuItem(value: 'om', child: Text('Afaan Oromoo')),
          ],
          onChanged: (v) => setState(() => _locale = v ?? 'am'),
        ),
    ],
    _Step.otp => [
      NoticeBox(text: widget.mode == AuthMode.login ? l.newDeviceOtp : l.otpSent, icon: Icons.sms_outlined),
      TextField(
        key: const Key('auth.code'),
        controller: _code,
        keyboardType: TextInputType.number,
        autofillHints: const [AutofillHints.oneTimeCode],
        maxLength: 6,
        inputFormatters: [FilteringTextInputFormatter.digitsOnly],
        style: const TextStyle(fontSize: 22, letterSpacing: 8, fontFeatures: [FontFeature.tabularFigures()]),
        decoration: InputDecoration(labelText: l.otpLabel, errorText: _fieldErrors['code'], counterText: ''),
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
          controlAffinity: ListTileControlAffinity.leading,
          subtitle: _fieldErrors['terms'] == null
              ? null
              : Text(_fieldErrors['terms']!, style: TextStyle(color: context.colors.bad)),
        ),
    ],
    _Step.done => [NoticeBox(text: l.pinChanged, tone: NoticeTone.good)],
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
    decoration: InputDecoration(labelText: label, errorText: _fieldErrors[field], counterText: ''),
  );

  List<Widget> _links(AppLocalizations l) => [
    if (widget.mode != AuthMode.login) TextButton(onPressed: () => context.go('/auth/login'), child: Text(l.signIn)),
    if (widget.mode != AuthMode.register)
      TextButton(onPressed: () => context.go('/auth/register'), child: Text(l.createAccount)),
    if (widget.mode != AuthMode.reset) TextButton(onPressed: () => context.go('/auth/reset'), child: Text(l.forgotPin)),
  ];
}
