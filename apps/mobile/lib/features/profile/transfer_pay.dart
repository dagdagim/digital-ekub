import 'package:api_client/api_client.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../core/net/problem.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/errors.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import 'verification_screen.dart' show PhotoSlot;

// Paying Digital Ekub by bank or wallet transfer (plans and featured listings): where to send
// the money, then "I sent it" with the transaction ID or a screenshot. Staff check it against
// the statement. The same steps as the website (apps/web/src/components/PayByTransfer.tsx).

final companyAccountsProvider = FutureProvider.autoDispose<List<ReceivingAccountResponse>>(
  (ref) async => (await sessionApi(ref).manualPayments.companyAccounts()).data,
);

final myTransfersProvider = FutureProvider.autoDispose<List<ManualPaymentResponse>>(
  (ref) async => (await sessionApi(ref).manualPayments.mine()).data,
);

/// Transaction IDs as banks print them: without spaces.
String cleanReference(String ref) => ref.trim().replaceAll(RegExp(r'\s+'), '');

String transferProblemText(AppLocalizations l, Object e) => switch (ApiProblem.from(e).code) {
  'PROOF_REQUIRED' => l.transferProofRequired,
  'AMOUNT_MISMATCH' => l.transferAmountMismatch,
  'TRANSACTION_ID_ALREADY_USED' => l.transferIdUsed,
  'SCREENSHOT_ALREADY_USED' => l.transferShotUsed,
  'PAYMENT_ALREADY_IN_PROGRESS' => l.transferAlreadyChecking,
  _ => problemText(l, e),
};

String transferStatusText(AppLocalizations l, String status) => switch (status) {
  'APPROVED' => l.transferReceived,
  'REJECTED' => l.transferNotAccepted,
  _ => l.transferChecking,
};

/// Opens the "pay by transfer" sheet; true once the transfer was reported.
Future<bool> payByTransfer(
  BuildContext context, {
  required String purpose,
  required String targetId,
  required MoneyResponse amount,
  List<ReceivingAccountResponse>? accounts,
}) async {
  final sent = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (_) => PayByTransferSheet(purpose: purpose, targetId: targetId, amount: amount, accounts: accounts),
  );
  return sent == true;
}

class PayByTransferSheet extends ConsumerStatefulWidget {
  const PayByTransferSheet({
    super.key,
    required this.purpose,
    required this.targetId,
    required this.amount,
    this.accounts,
  });

  /// SUBSCRIPTION_INVOICE or FEATURED_LISTING.
  final String purpose;
  final String targetId;
  final MoneyResponse amount;

  /// The accounts the API returned with the request; fetched when null.
  final List<ReceivingAccountResponse>? accounts;

  @override
  ConsumerState<PayByTransferSheet> createState() => _PayByTransferSheetState();
}

class _PayByTransferSheetState extends ConsumerState<PayByTransferSheet> {
  String? _account;
  final _reference = TextEditingController();
  String? _fileId;
  DateTime _paidAt = DateTime.now();
  bool _busy = false;
  bool _sent = false;
  String? _error;

  @override
  void dispose() {
    _reference.dispose();
    super.dispose();
  }

  bool get _proof => cleanReference(_reference.text).length >= 4 || _fileId != null;

