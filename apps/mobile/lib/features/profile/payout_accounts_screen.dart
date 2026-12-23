import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../core/net/problem.dart';
import '../../core/security/secure_screen.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/errors.dart';
import '../../shared/widgets.dart';
import '../data.dart';

/// Where the customer's pots go (docs/10 §9: screenshots blocked). Each account shows its
/// wallet's or bank's logo; a new one is picked by logo, then the right kind of number is asked.
class PayoutAccountsScreen extends ConsumerWidget {
  const PayoutAccountsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final accounts = ref.watch(payoutAccountsProvider);
    return SecureScreen(
      child: ScreenGuide(
        id: 'payout-accounts',
        ready: accounts.hasValue,
        steps: (l) => [
          GuideStep(l.guideAccountsListTitle, l.guideAccountsListBody, target: 'list'),
          GuideStep(l.guideAccountsAddTitle, l.guideAccountsAddBody, target: 'add'),
          GuideStep(l.guideAccountsNameTitle, l.guideAccountsNameBody),
        ],
        child: Scaffold(
          appBar: AppBar(title: Text(l.payoutAccounts), actions: const [GuideButton()]),
          floatingActionButton: GuideTarget(
            id: 'add',
            child: FloatingActionButton.extended(
              key: const Key('accounts.add'),
              onPressed: () => _add(context, ref, first: (accounts.value ?? const []).isEmpty),
              icon: const Icon(Icons.add),
              label: Text(l.accountAdd),
            ),
          ),
          body: RefreshIndicator(
            onRefresh: () async => ref.invalidate(payoutAccountsProvider),
            child: ListView(
              padding: const EdgeInsets.only(bottom: 96),
              children: [
                const OfflineBanner(),
                Padding(
                  padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, 0),
                  child: Text(l.accountsIntro, style: Theme.of(context).textTheme.bodyMedium),
                ),
                GuideTarget(
                  id: 'list',
                  child: AsyncBody(
                    value: accounts,
                    onRetry: () => ref.invalidate(payoutAccountsProvider),
                    isEmpty: (a) => a.isEmpty,
                    empty: Padding(
                      padding: const EdgeInsets.all(Space.s4),
                      child: Panel(
                        children: [
                          EmptyState(
                            icon: Icons.account_balance_wallet_outlined,
                            text: l.accountsEmpty,
                            body: l.accountsEmptyBody,
                          ),
                        ],
                      ),
                    ),
                    data: (list) => Padding(
                      padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, 0),
                      child: Panel(children: [for (final a in list) _AccountRow(a)]),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _add(BuildContext context, WidgetRef ref, {required bool first}) async {
    final me = ref.read(meProvider).value;
    final holder = [me?.profile?.givenName, me?.profile?.fatherName, me?.profile?.grandfatherName].nonNulls.join(' ');
    final added = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => AddAccountSheet(holderName: holder, first: first),
    );
    if (added ?? false) ref.invalidate(payoutAccountsProvider);
  }
}

class _AccountRow extends ConsumerWidget {
  const _AccountRow(this.a);

  final PayoutAccountResponse a;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final c = context.colors;
    final cooling = a.cooldownUntil != null && a.cooldownUntil!.isAfter(DateTime.now());
    return ListRow(
      leading: ProviderLogo(a.providerCode, size: 44),
      title: Text('${providerName(a.providerCode)} · ${a.accountIdentifierMasked}'),
      subtitle: Text(a.accountHolderName),
      below: Wrap(
        spacing: Space.s2,
        runSpacing: Space.s1,
        children: [
          if (a.isDefault) _Tag(l.accountDefault, c.goldText, c.goldSoft, Icons.star_rounded),
          _nameTag(l, c),
          if (cooling) _Tag(l.accountCooling, c.warn, c.warnSoft, Icons.hourglass_bottom),
        ],
      ),
      trailing: IconButton(
        tooltip: l.accountRemove,
        icon: Icon(Icons.delete_outline, color: c.ink3),
        onPressed: () => _remove(context, ref),
      ),
    );
  }

  /// Whether the name on the account matches the name on the customer's ID.
  Widget _nameTag(AppLocalizations l, EkubColors c) => switch (a.nameMatchStatus) {
    'MATCHED' => _Tag(l.accountNameMatched, c.good, c.goodSoft, Icons.check_rounded),
    'MISMATCHED' || 'MISMATCH' => _Tag(l.accountNameMismatch, c.bad, c.badSoft, Icons.error_outline),
    _ => _Tag(l.accountNameChecking, c.ink2, c.sunken, Icons.schedule),
  };

  Future<void> _remove(BuildContext context, WidgetRef ref) async {
    final l = context.l10n;
    final yes = await confirmDialog(context, l.accountRemove, l.accountRemoveHint, danger: true);
    if (!yes || !context.mounted) return;
    final ok = await runCommand(
      context,
      () => ref.read(apiProvider).payoutAccounts.remove(id: a.id),
      done: l.accountRemoved,
    );
    if (ok) ref.invalidate(payoutAccountsProvider);
  }
}

class _Tag extends StatelessWidget {
  const _Tag(this.text, this.fg, this.bg, this.icon);

  final String text;
  final Color fg, bg;
  final IconData icon;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: Space.s2, vertical: 2),
    decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(99)),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 13, color: fg),
        const SizedBox(width: 4),
        Text(
          text,
          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: fg),
        ),
      ],
    ),
  );
}

