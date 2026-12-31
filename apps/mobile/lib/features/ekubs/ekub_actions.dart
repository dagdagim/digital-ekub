import 'package:api_client/api_client.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../core/auth/device.dart';
import '../../core/net/problem.dart';
import '../../shared/errors.dart';
import '../../shared/widgets.dart';
import '../../shared/words.dart';
import '../data.dart';
import 'ekub_draft.dart' show toAmount;
import '../../shared/share.dart';
import 'sign_screen.dart';

/// The commands behind the Ekub screen's buttons. Each asks what it needs, runs, says what
/// happened and refreshes what it changed.

void _refresh(WidgetRef ref, String id) => ref
  ..invalidate(ekubProvider(id))
  ..invalidate(myEkubsProvider)
  ..invalidate(membersProvider(id))
  ..invalidate(roundsProvider(id));

String? _hash(Object? agreement) =>
    agreement is Map && agreement['hash'] is String ? agreement['hash'] as String : null;

Future<void> confirmMembership(BuildContext context, WidgetRef ref, GroupResponse g) async {
  final l = context.l10n;
  final hash = _hash(g.rules.agreement);
  if (hash == null) return;
  final yes = await confirmDialog(context, l.actionConfirm, l.confirmMembershipHint);
  if (!yes || !context.mounted) return;
  final messenger = ScaffoldMessenger.of(context);
  try {
    await ref
        .read(apiProvider)
        .ekubMembers
        .confirm(
          id: g.id,
          body: ConfirmMembershipDto(agreementHash: hash),
        );
    messenger.showSnackBar(SnackBar(content: Text(l.confirmedPlace)));
    _refresh(ref, g.id);
  } on Object catch (e) {
    // When the platform asks for signatures, confirming happens by signing.
    if (ApiProblem.from(e).code == 'SIGNATURE_REQUIRED' && context.mounted) {
      messenger.showSnackBar(SnackBar(content: Text(l.signRequired)));
      await signAgreement(context, g);
      return;
    }
    messenger.showSnackBar(SnackBar(content: Text(problemText(l, e))));
  }
}

/// Opens the signing steps; signing confirms the member's place.
Future<void> signAgreement(BuildContext context, GroupResponse g) async {
  final hash = _hash(g.rules.agreement);
  if (hash == null) return;
  await Navigator.of(context).push<bool>(
    MaterialPageRoute(
      builder: (_) => SignScreen(groupId: g.id, name: g.name, agreementHash: hash),
    ),
  );
}

Future<void> activateEkub(BuildContext context, WidgetRef ref, GroupResponse g) async {
  final l = context.l10n;
  final yes = await confirmDialog(context, l.actionActivate, l.activateHint, action: l.actionActivate);
  if (!yes || !context.mounted) return;
  final ok = await runCommand(
    context,
    () => ref.read(commandsProvider).run('Ekubs_activate', {
      'id': g.id,
      'etag': g.etag,
    }, (key) => ref.read(apiProvider).ekubs.activate(id: g.id, idempotencyKey: key)),
    done: l.activated,
  );
  if (ok) _refresh(ref, g.id);
}

Future<void> submitEkub(BuildContext context, WidgetRef ref, GroupResponse g) async {
  final l = context.l10n;
  final private = g.visibility == 'PRIVATE';
  final yes = await confirmDialog(
    context,
    private ? l.actionOpen : l.actionSubmit,
    private ? l.openHint : l.submitHint,
    action: private ? l.actionOpen : l.actionSubmit,
  );
  if (!yes || !context.mounted) return;
  final ok = await runCommand(context, () => ref.read(apiProvider).ekubs.submit(id: g.id), done: l.submitted);
  if (ok) _refresh(ref, g.id);
}

Future<void> leaveEkub(BuildContext context, WidgetRef ref, GroupResponse g) async {
  final l = context.l10n;
  final yes = await confirmDialog(context, l.actionExit, l.exitHint, danger: true, action: l.actionExit);
  if (!yes || !context.mounted) return;
  final ok = await runCommand(
    context,
    () => ref.read(commandsProvider).run('EkubMembers_exit', {
      'id': g.id,
    }, (key) => ref.read(apiProvider).ekubMembers.exit(id: g.id, idempotencyKey: key)),
    done: l.left,
  );
  if (ok) _refresh(ref, g.id);
}