  Future<void> _when() async {
    final now = DateTime.now();
    final day = await showDatePicker(
      context: context,
      initialDate: _paidAt,
      firstDate: now.subtract(const Duration(days: 60)),
      lastDate: now,
    );
    if (day == null || !mounted) return;
    final time = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(_paidAt));
    if (!mounted) return;
    final picked = DateTime(day.year, day.month, day.day, time?.hour ?? _paidAt.hour, time?.minute ?? _paidAt.minute);
    setState(() => _paidAt = picked.isAfter(now) ? now : picked);
  }

  Future<void> _send(String account) async {
    final l = context.l10n;
    final ref0 = cleanReference(_reference.text);
    final body = ReportTransferDto(
      purpose: widget.purpose,
      targetId: widget.targetId,
      companyAccountId: account,
      amount: widget.amount.amount,
      paidAt: _paidAt.toUtc(),
      externalReference: ref0.isEmpty ? null : ref0,
      evidenceFileId: _fileId,
    );
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(commandsProvider).run('ManualPayments_report', {
        'body': body.toJson(),
      }, (key) => ref.read(apiProvider).manualPayments.report(body: body, idempotencyKey: key));
      ref.invalidate(myTransfersProvider);
      if (mounted) setState(() => _sent = true);
    } on Object catch (e) {
      if (mounted) setState(() => _error = transferProblemText(l, e));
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
    final fetched = widget.accounts == null ? ref.watch(companyAccountsProvider) : null;
    final list = widget.accounts ?? fetched?.value;
    final chosen = _account ?? (list != null && list.length == 1 ? list.single.id : null);
    return Padding(
      padding: EdgeInsets.fromLTRB(Space.s4, 0, Space.s4, Space.s6 + MediaQuery.viewInsetsOf(context).bottom),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(l.transferTitle, style: t.titleLarge),
            const SizedBox(height: Space.s3),
            if (_sent) ...[
              NoticeBox(text: l.transferThanks, tone: NoticeTone.good),
              const SizedBox(height: Space.s4),
              FilledButton(
                key: const Key('transfer.close'),
                onPressed: () => Navigator.of(context).pop(true),
                child: Text(l.close),
              ),
            ] else if (list == null)
              fetched?.hasError == true
                  ? NoticeBox(text: problemText(l, fetched!.error!), tone: NoticeTone.bad)
                  : const Center(child: CircularProgressIndicator())
            else if (list.isEmpty)
              NoticeBox(text: l.transferNotOpen, tone: NoticeTone.warn)
            else ...[
              Text(l.transferSendExactly(formatMoney(widget.amount, locale))),
              const SizedBox(height: Space.s3),
              Semantics(
                label: l.transferChooseAccount,
                child: Column(
                  children: [
                    for (final a in list)
                      Padding(
                        padding: const EdgeInsets.only(bottom: Space.s2),
                        child: _AccountTile(a, selected: chosen == a.id, onTap: () => setState(() => _account = a.id)),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: Space.s2),
              ListTile(
                key: const Key('transfer.when'),
                contentPadding: EdgeInsets.zero,
                leading: Icon(Icons.schedule, color: c.ink3),
                title: Text(l.transferWhen),
                subtitle: Text(formatDateTime(_paidAt, locale)),
                onTap: _when,
              ),
              TextField(
                key: const Key('transfer.reference'),
                controller: _reference,
                maxLength: 200,
                autocorrect: false,
                decoration: InputDecoration(
                  labelText: l.transferReference,
                  hintText: l.transferReferenceHint,
                  counterText: '',
                ),
                onChanged: (_) => setState(() {}),
              ),
              const SizedBox(height: Space.s3),
              PhotoSlot(
                label: l.transferScreenshot,
                purpose: 'ATTESTATION_EVIDENCE',
                onReady: (id) => setState(() => _fileId = id),
              ),
              const SizedBox(height: Space.s2),
              Text(l.transferOneIsEnough, style: t.bodySmall),
              if (_error != null) ...[const SizedBox(height: Space.s3), NoticeBox(text: _error!, tone: NoticeTone.bad)],
              const SizedBox(height: Space.s4),
              FilledButton(
                key: const Key('transfer.send'),
                onPressed: chosen != null && _proof && !_busy ? () => _send(chosen) : null,
                child: Text(_busy ? l.saving : l.transferSentIt),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _AccountTile extends StatelessWidget {
  const _AccountTile(this.a, {required this.selected, required this.onTap});

  final ReceivingAccountResponse a;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    return Material(
      color: c.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.md),
        side: BorderSide(color: selected ? c.ink : c.line, width: selected ? 1.5 : 1),
      ),
      child: InkWell(
        key: Key('transfer.account.${a.id}'),
        borderRadius: BorderRadius.circular(Radii.md),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(Space.s3),
          child: Row(
            children: [
              Icon(selected ? Icons.radio_button_checked : Icons.radio_button_unchecked, color: c.ink, size: 20),
              const SizedBox(width: Space.s2),
              ProviderLogo(a.providerCode, size: 32),
              const SizedBox(width: Space.s3),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(providerName(a.providerCode), style: t.titleSmall),
                    Text(a.accountName, style: t.bodySmall),
                    SelectableText(a.accountNumber, style: t.bodyMedium?.copyWith(fontWeight: FontWeight.w600)),
                  ],
                ),
              ),
              IconButton(
                tooltip: l.copy,
                icon: const Icon(Icons.copy_rounded, size: 20),
                onPressed: () {
                  Clipboard.setData(ClipboardData(text: a.accountNumber));
                  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.copied)));
                },
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// What the customer paid by transfer and how the check went.
class MyTransfers extends ConsumerWidget {
  const MyTransfers({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final c = context.colors;
    final locale = Localizations.localeOf(context).languageCode;
    final rows = ref.watch(myTransfersProvider).value ?? const <ManualPaymentResponse>[];
    if (rows.isEmpty) return const SizedBox.shrink();
    return Section(
      title: l.transferMine,
      child: Panel(
        children: [
          for (final p in rows)
            ListRow(
              leading: const LeadIcon(Icons.account_balance_outlined),
              title: Text(p.purpose == 'FEATURED_LISTING' ? l.transferForFeatured : l.transferForPlan),
              subtitle: Text(
                [l.transferSentOn(formatDate(p.paidAt, locale)), ?p.externalReference, ?p.rejectionReason].join(' · '),
              ),
              below: Text(
                transferStatusText(l, p.status),
                style: TextStyle(
                  color: switch (p.status) {
                    'APPROVED' => c.good,
                    'REJECTED' => c.bad,
                    _ => c.warn,
                  },
                  fontWeight: FontWeight.w600,
                ),
              ),
              trailing: MoneyText(p.amount, size: MoneySize.sm),
            ),
        ],
      ),
    );
  }
}
