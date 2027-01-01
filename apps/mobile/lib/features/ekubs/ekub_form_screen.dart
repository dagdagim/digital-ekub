import 'package:api_client/api_client.dart';
import 'package:dio/dio.dart' show Options;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../core/net/problem.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/cadence.dart';
import '../../shared/errors.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../../shared/words.dart';
import '../data.dart';
import 'ekub_draft.dart';

/// Creates an Ekub, or edits one ([id]) before its first round. Questions most people need come
/// first; the rest have good answers already and sit under "More settings".
class EkubFormScreen extends ConsumerWidget {
  const EkubFormScreen({super.key, this.id});

  final String? id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final edit = id != null;
    final group = edit ? ref.watch(ekubProvider(id!)) : null;
    return ScreenGuide(
      id: edit ? 'ekub-edit' : 'ekub-new',
      ready: group?.hasValue ?? true,
      steps: (l) => [
        GuideStep(l.guideFormPotTitle, l.guideFormPotBody, target: 'pot'),
        GuideStep(l.guideFormBasicsTitle, l.guideFormBasicsBody, target: 'basics'),
        GuideStep(l.guideFormMoreTitle, l.guideFormMoreBody, target: 'more'),
        GuideStep(l.guideFormAgreementTitle, l.guideFormAgreementBody, target: 'agreement'),
      ],
      child: Scaffold(
        appBar: AppBar(title: Text(edit ? l.ekubEditTitle : l.ekubNewTitle), actions: const [GuideButton()]),
        body: group == null
            ? const _Form()
            : AsyncBody(
                value: group,
                onRetry: () => ref.invalidate(ekubProvider(id!)),
                data: (g) => _Form(group: g),
              ),
      ),
    );
  }
}

class _Form extends ConsumerStatefulWidget {
  const _Form({this.group});

  final GroupResponse? group;

  @override
  ConsumerState<_Form> createState() => _FormState();
}

class _FormState extends ConsumerState<_Form> {
  late final Draft d = widget.group == null ? Draft() : Draft.fromGroup(widget.group!);
  late final _agreement = TextEditingController(text: d.agreement);
  late bool _ownText = widget.group != null;
  var _tried = false;
  var _busy = false;
  var _more = false;
  String? _problem;
  final _apiErrors = <DraftField, String>{};

  bool get _edit => widget.group != null;

  /// A new Ekub, or a changed collector: the plan or agreement check applies (unchanged → nothing).
  bool get _collectorChanged => !_edit || d.savedCollector != d.collector;

  /// Members pay the organiser or each winner without a paid plan: the API would refuse it.
  bool _needsPlan(MeResponse? me) =>
      d.operatingMode == 'TRACKING' &&
      d.collector != 'COMPANY' &&
      _collectorChanged &&
      me != null &&
      !me.capabilities.paidPlan;

  /// Members pay the organiser or each winner, and a round's pot (each payment × members) is more
  /// than the plan allows: the API would refuse it.
  bool _overPot(MeResponse? me) {
    final limit = me?.capabilities.maxPotPerRound;
    final pot = outlook(d).pot;
    return d.operatingMode == 'TRACKING' &&
        d.collector != 'COMPANY' &&
        limit != null &&
        pot != null &&
        _santim(pot.amount) > _santim(limit);
  }

  static BigInt _santim(String amount) {
    final parts = amount.split('.');
    final cents = (parts.length > 1 ? parts[1] : '').padRight(2, '0').substring(0, 2);
    return BigInt.parse(parts[0]) * BigInt.from(100) + BigInt.parse(cents);
  }

  /// Digital Ekub's account chosen, and its current terms not accepted yet.
  bool get _needsTerms =>
      d.operatingMode == 'TRACKING' &&
      d.collector == 'COMPANY' &&
      _collectorChanged &&
      ref.read(organizerAgreementProvider).value?.accepted != true;

  /// Rules can change until the first round; after that only the name and description.
  bool get _rulesOpen => widget.group == null || widget.group!.allowedActions.contains('EDIT_RULES');

  @override
  void initState() {
    super.initState();
    d.locale = d.agreement.isEmpty
        ? _language(WidgetsBinding.instance.platformDispatcher.locale.languageCode)
        : d.locale;
  }

  static String _language(String code) => const {'am', 'om'}.contains(code) ? code : 'en';