Future<void> cancelEkub(BuildContext context, WidgetRef ref, GroupResponse g) async {
  final l = context.l10n;
  final reason = await askText(
    context,
    title: l.actionCancel,
    body: l.cancelHint,
    label: '${l.reason} (${l.optional})',
    optional: true,
    action: l.actionCancel,
  );
  if (reason == null || !context.mounted) return;
  final body = CancelGroupDto(reason: reason.isEmpty ? null : reason);
  final ok = await runCommand(
    context,
    () => ref.read(commandsProvider).run('Ekubs_cancel', {
      'id': g.id,
      'body': body.toJson(),
    }, (key) => ref.read(apiProvider).ekubs.cancel(id: g.id, body: body, idempotencyKey: key)),
    done: l.cancelled,
  );
  if (ok) _refresh(ref, g.id);
}

Future<void> postAnnouncement(BuildContext context, WidgetRef ref, GroupResponse g) async {
  final sent = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (_) => _Announce(g.id),
  );
  if (sent ?? false) ref.invalidate(announcementsProvider(g.id));
}

class _Announce extends ConsumerStatefulWidget {
  const _Announce(this.id);

  final String id;

  @override
  ConsumerState<_Announce> createState() => _AnnounceState();
}

class _AnnounceState extends ConsumerState<_Announce> {
  final _title = TextEditingController();
  final _body = TextEditingController();

  @override
  void dispose() {
    _title.dispose();
    _body.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final ok = _title.text.trim().isNotEmpty && _body.text.trim().isNotEmpty;
    return Padding(
      padding: EdgeInsets.fromLTRB(Space.s4, 0, Space.s4, Space.s6 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(l.actionPostAnnouncement, style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: Space.s2),
          Text(l.announceHint, style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(height: Space.s3),
          TextField(
            controller: _title,
            maxLength: 200,
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(labelText: l.announcementTitle),
          ),
          TextField(
            controller: _body,
            minLines: 3,
            maxLines: 6,
            maxLength: 5000,
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(labelText: l.announcementBody),
          ),
          FilledButton(
            onPressed: !ok
                ? null
                : () async {
                    final done = await runCommand(
                      context,
                      () => ref
                          .read(apiProvider)
                          .ekubMembers
                          .postAnnouncement(
                            id: widget.id,
                            body: AnnouncementDto(title: _title.text.trim(), body: _body.text.trim()),
                          ),
                      done: l.sent,
                    );
                    if (done && context.mounted) Navigator.of(context).pop(true);
                  },
            child: Text(l.send),
          ),
        ],
      ),
    );
  }
}

/// An invitation: a code anyone can use (up to the places left), or one for a phone number.
Future<void> inviteMembers(BuildContext context, WidgetRef ref, GroupResponse g) async {
  final created = await showModalBottomSheet<CreatedInvitationResponse>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (_) => _Invite(g),
  );
  ref.invalidate(invitationsProvider(g.id));
  final share = created?.code ?? created?.link;
  if (share == null || !context.mounted) return;
  final l = context.l10n;
  await showDialog<void>(
    context: context,
    builder: (d) => AlertDialog(
      icon: const Icon(Icons.mark_email_read_outlined),
      title: Text(l.invitationReady),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(l.invitationShare, textAlign: TextAlign.center),
          const SizedBox(height: Space.s4),
          if (created?.link != null && isTelegramShare(created?.telegramShareUrl))
            SharePanel(link: created!.link!, telegram: created.telegramShareUrl!, qrLabel: l.qrLabel)
          else
            Container(
              padding: const EdgeInsets.symmetric(horizontal: Space.s4, vertical: Space.s3),
              decoration: BoxDecoration(color: d.colors.goldSoft, borderRadius: BorderRadius.circular(Radii.md)),
              child: SelectableText(
                share,
                key: const Key('invite.code'),
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700, letterSpacing: 3),
              ),
            ),
        ],
      ),
      actions: [
        TextButton.icon(
          onPressed: () {
            Clipboard.setData(ClipboardData(text: share));
            ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.copied)));
          },
          icon: const Icon(Icons.copy, size: 18),
          label: Text(l.copy),
        ),
        FilledButton(onPressed: () => Navigator.of(d).pop(), child: Text(l.close)),
      ],
    ),
  );
}

class _Invite extends ConsumerStatefulWidget {
  const _Invite(this.g);