/// Adds a payout account: the wallet or bank by its logo, then its number and the name on it.
class AddAccountSheet extends ConsumerStatefulWidget {
  const AddAccountSheet({super.key, required this.holderName, required this.first});

  final String holderName;

  /// The first account always receives the pots, so there is nothing to ask.
  final bool first;

  @override
  ConsumerState<AddAccountSheet> createState() => _AddAccountSheetState();
}

class _AddAccountSheetState extends ConsumerState<AddAccountSheet> {
  var _provider = '';
  final _number = TextEditingController();
  late final _holder = TextEditingController(text: widget.holderName);
  var _makeDefault = true;
  var _busy = false;
  var _tried = false;
  String? _error;

  @override
  void dispose() {
    _number.dispose();
    _holder.dispose();
    super.dispose();
  }

  String? _problemText(AppLocalizations l, AccountProblem? p) => switch (p) {
    null => null,
    AccountProblem.provider => l.accountPickProvider,
    AccountProblem.cbeAccountForWallet => l.accountCbeForWallet,
    AccountProblem.phoneForBank => l.accountPhoneForBank,
    AccountProblem.bankNumber => l.accountBankNumber,
    AccountProblem.walletPhone => l.accountWalletPhone,
    AccountProblem.holder => l.accountHolderInvalid,
  };