  bool _languageFromApp = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // A new agreement starts in the language the app is set to.
    if (!_languageFromApp && widget.group == null && d.agreement.isEmpty) {
      d.locale = _language(Localizations.localeOf(context).languageCode);
    }
    _languageFromApp = true;
  }

  @override
  void dispose() {
    _agreement.dispose();
    super.dispose();
  }

  void _set(void Function() change) {
    setState(() {
      change();
      _apiErrors.clear();
      if (!_ownText) {
        d.agreement = agreementText(d);
        _agreement.text = d.agreement;
      }
    });
  }

  /// The field has a schedule that can't work (and no message from the server instead).
  bool _scheduleIssue(DraftField f) => _apiErrors[f] == null && check(d).any((p) => p.field == f && p.issue != null);

  String? _err(AppLocalizations l, DraftField f) {
    if (_apiErrors[f] != null) return _apiErrors[f];
    // A schedule that can't work shows as soon as the numbers clash; the rest after Save.
    final p = check(d).where((p) => p.field == f && (_tried || p.issue != null)).firstOrNull;
    if (p == null) return null;
    if (p.issue != null) {
      return switch (p.issue!) {
        ScheduleIssue.afterMidnight => l.errAfterMidnight,
        ScheduleIssue.payoutNextDay => l.errPayoutNextDay,
        ScheduleIssue.payoutTooLate => l.errPayoutTooLate,
        ScheduleIssue.graceTooLong => l.errGraceTooLong,
      };
    }
    return switch (f) {
      DraftField.name => l.errName,
      DraftField.goalName => l.errGoalName,
      DraftField.goalAmount => l.errAmount,
      DraftField.amount => l.errAmount,
      DraftField.members => l.errMembers,
      DraftField.startDate => l.errStartDate,
      DraftField.payByTime => l.errTime,
      DraftField.payWithinDays => p.max == 0 ? l.errDailySameDay : l.errDaysRange('${p.max}'),
      DraftField.graceHours => l.errRange('0', '168'),
      DraftField.payoutAfterDays => l.errRange('0', '14'),
      DraftField.payTo => l.errPayTo,
      DraftField.defaultAfterDays => l.errRange('1', '90'),
      DraftField.lateFeeAmount => l.errAmount,
      DraftField.lateFeePercent => l.errPercent,
      DraftField.minAge => l.errMinAge,
      DraftField.agreement => l.errAgreement,
      DraftField.collector => l.errPublicCompany,
    };
  }

  Future<void> _save() async {
    final l = context.l10n;
    setState(() {
      _tried = true;
      _problem = null;
      _apiErrors.clear();
    });
    final problems = check(d);
    if (problems.isNotEmpty) {
      // Problems in the folded settings would otherwise stay hidden.
      const folded = {
        DraftField.payWithinDays,
        DraftField.graceHours,
        DraftField.payoutAfterDays,
        DraftField.defaultAfterDays,
        DraftField.lateFeeAmount,
        DraftField.lateFeePercent,
        DraftField.minAge,
      };
      if (problems.any((p) => folded.contains(p.field))) setState(() => _more = true);
      setState(() => _problem = l.errCheckFields);
      return;
    }
    if (_overPot(ref.read(meProvider).value)) {
      setState(() => _problem = context.l10n.potOverFix);
      return;
    }
    if (_needsPlan(ref.read(meProvider).value)) {
      setState(() => _problem = l.needsPlanBody);
      return;
    }
    if (_needsTerms) {
      setState(() => _problem = l.errTermsFirst);
      return;
    }
    setState(() => _busy = true);
    final api = ref.read(apiProvider).ekubs;
    try {
      if (_edit) {
        final g = widget.group!;
        final body = UpdateGroupDto(
          name: d.name.trim(),
          description: d.description.trim().isEmpty ? null : d.description.trim(),
          rules: _rulesOpen ? toRules(d, create: false) : null,
          goal: toGoal(d),
        );
        if (removesGoal(d)) {
          // The client leaves nulls out; removing the goal needs an explicit null.
          await ref
              .read(apiStackProvider)
              .dio
              .patch<Object?>(
                '/api/v1/ekubs/${Uri.encodeComponent(g.id)}',
                data: {...body.toJson(), 'goal': null},
                options: Options(headers: {'If-Match': g.etag}),
              );
        } else {
          await api.update(id: g.id, body: body, ifMatch: g.etag);
        }
        ref
          ..invalidate(ekubProvider(g.id))
          ..invalidate(myEkubsProvider);
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.saved)));
          context.pop();
        }
      } else {
        final body = CreateGroupDto(
          name: d.name.trim(),
          description: d.description.trim().isEmpty ? null : d.description.trim(),
          visibility: d.visibility,
          operatingMode: d.operatingMode,
          rules: toRules(d, create: true),
          goal: toGoal(d),
        );
        final g = await ref.read(commandsProvider).run('Ekubs_create', {
          'body': body.toJson(),
        }, (key) => api.create(body: body, idempotencyKey: key));
        ref.invalidate(myEkubsProvider);
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.ekubCreated)));
          context.pushReplacement('/ekubs/${g.id}');
        }
      }
    } on Object catch (e) {
      final p = ApiProblem.from(e);
      if (!mounted) return;
      setState(() {
        for (final entry in p.fields.entries) {
          final f = apiField[entry.key];
          if (f != null) {
            _apiErrors[f] = switch (entry.value) {
              'PLAN_LIMIT' => l.errPlanLimit,
              'POT_OVER_PLAN' => l.errPotOverPlan,
              'MUST_BE_FUTURE' => l.errStartDate,
              'OUT_OF_RANGE' || 'TOO_HIGH' => l.errOutOfRange,
              _ => l.errCheckThis,
            };
          }
        }
        _problem = problemText(l, e);
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final locale = Localizations.localeOf(context).languageCode;
    final sum = outlook(d);
    String day(String? ymd) => ymd == null ? '…' : formatDate(DateTime.parse(ymd), locale);
    Widget text(
      DraftField? f,
      String label,
      String value,
      void Function(String) onChanged, {
      String? hint,
      String? suffix,
      TextInputType? keyboard,
      int lines = 1,
      int? maxLength,
      bool enabled = true,
    }) => Padding(
      padding: const EdgeInsets.only(bottom: Space.s3),
      child: TextFormField(
        key: f == null ? null : Key('ekubForm.${f.name}'),
        initialValue: value,
        enabled: enabled,
        keyboardType: keyboard,
        maxLines: lines,
        minLines: 1,
        maxLength: maxLength,
        onChanged: (v) => _set(() => onChanged(v)),
        decoration: InputDecoration(
          labelText: label,
          helperText: hint,
          helperMaxLines: 2,
          suffixText: suffix,
          // A schedule message is written under the whole row (see note()); the field is marked.
          errorText: f == null || _scheduleIssue(f) ? null : _err(l, f),
          error: f != null && _scheduleIssue(f) ? const SizedBox.shrink() : null,
          errorMaxLines: 2,
          counterText: '',
        ),
      ),
    );
    // The schedule message for a pair of half-width fields, across the full width.
    Widget note(List<DraftField> fields) {
      final f = fields.where(_scheduleIssue).firstOrNull;
      if (f == null) return const SizedBox.shrink();
      return Padding(
        padding: const EdgeInsets.only(bottom: Space.s3),
        child: Text(
          _err(l, f)!,
          key: const Key('ekubForm.scheduleNote'),
          style: t.bodySmall?.copyWith(color: Theme.of(context).colorScheme.error),
        ),
      );
    }

    final rules = _rulesOpen;
    final me = ref.watch(meProvider).value;
    final companyOffered = (me?.capabilities.companyEkubs ?? false) || d.savedCollector == 'COMPANY';
    final collectOffered = me?.capabilities.collectedEkubs ?? false;
    final publicOpen = (me?.capabilities.companyEkubs ?? false) || d.visibility == 'PUBLIC';
    final public = d.visibility == 'PUBLIC';
    return ListView(
      padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, Space.s12),
      children: [
        GuideTarget(
          id: 'pot',
          child: SunPanel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(l.payoutPerRound, style: t.titleSmall?.copyWith(color: EkubColors.sunInk)),
                const SizedBox(height: Space.s1),
                FittedBox(
                  fit: BoxFit.scaleDown,
                  alignment: Alignment.centerLeft,
                  child: sum.pot == null
                      ? Text('? ${l.birr}', style: t.headlineMedium?.copyWith(color: EkubColors.sunInk))
                      : MoneyText(sum.pot!, size: MoneySize.xl, color: EkubColors.sunInk),
                ),
                if (sum.members != null && sum.members! >= 2 && sum.members! <= 60) ...[
                  const SizedBox(height: Space.s3),
                  RoundTrack(total: sum.members!, done: 0, label: l.trackRounds('${sum.members}')),
                ],
                const SizedBox(height: Space.s3),
                Text(
                  '${l.firstPaymentDue}: ${sum.firstDeadline == null ? '…' : '${day(sum.firstDeadline)}, ${d.payByTime}'}\n'
                  '${l.lastRoundStarts}: ${day(sum.lastRound)}',
                  style: t.bodySmall?.copyWith(color: EkubColors.sunInk),
                ),
                if (d.paymentsPerRound > 1) ...[
                  const SizedBox(height: Space.s2),
                  Text(
                    potCycle(l, d.frequency, d.paymentsPerRound),
                    style: t.bodySmall?.copyWith(color: EkubColors.sunInk, fontWeight: FontWeight.w700),
                  ),
                ],
              ],
            ),
          ),
        ),
        const SizedBox(height: Space.s5),
        GuideTarget(
          id: 'basics',
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(l.formBasics, style: t.titleMedium),
              const SizedBox(height: Space.s3),
              text(DraftField.name, l.ekubName, d.name, (v) => d.name = v, hint: l.ekubNameHint, maxLength: 120),
              text(
                null,
                '${l.ekubPurpose} (${l.optional})',
                d.description,
                (v) => d.description = v,
                lines: 3,
                maxLength: 2000,
              ),
              _GoalFields(
                open: d.goalName.isNotEmpty || d.goalAmount.isNotEmpty,
                children: [
                  text(
                    DraftField.goalName,
                    l.goalWhat,
                    d.goalName,
                    (v) => d.goalName = v,
                    hint: l.goalWhatHint,
                    maxLength: 120,
                  ),
                  text(
                    DraftField.goalAmount,
                    l.goalTarget,
                    d.goalAmount,
                    (v) => d.goalAmount = v,
                    suffix: l.birr,
                    keyboard: const TextInputType.numberWithOptions(decimal: true),
                  ),
                ],
              ),
              if (!_edit) ...[
                Text(l.whoCanFind, style: t.titleSmall),
                const SizedBox(height: Space.s2),
                ChoiceCards<String>(
                  value: d.visibility,
                  options: [
                    ('PRIVATE', l.visPrivate, l.visPrivateBody),
                    ('PUBLIC', l.visPublic, publicOpen ? l.visPublicCompanyBody : l.visPublicLocked),
                  ],
                  disabled: publicOpen ? const {} : const {'PUBLIC'},
                  // A public Ekub pays Digital Ekub's account only.
                  onChanged: (v) => _set(() {
                    d.visibility = v;
                    if (v == 'PUBLIC') d.collector = 'COMPANY';
                    if (v == 'PRIVATE' && d.collector == 'COMPANY' && !companyOffered) d.collector = 'RECIPIENT_DIRECT';
                  }),
                ),
              ],
              const SizedBox(height: Space.s3),
              Text(l.formMoney, style: t.titleMedium),
              const SizedBox(height: Space.s3),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: text(
                      DraftField.amount,
                      l.eachPays,
                      d.amount,
                      (v) => d.amount = v,
                      suffix: l.birr,
                      keyboard: const TextInputType.numberWithOptions(decimal: true),
                      enabled: rules,
                    ),
                  ),
                  const SizedBox(width: Space.s3),
                  Expanded(
                    child: text(
                      DraftField.members,
                      l.memberCount,
                      d.members,
                      (v) => d.members = v,
                      hint: l.memberCountHint,
                      keyboard: TextInputType.number,
                      enabled: rules,
                    ),
                  ),
                ],
              ),
              Text(l.ruleFrequency, style: t.titleSmall),
              const SizedBox(height: Space.s2),
              Wrap(
                spacing: Space.s2,
                runSpacing: Space.s2,
                children: [
                  for (final f in const ['DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY'])
                    ChoiceChip(
                      label: Text(frequencyName(l, f)),
                      selected: d.frequency == f,
                      onSelected: rules ? (_) => _set(() => d.setFrequency(f)) : null,
                    ),
                ],
              ),
              const SizedBox(height: Space.s3),
              DropdownButtonFormField<int>(
                key: const Key('ekubForm.paymentsPerRound'),
                initialValue: d.paymentsPerRound.clamp(1, 12),
                decoration: InputDecoration(labelText: l.potGoesOut),
                items: [
                  for (var k = 1; k <= 12; k++)
                    DropdownMenuItem(value: k, child: Text(potEveryLabel(l, d.frequency, k))),
                ],
                onChanged: rules ? (v) => _set(() => d.paymentsPerRound = v ?? 1) : null,
              ),
              const SizedBox(height: Space.s1),
              Text(
                potCycle(l, d.frequency, d.paymentsPerRound),
                key: const Key('ekubForm.potCycle'),
                style: t.bodySmall?.copyWith(color: c.ink2),
              ),
              const SizedBox(height: Space.s3),
              Row(
                children: [
                  Expanded(
                    child: _PickerField(
                      label: l.firstRoundStarts,
                      value: day(d.startDate),
                      icon: Icons.event_outlined,
                      error: _err(l, DraftField.startDate),
                      onTap: !rules
                          ? null
                          : () async {
                              final now = DateTime.now();
                              final picked = await showDatePicker(
                                context: context,
                                initialDate: DateTime.tryParse(d.startDate) ?? now.add(const Duration(days: 14)),
                                firstDate: now.add(const Duration(days: 1)),
                                lastDate: now.add(const Duration(days: 365)),
                              );
                              if (picked != null) {
                                _set(
                                  () => d.startDate =
                                      '${picked.year}-${picked.month.toString().padLeft(2, '0')}-${picked.day.toString().padLeft(2, '0')}',
                                );
                              }
                            },
                    ),
                  ),
                  const SizedBox(width: Space.s3),
                  Expanded(
                    child: _PickerField(
                      label: l.payBefore,
                      value: d.payByTime,
                      icon: Icons.schedule,
                      error: _err(l, DraftField.payByTime),
                      onTap: !rules
                          ? null
                          : () async {
                              final parts = d.payByTime.split(':');
                              final picked = await showTimePicker(
                                context: context,
                                initialTime: TimeOfDay(
                                  hour: int.tryParse(parts.first) ?? 18,
                                  minute: int.tryParse(parts.last) ?? 0,
                                ),
                              );
                              if (picked != null) {
                                _set(
                                  () => d.payByTime =
                                      '${picked.hour.toString().padLeft(2, '0')}:${picked.minute.toString().padLeft(2, '0')}',
                                );
                              }
                            },
                    ),
                  ),
                ],
              ),
              const SizedBox(height: Space.s3),
              if (d.operatingMode == 'TRACKING') ...[
                Text(l.whoCollects, style: t.titleSmall),
                const SizedBox(height: Space.s2),
                ChoiceCards<String>(
                  value: d.collector,
                  options: [
                    if (!public) ('RECIPIENT_DIRECT', l.collectTurn, l.collectTurnBody),
                    if (!public) ('ORGANIZER', l.collectOrganizer, l.collectOrganizerBody),
                    if (companyOffered || public) ('COMPANY', l.collectCompanyShort, l.collectCompanyNoPlan),
                  ],
                  onChanged: (v) => rules && !public ? _set(() => d.collector = v) : null,
                ),
                if (public) ...[
                  const SizedBox(height: Space.s1),
                  NoticeBox(
                    key: const Key('ekub.publicPaysCompany'),
                    tone: NoticeTone.info,
                    icon: Icons.account_balance_outlined,
                    title: l.collectCompanyShort,
                    text: l.publicPaysCompany,
                  ),
                ],
                if (_err(l, DraftField.collector) case final e?) ...[
                  const SizedBox(height: Space.s1),
                  Text(e, style: t.bodySmall?.copyWith(color: Theme.of(context).colorScheme.error)),
                ],
                if (_overPot(me)) ...[
                  const SizedBox(height: Space.s1),
                  NoticeBox(
                    key: const Key('ekub.potOver'),
                    tone: NoticeTone.warn,
                    icon: Icons.workspace_premium_outlined,
                    title: l.potOverTitle,
                    text: l.potOverBody(
                      formatMoney(outlook(d).pot!, locale),
                      formatMoney(MoneyResponse(amount: me!.capabilities.maxPotPerRound!, currency: 'ETB'), locale),
                    ),
                  ),
                  const SizedBox(height: Space.s2),
                  OutlinedButton(
                    onPressed: () async {
                      await context.push('/subscription');
                      ref.invalidate(meProvider);
                    },
                    child: Text(l.seeBiggerPlans),
                  ),
                ],
                if (_needsPlan(me)) ...[
                  const SizedBox(height: Space.s1),
                  NoticeBox(
                    tone: NoticeTone.warn,
                    icon: Icons.workspace_premium_outlined,
                    title: l.needsPlanTitle,
                    text: companyOffered ? '${l.needsPlanBody} ${l.needsPlanOrCompany}' : l.needsPlanBody,
                  ),
                  const SizedBox(height: Space.s2),
                  OutlinedButton(
                    onPressed: () async {
                      await context.push('/subscription');
                      ref.invalidate(meProvider);
                    },
                    child: Text(l.seePlans),
                  ),
                ],
                if (d.collector == 'COMPANY' && _collectorChanged) ...[
                  const SizedBox(height: Space.s1),
                  const _OrganizerTerms(),
                ],
                if (d.collector == 'ORGANIZER') ...[
                  const SizedBox(height: Space.s3),
                  _PayToPicker(
                    draft: d,
                    error: _err(l, DraftField.payTo),
                    onChanged: (id) => rules ? _set(() => d.payToAccountId = id) : null,
                  ),
                ],
              ],
            ],
          ),
        ),
        const SizedBox(height: Space.s2),
        GuideTarget(
          id: 'more',
          child: Card(
            child: ExpansionTile(
              key: ValueKey(_more),
              initiallyExpanded: _more,
              onExpansionChanged: (open) => _more = open,
              shape: const Border(),
              title: Text(l.formMore, style: t.titleSmall),
              subtitle: Text(l.formMoreHint, style: t.bodySmall),
              childrenPadding: const EdgeInsets.fromLTRB(Space.s4, 0, Space.s4, Space.s4),
              expandedCrossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: text(
                        DraftField.payWithinDays,
                        l.daysToPay,
                        d.payWithinDays,
                        (v) => d.payWithinDays = v,
                        suffix: l.daysUnit,
                        keyboard: TextInputType.number,
                        enabled: rules,
                      ),
                    ),
                    const SizedBox(width: Space.s3),
                    Expanded(
                      child: text(
                        DraftField.graceHours,
                        l.extraTime,
                        d.graceHours,
                        (v) => d.graceHours = v,
                        suffix: l.hoursUnit,
                        keyboard: TextInputType.number,
                        enabled: rules,
                      ),
                    ),
                  ],
                ),
                note(const [DraftField.payWithinDays, DraftField.graceHours]),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: text(
                        DraftField.payoutAfterDays,
                        l.potAfter,
                        d.payoutAfterDays,
                        (v) => d.payoutAfterDays = v,
                        suffix: l.daysUnit,
                        keyboard: TextInputType.number,
                        enabled: rules,
                      ),
                    ),
                    const SizedBox(width: Space.s3),
                    Expanded(
                      child: text(
                        DraftField.defaultAfterDays,
                        l.unpaidAfter,
                        d.defaultAfterDays,
                        (v) => d.defaultAfterDays = v,
                        suffix: l.daysUnit,
                        keyboard: TextInputType.number,
                        enabled: rules,
                      ),
                    ),
                  ],
                ),
                note(const [DraftField.payoutAfterDays, DraftField.defaultAfterDays]),
                Text(l.rulePayoutOrder, style: t.titleSmall),
                const SizedBox(height: Space.s2),
                ChoiceCards<String>(
                  value: d.order,
                  options: [
                    ('PREDETERMINED_ROTATION', l.orderJoin, l.orderJoinBody),
                    ('ORGANIZER_MANAGED', l.orderMine, l.orderMineBody),
                    ('MEMBER_AGREED', l.orderAgreed, l.orderAgreedBody),
                    ('RANDOM_DRAW', l.orderDraw, l.orderDrawBody),
                  ],
                  onChanged: (v) => rules ? _set(() => d.order = v) : null,
                ),
                Text(l.ifUnpaid, style: t.titleSmall),
                const SizedBox(height: Space.s2),
                ChoiceCards<String>(
                  value: d.shortfall,
                  options: [
                    ('BLOCK_UNTIL_SETTLED', l.shortWait, l.shortWaitBody),
                    ('PAY_PRO_RATA_WITH_CONSENT', l.shortPart, l.shortPartBody),
                    ('ORGANIZER_GUARANTEE', l.shortCover, l.shortCoverBody),
                  ],
                  onChanged: (v) => rules ? _set(() => d.shortfall = v) : null,
                ),
                Text(l.lateFee, style: t.titleSmall),
                const SizedBox(height: Space.s2),
                SegmentedButton<String>(
                  showSelectedIcon: false,
                  segments: [
                    ButtonSegment(value: 'NONE', label: Text(l.feeNone)),
                    ButtonSegment(value: 'FIXED', label: Text(l.feeFixed)),
                    ButtonSegment(value: 'BASIS_POINTS', label: Text(l.feePercent)),
                  ],
                  selected: {d.lateFee},
                  onSelectionChanged: rules ? (s) => _set(() => d.lateFee = s.first) : null,
                ),
                const SizedBox(height: Space.s3),
                if (d.lateFee == 'FIXED')
                  text(
                    DraftField.lateFeeAmount,
                    l.feeAmount,
                    d.lateFeeAmount,
                    (v) => d.lateFeeAmount = v,
                    suffix: l.birr,
                    keyboard: const TextInputType.numberWithOptions(decimal: true),
                  ),
                if (d.lateFee == 'BASIS_POINTS')
                  text(
                    DraftField.lateFeePercent,
                    l.feeAmount,
                    d.lateFeePercent,
                    (v) => d.lateFeePercent = v,
                    suffix: '%',
                    keyboard: const TextInputType.numberWithOptions(decimal: true),
                  ),
                Text(l.ruleMinKyc, style: t.titleSmall),
                const SizedBox(height: Space.s2),
                SegmentedButton<String>(
                  showSelectedIcon: false,
                  segments: [
                    ButtonSegment(value: 'L1_BASIC', label: Text(l.levelBasic)),
                    ButtonSegment(value: 'L2_VERIFIED', label: Text(l.levelFull)),
                  ],
                  selected: {d.minKyc},
                  onSelectionChanged: rules ? (s) => _set(() => d.minKyc = s.first) : null,
                ),
                const SizedBox(height: Space.s3),
                if (!_edit)
                  text(
                    DraftField.minAge,
                    l.minAge,
                    d.minAge,
                    (v) => d.minAge = v,
                    suffix: l.yearsUnit,
                    keyboard: TextInputType.number,
                  ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  value: d.approveEach,
                  onChanged: rules ? (v) => _set(() => d.approveEach = v) : null,
                  title: Text(l.approveEach),
                ),
                if (!_edit) ...[
                  Text(l.whatAppDoes, style: t.titleSmall),
                  const SizedBox(height: Space.s2),
                  ChoiceCards<String>(
                    value: d.operatingMode,
                    options: [
                      ('TRACKING', l.modeTracking, l.modeTrackingBody),
                      ('PROVIDER_COLLECTED', l.modeCollect, collectOffered ? l.modeCollectBody : l.comingSoon),
                    ],
                    // Collecting members' money is offered only once it is switched on.
                    disabled: collectOffered ? const {} : const {'PROVIDER_COLLECTED'},
                    onChanged: (v) => _set(() => d.operatingMode = v),
                  ),
                ],
              ],
            ),
          ),
        ),
        const SizedBox(height: Space.s5),
        GuideTarget(
          id: 'agreement',
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(child: Text(l.agreementTitle, style: t.titleMedium)),
                  SegmentedButton<String>(
                    showSelectedIcon: false,
                    style: const ButtonStyle(visualDensity: VisualDensity.compact),
                    segments: const [
                      ButtonSegment(value: 'am', label: Text('አማ')),
                      ButtonSegment(value: 'om', label: Text('OM')),
                      ButtonSegment(value: 'en', label: Text('EN')),
                    ],
                    selected: {d.locale},
                    onSelectionChanged: rules
                        ? (s) => _set(() {
                            d.locale = s.first;
                            _ownText = false;
                          })
                        : null,
                  ),
                ],
              ),
              const SizedBox(height: Space.s2),
              TextField(
                controller: _agreement,
                enabled: rules,
                minLines: 5,
                maxLines: 12,
                onChanged: (v) {
                  _ownText = true;
                  setState(() => d.agreement = v);
                },
                decoration: InputDecoration(
                  hintText: l.agreementEmpty,
                  helperText: _ownText ? l.agreementOwn : l.agreementAuto,
                  helperMaxLines: 2,
                  errorText: _err(l, DraftField.agreement),
                  errorMaxLines: 2,
                  alignLabelWithHint: true,
                ),
              ),
              if (_ownText && rules)
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton.icon(
                    onPressed: () => _set(() => _ownText = false),
                    icon: const Icon(Icons.refresh, size: 18),
                    label: Text(l.agreementRewrite),
                  ),
                ),
            ],
          ),
        ),
        if (!rules) ...[const SizedBox(height: Space.s3), NoticeBox(text: l.rulesLocked)],
        if (_problem != null) ...[
          const SizedBox(height: Space.s4),
          NoticeBox(title: l.couldNotSave, text: _problem!, tone: NoticeTone.bad),
        ],
        const SizedBox(height: Space.s5),
        FilledButton(
          key: const Key('ekubForm.save'),
          onPressed: _busy ? null : _save,
          child: Text(_busy ? l.saving : (_edit ? l.save : l.ekubCreate)),
        ),
        if (!_edit)
          Padding(
            padding: const EdgeInsets.only(top: Space.s2),
            child: Text(
              l.ekubCreateHint,
              style: t.bodySmall?.copyWith(color: c.ink3),
              textAlign: TextAlign.center,
            ),
          ),
      ],
    );
  }
}

