import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../shared/errors.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../data.dart';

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
    return Scaffold(
      appBar: AppBar(title: Text(l.joinTitle)),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextField(
            key: const Key('join.input'),
            controller: _input,
            decoration: InputDecoration(labelText: l.invitationCode, errorText: _error),
            onSubmitted: (_) => _load(),
          ),
          OutlinedButton(onPressed: _busy ? null : _load, child: Text(l.preview)),
          if (p != null) ...[
            const SizedBox(height: 16),
            Text(p.name, style: Theme.of(context).textTheme.titleLarge),
            if (p.description != null) Text(p.description!),
            Facts([
              (l.organizedBy(p.organizer.displayName), p.referenceCode),
              (l.amountDue, formatMoney(p.rules.contribution)),
              (l.ruleFrequency, humanize(p.rules.frequency)),
              (l.payoutPerRound, formatMoney(p.payoutPerRound)),
              (l.rounds, '${p.rules.numberOfRounds}'),
              (l.ruleStart, p.rules.startDate),
              (l.capacityLeft, '${p.capacityLeft}'),
              (l.ruleMinKyc, humanize(p.rules.minKycLevel)),
            ]),
            FilledButton(key: const Key('join.accept'), onPressed: _accept, child: Text(l.acceptAndJoin)),
          ],
        ],
      ),
    );
  }
}
