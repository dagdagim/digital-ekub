import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../shared/errors.dart';
import '../../shared/widgets.dart';
import '../data.dart';
import '../discover/discover_screen.dart' show RulesPanel;
import '../ekubs/turns.dart' show TrustChip;

/// Joins an Ekub from an invitation code or link: preview the Ekub and its rules, then accept
/// the agreement exactly as shown (its hash goes with the acceptance).
class JoinScreen extends ConsumerStatefulWidget {
  const JoinScreen({super.key, this.initial});

  /// A code or link from a deep link.
  final String? initial;

  @override
  ConsumerState<JoinScreen> createState() => _JoinScreenState();
}

class _JoinScreenState extends ConsumerState<JoinScreen> {
  late final _input = TextEditingController(text: widget.initial ?? '');
  InvitationPreviewResponse? _preview;
  InvitationSecretDto? _secret;
  String? _error;
  var _busy = false;

  @override
  void dispose() {
    _input.dispose();
    super.dispose();
  }

  /// A link carries `token=`; anything else is a code.
  static InvitationSecretDto parseInvitation(String raw) {
    final text = raw.trim();
    final uri = Uri.tryParse(text);
    final token = uri?.queryParameters['token'];
    if (token != null && token.isNotEmpty) return InvitationSecretDto(token: token);
    return InvitationSecretDto(code: text.toUpperCase());
  }

  Future<void> _load() async {
    if (_input.text.trim().isEmpty) return;
    final secret = parseInvitation(_input.text);
    setState(() {
      _busy = true;
      _error = null;
      _preview = null;
    });
    try {
      final p = await ref.read(apiProvider).invitations.preview(body: secret);
      setState(() {
        _preview = p;
        _secret = secret;
      });
    } on Object catch (e) {
      if (mounted) setState(() => _error = problemText(context.l10n, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _accept() async {
    final p = _preview!;
    final agreement = p.rules.agreement;
    final hash = agreement is Map ? agreement['hash'] : null;
    if (hash is! String) return;
    final body = AcceptInvitationDto(token: _secret!.token, code: _secret!.code, agreementHash: hash);
    MembershipResponse? joined;
    final ok = await runCommand(context, () async {
      joined = await ref.read(commandsProvider).run('Invitations_accept', {
        'body': body.toJson(),
      }, (key) => ref.read(apiProvider).invitations.accept(body: body, idempotencyKey: key));
    });
    if (!ok || !mounted) return;
    ref.invalidate(myEkubsProvider);
    context.go('/ekubs/${joined?.groupId ?? p.groupId}');
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final p = _preview;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    return ScreenGuide(
      id: 'join',
      steps: (l) => [
        GuideStep(l.guideJoinCodeTitle, l.guideJoinCodeBody, target: 'code'),
        GuideStep(l.guideJoinReadTitle, l.guideJoinReadBody),
      ],
      child: Scaffold(
        appBar: AppBar(title: Text(l.joinTitle), actions: const [GuideButton()]),
        body: ListView(
          padding: const EdgeInsets.fromLTRB(Space.s4, Space.s5, Space.s4, Space.s8),
          children: [
            GuideTarget(
              id: 'code',
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: TextField(
                      key: const Key('join.input'),
                      controller: _input,
                      textCapitalization: TextCapitalization.characters,
                      autocorrect: false,
                      style: const TextStyle(fontSize: 18, letterSpacing: 2, fontWeight: FontWeight.w500),
                      decoration: InputDecoration(labelText: l.invitationCode, errorText: _error, errorMaxLines: 3),
                      onSubmitted: (_) => _load(),
                    ),
                  ),
                  const SizedBox(width: Space.s2),
                  SizedBox(
                    height: 54,
                    child: FilledButton(
                      onPressed: _busy ? null : _load,
                      child: _busy
                          ? SizedBox.square(
                              dimension: 18,
                              child: CircularProgressIndicator(strokeWidth: 2, color: c.accentInk),
                            )
                          : Text(l.preview),
                    ),
                  ),
                ],
              ),
            ),
            if (p != null) ...[
              const SizedBox(height: Space.s8),
              Text(p.referenceCode, style: t.labelSmall),
              const SizedBox(height: Space.s1),
              Semantics(header: true, child: Text(p.name, style: t.headlineSmall)),
              const SizedBox(height: Space.s1),
              Text(l.organizedBy(p.organizer.displayName), style: t.bodyMedium),
              const SizedBox(height: Space.s1),
              Row(
                children: [
                  Text(l.organizerRecord, style: t.bodySmall),
                  const SizedBox(width: Space.s2),
                  Flexible(child: TrustChip(p.organizer.trust)),
                ],
              ),
              if (p.description != null) ...[
                const SizedBox(height: Space.s3),
                Text(p.description!, style: t.bodyMedium),
              ],
              const SizedBox(height: Space.s4),
              Row(
                children: [
                  Expanded(
                    child: StatTile(
                      label: l.amountDue,
                      value: MoneyText(p.rules.contribution, size: MoneySize.lg),
                    ),
                  ),
                  const SizedBox(width: Space.s2),
                  Expanded(
                    child: StatTile(
                      label: l.payoutPerRound,
                      value: MoneyText(p.payoutPerRound, size: MoneySize.lg, color: EkubColors.sunInk),
                      highlight: true,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: Space.s4),
              Text(l.agreementTitle, style: t.titleMedium),
              const SizedBox(height: Space.s2),
              RulesPanel(p.rules),
              const SizedBox(height: Space.s2),
              Text(l.joinAgreeHint, style: t.bodySmall),
              const SizedBox(height: Space.s6),
              FilledButton(key: const Key('join.accept'), onPressed: _accept, child: Text(l.acceptAndJoin)),
            ],
          ],
        ),
      ),
    );
  }
}