class _PickerField extends StatelessWidget {
  const _PickerField({required this.label, required this.value, required this.icon, this.error, this.onTap});

  final String label, value;
  final IconData icon;
  final String? error;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => InkWell(
    onTap: onTap,
    borderRadius: BorderRadius.circular(Radii.md),
    child: InputDecorator(
      isEmpty: false,
      decoration: InputDecoration(
        labelText: label,
        errorText: error,
        errorMaxLines: 2,
        enabled: onTap != null,
        suffixIcon: Icon(icon, size: 20),
      ),
      child: Text(value),
    ),
  );
}

/// When the organiser collects, the receiving account members pay into: one of the organiser's
/// own active payout accounts, never a number typed here.
class _PayToPicker extends ConsumerWidget {
  const _PayToPicker({required this.draft, required this.onChanged, this.error});

  final Draft draft;
  final ValueChanged<String> onChanged;
  final String? error;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    return Column(
      key: const Key('ekubForm.payTo'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(l.payToTitle, style: t.titleSmall),
        const SizedBox(height: Space.s1),
        Text(
          draft.currentPayTo != null && draft.payToAccountId == null ? l.payToNow(draft.currentPayTo!) : l.payToHint,
          style: t.bodySmall,
        ),
        const SizedBox(height: Space.s2),
        AsyncBody(
          value: ref.watch(payoutAccountsProvider),
          onRetry: () => ref.invalidate(payoutAccountsProvider),
          data: (accounts) {
            final ready = accounts.where((a) => a.status == 'ACTIVE').toList();
            if (ready.isEmpty) {
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  NoticeBox(text: l.payToNone, tone: NoticeTone.warn),
                  const SizedBox(height: Space.s2),
                  OutlinedButton(
                    onPressed: () async {
                      await context.push('/payout-accounts');
                      ref.invalidate(payoutAccountsProvider);
                    },
                    child: Text(l.payToAdd),
                  ),
                ],
              );
            }
            return ChoiceCards<String?>(
              value: draft.payToAccountId,
              options: [
                for (final a in ready)
                  (a.id, '${providerName(a.providerCode)} · ${a.accountIdentifierMasked}', a.accountHolderName),
              ],
              onChanged: (id) {
                if (id != null) onChanged(id);
              },
            );
          },
        ),
        if (error != null) ...[
          const SizedBox(height: Space.s1),
          Text(
            error!,
            style: t.bodySmall?.copyWith(color: c.bad, fontWeight: FontWeight.w500),
          ),
        ],
      ],
    );
  }
}

