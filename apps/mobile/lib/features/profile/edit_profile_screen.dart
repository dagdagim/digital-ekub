import 'package:api_client/api_client.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../app/session.dart';
import '../../shared/errors.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../data.dart';

/// The customer's own details: the name on their ID, date of birth and address (an ID check
/// compares them with the document), their phone number, and closing the account.
class EditProfileScreen extends ConsumerWidget {
  const EditProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final me = ref.watch(meProvider);
    return ScreenGuide(
      id: 'profile-edit',
      ready: me.hasValue,
      steps: (l) => [
        GuideStep(l.guideDetailsNameTitle, l.guideDetailsNameBody, target: 'name'),
        GuideStep(l.guideDetailsPhoneTitle, l.guideDetailsPhoneBody, target: 'phone'),
        GuideStep(l.guideDetailsCloseTitle, l.guideDetailsCloseBody, target: 'close'),
      ],
      child: Scaffold(
        appBar: AppBar(title: Text(l.detailsTitle), actions: const [GuideButton()]),
        body: AsyncBody(
          value: me,
          onRetry: () => ref.invalidate(meProvider),
          data: (m) => _Form(key: ValueKey(m.etag), me: m),
        ),
      ),
    );
  }
}

class _Form extends ConsumerStatefulWidget {
  const _Form({super.key, required this.me});

  final MeResponse me;

  @override
  ConsumerState<_Form> createState() => _FormState();
}