  final GroupResponse g;

  @override
  ConsumerState<_Invite> createState() => _InviteState();
}

class _InviteState extends ConsumerState<_Invite> {
  var _channel = 'CODE';
  final _phone = TextEditingController();
  var _busy = false;
  String? _error;

  @override
  void dispose() {
    _phone.dispose();
    super.dispose();
  }

  Future<void> _create() async {
    final l = context.l10n;
    if (_channel == 'DIRECT' && !isEthiopianMobile(_phone.text)) {
      setState(() => _error = l.invalidPhone);
      return;
    }
    final places = (widget.g.rules.maxMembers - widget.g.memberCount).toInt();
    final body = CreateInvitationDto(
      channel: _channel,
      phone: _channel == 'DIRECT' ? cleanAccountNumber(_phone.text) : null,
      maxUses: _channel == 'DIRECT' ? 1 : (places < 1 ? 1 : places),
      expiresInHours: 72,
    );
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      // A fresh key per tap: each tap is meant to make a new invitation.
      final r = await ref.read(apiProvider).ekubMembers.invite(id: widget.g.id, body: body, idempotencyKey: newUuid());
      if (mounted) Navigator.of(context).pop(r);
    } on Object catch (e) {
      if (mounted) setState(() => _error = problemText(l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    return Padding(
      padding: EdgeInsets.fromLTRB(Space.s4, 0, Space.s4, Space.s6 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(l.actionInvite, style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: Space.s4),
          ChoiceCards<String>(
            value: _channel,
            options: [
              ('CODE', l.inviteCode, l.inviteCodeBody),
              ('LINK', l.inviteLink, l.inviteLinkBody),
              ('DIRECT', l.invitePhone, l.invitePhoneBody),
            ],
            onChanged: (v) => setState(() => _channel = v),
          ),
          if (_channel == 'DIRECT')
            TextField(
              controller: _phone,
              keyboardType: TextInputType.phone,
              decoration: InputDecoration(labelText: l.phoneLabel, hintText: l.phoneHint),
            ),
          if (_error != null) ...[const SizedBox(height: Space.s3), NoticeBox(text: _error!, tone: NoticeTone.bad)],
          const SizedBox(height: Space.s4),
          FilledButton(
            key: const Key('invite.create'),
            onPressed: _busy ? null : _create,
            child: Text(_busy ? l.saving : l.inviteCreate),
          ),
        ],
      ),
    );
  }
}

/// Who takes the pot when: by joining order, or chosen member by member.
Future<void> assignPositions(BuildContext context, WidgetRef ref, GroupResponse g) async {
  final l = context.l10n;
  if (g.rules.payoutAllocationMethod == 'PREDETERMINED_ROTATION') {
    final yes = await confirmDialog(context, l.actionPositions, l.positionsJoinHint, action: l.positionsJoin);
    if (!yes || !context.mounted) return;
    final ok = await runCommand(
      context,
      () => ref
          .read(apiProvider)
          .ekubs
          .positions(
            id: g.id,
            body: const PositionsDto(method: 'PREDETERMINED_ROTATION', order: 'JOIN_ORDER'),
          ),
      done: l.positionsSet,
    );
    if (ok) _refresh(ref, g.id);
    return;
  }
  final saved = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (_) => _Order(g.id),
  );
  if (saved ?? false) _refresh(ref, g.id);
}

class _Order extends ConsumerStatefulWidget {
  const _Order(this.id);

  final String id;

  @override
  ConsumerState<_Order> createState() => _OrderState();
}