  Future<void> _save() async {
    final check = checkAccount(provider: _provider, number: _number.text, holder: _holder.text);
    setState(() {
      _tried = true;
      _error = null;
    });
    if (check.provider != null || check.number != null || check.holder != null) return;
    final body = AddPayoutAccountDto(
      providerCode: _provider,
      accountIdentifier: cleanAccountNumber(_number.text),
      accountHolderName: _holder.text.trim(),
      makeDefault: widget.first || _makeDefault,
    );
    setState(() => _busy = true);
    try {
      await ref.read(commandsProvider).run('PayoutAccounts_add', {
        'body': body.toJson(),
      }, (key) => ref.read(apiProvider).payoutAccounts.add(body: body, idempotencyKey: key));
      if (mounted) Navigator.of(context).pop(true);
    } on Object catch (e) {
      if (!mounted) return;
      final l = context.l10n;
      setState(() => _error = ApiProblem.from(e).code == 'CONFLICT' ? l.accountDuplicate : problemText(l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final bank = isBankCode(_provider);
    final check = checkAccount(provider: _provider, number: _number.text, holder: _holder.text);
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(Space.s4, 0, Space.s4, Space.s6),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(l.accountAdd, style: t.titleLarge),
            const SizedBox(height: Space.s4),
            for (final (title, wallets) in [(l.accountWallets, false), (l.accountBanks, true)]) ...[
              Text(title, style: t.titleSmall),
              const SizedBox(height: Space.s2),
              GridView.count(
                crossAxisCount: 3,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                mainAxisSpacing: Space.s2,
                crossAxisSpacing: Space.s2,
                childAspectRatio: 0.95,
                children: [
                  for (final p in payProviders.where((p) => p.isBank == wallets))
                    ProviderTile(
                      provider: p,
                      selected: _provider == p.code,
                      onTap: () => setState(() {
                        // A phone number typed for a wallet is not an account number, and the reverse.
                        if (p.isBank != bank) _number.clear();
                        _provider = p.code;
                        _error = null;
                      }),
                    ),
                ],
              ),
              const SizedBox(height: Space.s4),
            ],
            if (_tried && check.provider != null)
              Text(_problemText(l, check.provider)!, style: t.bodySmall?.copyWith(color: context.colors.bad)),
            if (_provider.isNotEmpty) ...[
              TextField(
                key: const Key('accounts.number'),
                controller: _number,
                keyboardType: TextInputType.phone,
                autocorrect: false,
                onChanged: (_) => setState(() => _error = null),
                style: const TextStyle(fontFeatures: [FontFeature.tabularFigures()], letterSpacing: 0.5),
                decoration: InputDecoration(
                  labelText: bank ? l.accountNumberLabel : l.accountWalletLabel,
                  hintText: bank ? '1000 1234 56789' : '0911 234 567',
                  prefixIcon: Padding(
                    padding: const EdgeInsets.all(Space.s2),
                    child: ProviderLogo(_provider, size: 30),
                  ),
                  errorText: _tried ? _problemText(l, check.number) : null,
                  errorMaxLines: 3,
                ),
              ),
              const SizedBox(height: Space.s3),
              TextField(
                key: const Key('accounts.holder'),
                controller: _holder,
                textCapitalization: TextCapitalization.words,
                onChanged: (_) => setState(() {}),
                decoration: InputDecoration(
                  labelText: l.accountHolderLabel,
                  helperText: l.accountHolderHint,
                  errorText: _tried ? _problemText(l, check.holder) : null,
                ),
              ),
              if (!widget.first)
                CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  value: _makeDefault,
                  onChanged: (v) => setState(() => _makeDefault = v ?? true),
                  title: Text(l.accountMakeDefault),
                  controlAffinity: ListTileControlAffinity.leading,
                ),
            ],
            if (_error != null) ...[const SizedBox(height: Space.s3), NoticeBox(text: _error!, tone: NoticeTone.bad)],
            const SizedBox(height: Space.s4),
            FilledButton(
              key: const Key('accounts.save'),
              onPressed: _busy ? null : _save,
              child: Text(_busy ? l.saving : l.accountSave),
            ),
          ],
        ),
      ),
    );
  }
}

/// A wallet or bank to choose, by its logo and name.
class ProviderTile extends StatelessWidget {
  const ProviderTile({super.key, required this.provider, required this.selected, required this.onTap});

  final PayProvider provider;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Semantics(
      button: true,
      selected: selected,
      label: provider.name,
      child: Material(
        color: selected ? c.goldSoft : c.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(Radii.md),
          side: BorderSide(color: selected ? c.gold : c.line, width: selected ? 2 : 1),
        ),
        child: InkWell(
          key: Key('provider.${provider.code}'),
          borderRadius: BorderRadius.circular(Radii.md),
          onTap: onTap,
          child: ExcludeSemantics(
            child: Padding(
              padding: const EdgeInsets.all(Space.s2),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Stack(
                    clipBehavior: Clip.none,
                    children: [
                      ProviderLogo(provider.code, size: 44),
                      if (selected)
                        Positioned(right: -6, top: -6, child: Icon(Icons.check_circle, size: 18, color: c.ink)),
                    ],
                  ),
                  const SizedBox(height: Space.s2),
                  Text(
                    provider.name,
                    textAlign: TextAlign.center,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 12, height: 1.2, fontWeight: FontWeight.w500),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