class _FormState extends ConsumerState<_Form> {
  late final p = widget.me.profile;
  late final _given = TextEditingController(text: p?.givenName ?? '');
  late final _father = TextEditingController(text: p?.fatherName ?? '');
  late final _grandfather = TextEditingController(text: p?.grandfatherName ?? '');
  late final _display = TextEditingController(text: p?.displayName ?? '');
  late final _region = TextEditingController(text: p?.address.region ?? '');
  late final _city = TextEditingController(text: p?.address.city ?? '');
  late final _subCity = TextEditingController(text: p?.address.subCity ?? '');
  late final _woreda = TextEditingController(text: p?.address.woreda ?? '');
  late final _kebele = TextEditingController(text: p?.address.kebele ?? '');
  late String? _birth = p?.dateOfBirth;
  var _busy = false;
  var _tried = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [_given, _father, _grandfather, _display, _region, _city, _subCity, _woreda, _kebele]) {
      c.dispose();
    }
    super.dispose();
  }

  static String? _opt(TextEditingController c) => c.text.trim().isEmpty ? null : c.text.trim();

  bool _nameOk(TextEditingController c) => c.text.trim().length >= 2;

  Future<void> _save() async {
    final l = context.l10n;
    setState(() => _tried = true);
    if (!_nameOk(_given) || !_nameOk(_father)) return;
    final body = UpdateMeDto(
      givenName: _given.text.trim(),
      fatherName: _father.text.trim(),
      grandfatherName: _opt(_grandfather),
      displayName: _opt(_display),
      dateOfBirth: _birth,
      address: AddressDto(
        region: _opt(_region),
        city: _opt(_city),
        subCity: _opt(_subCity),
        woreda: _opt(_woreda),
        kebele: _opt(_kebele),
      ),
    );
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(apiProvider).users.update(body: body, ifMatch: widget.me.etag);
      ref.invalidate(meProvider);
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.saved)));
    } on Object catch (e) {
      if (mounted) setState(() => _error = problemText(l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pickBirth() async {
    final now = DateTime.now();
    final initial = DateTime.tryParse(_birth ?? '') ?? DateTime(now.year - 25, now.month, now.day);
    final picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(now.year - 100),
      lastDate: DateTime(now.year - 18, now.month, now.day),
      initialEntryMode: DatePickerEntryMode.calendarOnly,
    );
    if (picked != null) {
      setState(
        () => _birth =
            '${picked.year.toString().padLeft(4, '0')}-${picked.month.toString().padLeft(2, '0')}-${picked.day.toString().padLeft(2, '0')}',
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    final me = widget.me;
    Widget field(TextEditingController c, String label, {String? error, String? helper}) => Padding(
      padding: const EdgeInsets.only(bottom: Space.s3),
      child: TextField(
        controller: c,
        textCapitalization: TextCapitalization.words,
        onChanged: (_) => setState(() {}),
        decoration: InputDecoration(labelText: label, errorText: error, helperText: helper),
      ),
    );
    return ListView(
      padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, Space.s8),
      children: [
        GuideTarget(
          id: 'name',
          child: Panel(
            padding: const EdgeInsets.all(Space.s4),
            divided: false,
            children: [
              Text(l.detailsNameTitle, style: t.titleMedium),
              Text(l.detailsNameHint, style: t.bodySmall),
              const SizedBox(height: Space.s3),
              field(_given, l.givenName, error: _tried && !_nameOk(_given) ? l.nameNeeded : null),
              field(_father, l.fatherName, error: _tried && !_nameOk(_father) ? l.nameNeeded : null),
              field(_grandfather, '${l.grandfatherName} (${l.optional})'),
              field(_display, '${l.displayName} (${l.optional})', helper: l.displayNameHint),
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.cake_outlined),
                title: Text(l.birthDate),
                subtitle: Text(_birth == null ? l.notSet : formatDate(DateTime.parse(_birth!), locale)),
                trailing: const Icon(Icons.edit_calendar_outlined, size: 20),
                onTap: _pickBirth,
              ),
            ],
          ),
        ),
        const SizedBox(height: Space.s4),
        Panel(
          padding: const EdgeInsets.all(Space.s4),
          divided: false,
          children: [
            Text(l.addressTitle, style: t.titleMedium),
            const SizedBox(height: Space.s3),
            field(_region, l.addrRegion),
            field(_city, l.addrCity),
            field(_subCity, l.addrSubCity),
            Row(
              children: [
                Expanded(child: field(_woreda, l.addrWoreda)),
                const SizedBox(width: Space.s3),
                Expanded(child: field(_kebele, l.addrKebele)),
              ],
            ),
          ],
        ),
        if (_error != null) ...[const SizedBox(height: Space.s3), NoticeBox(text: _error!, tone: NoticeTone.bad)],
        const SizedBox(height: Space.s4),
        FilledButton(
          key: const Key('details.save'),
          onPressed: _busy ? null : _save,
          child: Text(_busy ? l.saving : l.save),
        ),
        const SizedBox(height: Space.s6),
        GuideTarget(
          id: 'phone',
          child: Panel(
            children: [
              ListRow(
                leading: const LeadIcon(Icons.phone_iphone),
                title: Text(l.phoneLabel),
                subtitle: Text(me.phoneMasked ?? ''),
                trailing: TextButton(onPressed: () => _changePhone(context), child: Text(l.change)),
              ),
            ],
          ),
        ),
        const SizedBox(height: Space.s4),
        GuideTarget(id: 'close', child: _CloseAccount(me)),
      ],
    );
  }

  Future<void> _changePhone(BuildContext context) async {
    final changed = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => const _PhoneChange(),
    );
    if (changed ?? false) ref.invalidate(meProvider);
  }
}

/// A new number gets a code by SMS; the change takes effect once the code is entered.
class _PhoneChange extends ConsumerStatefulWidget {
  const _PhoneChange();

  @override
  ConsumerState<_PhoneChange> createState() => _PhoneChangeState();
}

class _PhoneChangeState extends ConsumerState<_PhoneChange> {
  final _phone = TextEditingController();
  final _code = TextEditingController();
  PhoneChangeChallengeResponse? _challenge;
  var _busy = false;
  String? _error;

  @override
  void dispose() {
    _phone.dispose();
    _code.dispose();
    super.dispose();
  }