class _OrderState extends ConsumerState<_Order> {
  final _chosen = <String, int>{};

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final members = ref.watch(membersProvider(widget.id));
    return Padding(
      padding: const EdgeInsets.fromLTRB(Space.s4, 0, Space.s4, Space.s6),
      child: AsyncBody(
        value: members,
        onRetry: () => ref.invalidate(membersProvider(widget.id)),
        data: (list) {
          final rounds = [for (final m in list) _chosen[m.membershipId] ?? m.position?.toInt() ?? 0];
          final twice = rounds.indexed.any((e) => e.$2 > 0 && rounds.indexOf(e.$2) != e.$1);
          final missing = rounds.contains(0);
          return Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(l.actionPositions, style: Theme.of(context).textTheme.titleLarge),
              const SizedBox(height: Space.s1),
              Text(l.orderBeforeSigning, style: Theme.of(context).textTheme.bodySmall),
              const SizedBox(height: Space.s3),
              Flexible(
                child: ListView(
                  shrinkWrap: true,
                  children: [
                    for (final (i, m) in list.indexed)
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        leading: Avatar(m.displayName, size: 36),
                        title: Text(m.displayName),
                        trailing: DropdownButton<int>(
                          value: rounds[i] == 0 ? null : rounds[i],
                          hint: Text(l.choose),
                          items: [
                            for (var n = 1; n <= list.length; n++)
                              DropdownMenuItem(value: n, child: Text(l.roundNumber('$n'))),
                          ],
                          onChanged: (v) => setState(() => _chosen[m.membershipId] = v ?? 0),
                        ),
                      ),
                  ],
                ),
              ),
              if (twice) NoticeBox(text: l.positionsTwice, tone: NoticeTone.warn),
              const SizedBox(height: Space.s3),
              FilledButton(
                onPressed: twice || missing
                    ? null
                    : () async {
                        final ok = await runCommand(
                          context,
                          () => ref
                              .read(apiProvider)
                              .ekubs
                              .positions(
                                id: widget.id,
                                body: PositionsDto(
                                  assignments: [
                                    for (final (i, m) in list.indexed)
                                      PositionAssignmentDto(membershipId: m.membershipId, position: rounds[i]),
                                  ],
                                ),
                              ),
                          done: l.positionsSet,
                        );
                        if (ok && context.mounted) Navigator.of(context).pop(true);
                      },
                child: Text(l.positionsSave),
              ),
            ],
          );
        },
      ),
    );
  }
}

/// A change to a running Ekub's rules; every member is asked to agree.
Future<void> proposeRuleChange(BuildContext context, WidgetRef ref, GroupResponse g) async {
  final sent = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (_) => _Propose(g),
  );
  if (sent ?? false) ref.invalidate(ruleChangesProvider(g.id));
}

class _Propose extends ConsumerStatefulWidget {
  const _Propose(this.g);

  final GroupResponse g;

  @override
  ConsumerState<_Propose> createState() => _ProposeState();
}

class _ProposeState extends ConsumerState<_Propose> {
  late final _amount = TextEditingController(
    text: widget.g.rules.contribution.amount.replaceFirst(RegExp(r'\.00$'), ''),
  );
  late final _grace = TextEditingController(text: '${widget.g.rules.gracePeriodHours}');
  late final _payoutAfter = TextEditingController(text: '${widget.g.rules.payoutOffsetDays}');
  final _reason = TextEditingController();
  var _consent = 'UNANIMOUS';
  var _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [_amount, _grace, _payoutAfter, _reason]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _send() async {
    final l = context.l10n;
    final r = widget.g.rules;
    final amount = toAmount(_amount.text);
    final grace = int.tryParse(_grace.text.trim());
    final after = int.tryParse(_payoutAfter.text.trim());
    final changes = RulesInputDto(
      contributionAmount: amount != null && amount != r.contribution.amount ? amount : null,
      gracePeriodHours: grace != null && grace != r.gracePeriodHours ? grace : null,
      payoutOffsetDays: after != null && after != r.payoutOffsetDays ? after : null,
    );
    if (changes.toJson().isEmpty) {
      setState(() => _error = l.proposeNothing);
      return;
    }
    if (_reason.text.trim().length < 5) {
      setState(() => _error = l.atLeastChars(5));
      return;
    }
    final body = ProposeRuleChangeDto(changes: changes, reason: _reason.text.trim(), consentRequirement: _consent);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(commandsProvider).run('EkubMembers_propose', {
        'id': widget.g.id,
        'body': body.toJson(),
      }, (key) => ref.read(apiProvider).ekubMembers.propose(id: widget.g.id, body: body, idempotencyKey: key));
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.proposeSent)));
      Navigator.of(context).pop(true);
    } on Object catch (e) {
      if (mounted) setState(() => _error = problemText(l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(Space.s4, 0, Space.s4, Space.s6),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(l.actionProposeRule, style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: Space.s2),
            Text(l.proposeHint, style: Theme.of(context).textTheme.bodySmall),
            const SizedBox(height: Space.s4),
            TextField(
              controller: _amount,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              decoration: InputDecoration(labelText: l.eachPays, suffixText: l.birr),
            ),
            const SizedBox(height: Space.s3),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _grace,
                    keyboardType: TextInputType.number,
                    decoration: InputDecoration(labelText: l.extraTime, suffixText: l.hoursUnit),
                  ),
                ),
                const SizedBox(width: Space.s3),
                Expanded(
                  child: TextField(
                    controller: _payoutAfter,
                    keyboardType: TextInputType.number,
                    decoration: InputDecoration(labelText: l.potAfter, suffixText: l.daysUnit),
                  ),
                ),
              ],
            ),
            const SizedBox(height: Space.s3),
            TextField(
              controller: _reason,
              maxLength: 500,
              minLines: 2,
              maxLines: 4,
              decoration: InputDecoration(labelText: l.reason),
            ),
            Text(l.whoMustAgree, style: Theme.of(context).textTheme.titleSmall),
            const SizedBox(height: Space.s2),
            ChoiceCards<String>(
              value: _consent,
              options: [('UNANIMOUS', l.consentAll, null), ('SUPERMAJORITY', l.consentMost, null)],
              onChanged: (v) => setState(() => _consent = v),
            ),
            if (_error != null) NoticeBox(text: _error!, tone: NoticeTone.bad),
            const SizedBox(height: Space.s4),
            FilledButton(onPressed: _busy ? null : _send, child: Text(_busy ? l.saving : l.proposeSend)),
          ],
        ),
      ),
    );
  }
}