/// "Saving for something?": the goal answers, folded away until asked for.
class _GoalFields extends StatelessWidget {
  const _GoalFields({required this.open, required this.children});

  final bool open;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    return Padding(
      padding: const EdgeInsets.only(bottom: Space.s3),
      child: ExpansionTile(
        key: const Key('ekubForm.goal'),
        initiallyExpanded: open,
        tilePadding: EdgeInsets.zero,
        childrenPadding: EdgeInsets.zero,
        leading: const GlyphIcon(Glyph.goal, size: 22),
        title: Text(l.goalAsk),
        subtitle: Text(l.goalAskHint),
        children: children,
      ),
    );
  }
}

/// The written terms for running an Ekub through Digital Ekub's account: the commission first, on
/// the pot's yellow, then every clause in the reader's language, then one button to accept.
class _OrganizerTerms extends ConsumerStatefulWidget {
  const _OrganizerTerms();

  @override
  ConsumerState<_OrganizerTerms> createState() => _OrganizerTermsState();
}

class _OrganizerTermsState extends ConsumerState<_OrganizerTerms> {
  var _busy = false;
  String? _problem;

  Future<void> _accept(OrganizerAgreementResponse a, String locale) async {
    setState(() {
      _busy = true;
      _problem = null;
    });
    try {
      await ref
          .read(apiProvider)
          .organizerAgreement
          .accept(
            body: AcceptOrganizerAgreementDto(textHash: a.textHash, locale: locale),
          );
    } on Object catch (e) {
      if (mounted) setState(() => _problem = problemText(context.l10n, e));
    } finally {
      // Accepted, or the terms changed meanwhile: either way show what holds now.
      ref.invalidate(organizerAgreementProvider);
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final locale = switch (Localizations.localeOf(context).languageCode) {
      'am' => 'am',
      'om' => 'om',
      _ => 'en',
    };
    return AsyncBody(
      value: ref.watch(organizerAgreementProvider),
      onRetry: () => ref.invalidate(organizerAgreementProvider),
      data: (a) {
        final text = switch (locale) {
          'am' => a.text.am,
          'om' => a.text.om,
          _ => a.text.en,
        };
        final rate = _commission(a, l.birr);
        const mark = '\u{E000}';
        final sentence = rate == null ? null : l.termsRate(mark).split(mark);
        return Container(
          padding: const EdgeInsets.all(Space.s4),
          decoration: BoxDecoration(
            color: c.surface,
            borderRadius: BorderRadius.circular(Radii.md),
            border: Border.all(color: c.line),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (sentence == null)
                Text(l.termsNoRate, style: t.titleMedium)
              else
                Text.rich(
                  TextSpan(
                    style: t.titleMedium,
                    children: [
                      TextSpan(text: sentence.first),
                      TextSpan(
                        text: '\u00A0$rate\u00A0',
                        style: t.titleLarge?.copyWith(
                          backgroundColor: c.gold,
                          color: EkubColors.sunInk,
                          fontWeight: FontWeight.w700,
                          fontFeatures: const [FontFeature.tabularFigures()],
                        ),
                      ),
                      TextSpan(text: sentence.skip(1).join()),
                    ],
                  ),
                ),
              const SizedBox(height: Space.s3),
              Text(text.title, style: t.titleSmall),
              const SizedBox(height: Space.s2),
              for (final (i, clause) in text.clauses.indexed)
                Padding(
                  padding: const EdgeInsets.only(bottom: Space.s2),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      SizedBox(
                        width: 22,
                        child: Text('${i + 1}.', style: t.bodyMedium?.copyWith(color: c.ink3)),
                      ),
                      Expanded(
                        child: Text(clause, style: t.bodyMedium?.copyWith(color: c.ink2)),
                      ),
                    ],
                  ),
                ),
              const SizedBox(height: Space.s1),
              if (a.accepted)
                Row(
                  children: [
                    Icon(Icons.check_circle_outline, size: 18, color: c.good),
                    const SizedBox(width: Space.s2),
                    Expanded(
                      child: Text(
                        l.termsAcceptedOn(formatDate(a.acceptedAt!, locale)),
                        style: t.bodyMedium?.copyWith(color: c.good, fontWeight: FontWeight.w600),
                      ),
                    ),
                  ],
                )
              else ...[
                if (a.changedSinceLastAcceptance) ...[
                  NoticeBox(text: l.termsChanged, tone: NoticeTone.warn),
                  const SizedBox(height: Space.s2),
                ],
                if (_problem != null) ...[
                  NoticeBox(text: _problem!, tone: NoticeTone.bad),
                  const SizedBox(height: Space.s2),
                ],
                FilledButton(
                  key: const Key('ekubForm.acceptTerms'),
                  onPressed: _busy ? null : () => _accept(a, locale),
                  child: Text(_busy ? l.saving : l.termsAccept),
                ),
              ],
            ],
          ),
        );
      },
    );
  }
}

/// "2.5%", or "2.5% + 10 birr"; null when Digital Ekub takes nothing.
String? _commission(OrganizerAgreementResponse a, String birr) {
  final bps = a.basisPoints.toInt();
  final pct = bps > 0 ? '${(bps / 100).toStringAsFixed(2).replaceFirst(RegExp(r'\.?0+$'), '')}%' : null;
  final fixedValue = double.tryParse(a.fixedAmount ?? '') ?? 0;
  final fixed = fixedValue > 0 ? '${a.fixedAmount!.replaceFirst(RegExp(r'\.00$'), '')} $birr' : null;
  if (pct != null && fixed != null) return '$pct + $fixed';
  return pct ?? fixed;
}