  Future<void> _step() async {
    final l = context.l10n;
    final api = ref.read(apiProvider).users;
    if (_challenge == null && !isEthiopianMobile(_phone.text)) {
      setState(() => _error = l.invalidPhone);
      return;
    }
    if (_challenge != null && !RegExp(r'^\d{6}$').hasMatch(_code.text.trim())) {
      setState(() => _error = l.invalidOtp);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (_challenge == null) {
        final c = await api.startPhoneChange(body: PhoneChangeDto(newPhone: _phone.text.replaceAll(' ', '')));
        setState(() => _challenge = c);
      } else {
        await api.confirmPhoneChange(
          body: PhoneChangeConfirmDto(challengeId: _challenge!.challengeId, code: _code.text.trim()),
        );
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.phoneChanged)));
        Navigator.of(context).pop(true);
      }
    } on Object catch (e) {
      if (mounted) setState(() => _error = problemText(l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final sent = _challenge != null;
    return Padding(
      padding: EdgeInsets.fromLTRB(Space.s4, 0, Space.s4, Space.s6 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(l.phoneChangeTitle, style: t.titleLarge),
          const SizedBox(height: Space.s2),
          Text(sent ? l.otpSent : l.phoneChangeHint, style: t.bodyMedium),
          const SizedBox(height: Space.s4),
          if (!sent)
            TextField(
              controller: _phone,
              autofocus: true,
              keyboardType: TextInputType.phone,
              decoration: InputDecoration(labelText: l.newPhone, hintText: l.phoneHint, errorText: _error),
            )
          else
            TextField(
              controller: _code,
              autofocus: true,
              keyboardType: TextInputType.number,
              maxLength: 6,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              style: const TextStyle(fontSize: 22, letterSpacing: 8),
              decoration: InputDecoration(labelText: l.otpLabel, errorText: _error, counterText: ''),
            ),
          const SizedBox(height: Space.s4),
          FilledButton(
            onPressed: _busy ? null : _step,
            child: Text(_busy ? l.saving : (sent ? l.verify : l.continueLabel)),
          ),
        ],
      ),
    );
  }
}

/// Closing the account: it is deleted after a waiting period, and can be kept until then.
class _CloseAccount extends ConsumerWidget {
  const _CloseAccount(this.me);

  final MeResponse me;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final c = context.colors;
    final locale = Localizations.localeOf(context).languageCode;
    final scheduled = me.deletionScheduledFor;
    return Panel(
      children: [
        if (scheduled != null)
          ListRow(
            leading: LeadIcon(Icons.schedule, tone: (c.warn, c.warnSoft)),
            title: Text(l.closeScheduled(formatDate(scheduled, locale))),
            subtitle: Text(l.closeKeepHint),
            trailing: TextButton(
              onPressed: () async {
                final ok = await runCommand(
                  context,
                  () => ref.read(apiProvider).users.cancelDeletion(),
                  done: l.closeKept,
                );
                if (ok) ref.invalidate(meProvider);
              },
              child: Text(l.closeKeep),
            ),
          )
        else
          ListRow(
            leading: LeadIcon(Icons.no_accounts_outlined, tone: (c.bad, c.badSoft)),
            title: Text(l.closeAccount, style: TextStyle(color: c.bad)),
            subtitle: Text(l.closeAccountHint),
            onTap: () async {
              final yes = await confirmDialog(
                context,
                l.closeAccount,
                l.closeAccountConfirm,
                danger: true,
                action: l.closeAccount,
              );
              if (!yes || !context.mounted) return;
              final ok = await runCommand(context, () => ref.read(apiProvider).users.requestDeletion());
              if (ok) ref.invalidate(meProvider);
            },
          ),
        if (scheduled != null)
          ListRow(
            leading: LeadIcon(Icons.logout, tone: (c.ink2, c.sunken)),
            title: Text(l.signOut),
            onTap: () => ref.read(sessionProvider.notifier).signOut(),
          ),
      ],
    );
  }
}