Future<void> changeRole(BuildContext context, WidgetRef ref, GroupResponse g, MemberResponse m) async {
  final l = context.l10n;
  final role = m.role == 'GROUP_ADMIN' ? 'MEMBER' : 'GROUP_ADMIN';
  final ok = await runCommand(
    context,
    () => ref
        .read(apiProvider)
        .ekubMembers
        .changeRole(
          id: g.id,
          membershipId: m.membershipId,
          body: ChangeRoleDto(role: role),
        ),
    done: l.roleChanged(m.displayName, roleName(l, role)),
  );
  if (ok) ref.invalidate(membersProvider(g.id));
}

Future<void> removeMember(BuildContext context, WidgetRef ref, GroupResponse g, MemberResponse m) async {
  final l = context.l10n;
  final note = await askText(
    context,
    title: l.removeMemberTitle(m.displayName),
    body: l.removeMemberHint,
    label: l.reason,
    minLength: 5,
    action: l.removeMember,
  );
  if (note == null || !context.mounted) return;
  final body = RemoveMemberDto(reasonCode: 'ORGANIZER_DECISION', note: note);
  final ok = await runCommand(
    context,
    () => ref.read(commandsProvider).run(
      'EkubMembers_remove',
      {'id': g.id, 'membershipId': m.membershipId, 'body': body.toJson()},
      (key) => ref
          .read(apiProvider)
          .ekubMembers
          .remove(id: g.id, membershipId: m.membershipId, body: body, idempotencyKey: key),
    ),
    done: l.memberRemoved,
  );
  if (ok) _refresh(ref, g.id);
}

Future<void> decideApplication(
  BuildContext context,
  WidgetRef ref,
  String groupId,
  GroupApplicationItem r, {
  required bool approve,
}) async {
  final l = context.l10n;
  final api = ref.read(apiProvider).applications;
  if (approve) {
    final ok = await runCommand(
      context,
      () => ref.read(commandsProvider).run('Applications_approve', {
        'id': r.id,
      }, (key) => api.approve(id: r.id, idempotencyKey: key)),
      done: l.requestAccepted(r.applicant.displayName),
    );
    if (ok) {
      ref
        ..invalidate(groupApplicationsProvider(groupId))
        ..invalidate(membersProvider(groupId))
        ..invalidate(ekubProvider(groupId));
    }
    return;
  }
  final note = await askText(
    context,
    title: l.declineRequest,
    label: '${l.reason} (${l.optional})',
    optional: true,
    action: l.decline,
  );
  if (note == null || !context.mounted) return;
  final ok = await runCommand(
    context,
    () => api.reject(
      id: r.id,
      body: RejectApplicationDto(reasonCode: 'ORGANIZER_DECLINED', note: note.isEmpty ? null : note),
    ),
    done: l.requestDeclined,
  );
  if (ok) ref.invalidate(groupApplicationsProvider(groupId));
}
