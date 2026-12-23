import 'package:api_client/api_client.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../core/auth/device.dart';
import '../../shared/errors.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';

final certificatesProvider = FutureProvider.autoDispose<List<SavingsCertificateResponse>>(
  (ref) => ref.watch(apiProvider).savingsCertificates.mine(),
);

String _birr(String amount, String locale) => formatMoney(MoneyResponse(amount: amount, currency: 'ETB'), locale);

/// Savings certificates: a PDF of the customer's Ekub record with a QR code that anyone (a bank,
/// a microfinance office, a landlord) can scan to see that it is genuine.
class CertificatesScreen extends ConsumerStatefulWidget {
  const CertificatesScreen({super.key});

  @override
  ConsumerState<CertificatesScreen> createState() => _CertificatesScreenState();
}

class _CertificatesScreenState extends ConsumerState<CertificatesScreen> {
  bool _busy = false;
  String? _key;

  Future<void> _issue() async {
    setState(() => _busy = true);
    _key ??= newUuid();
    final ok = await runCommand(
      context,
      () => ref.read(apiProvider).savingsCertificates.issue(idempotencyKey: _key!),
      done: context.l10n.certMade,
    );
    if (!mounted) return;
    if (ok) {
      _key = null;
      ref.invalidate(certificatesProvider);
    }
    setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final value = ref.watch(certificatesProvider);
    final list = value.value ?? const <SavingsCertificateResponse>[];
    return Scaffold(
      appBar: AppBar(title: Text(l.certTitle)),
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(certificatesProvider),
        child: ListView(
          padding: const EdgeInsets.all(Space.s4),
          children: [
            const OfflineBanner(),
            Text(l.certIntro, style: t.bodyMedium),
            const SizedBox(height: Space.s4),
            AsyncBody(
              value: value,
              onRetry: () => ref.invalidate(certificatesProvider),
              isEmpty: (v) => v.isEmpty,
              empty: EmptyState(icon: Icons.workspace_premium_outlined, text: l.certNone),
              data: (v) => Panel(children: [for (final c in v) _Row(c)]),
            ),
            const SizedBox(height: Space.s4),
            FilledButton.icon(
              key: const Key('cert.issue'),
              onPressed: _busy ? null : _issue,
              icon: const Icon(Icons.workspace_premium_outlined, size: 18),
              label: Text(list.isEmpty ? l.certMake : l.certMakeNew),
            ),
          ],
        ),
      ),
    );
  }
}

class _Row extends ConsumerWidget {
  const _Row(this.c);

  final SavingsCertificateResponse c;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    final revoked = c.revokedAt != null;
    return Padding(
      key: Key('cert.${c.id}'),
      padding: const EdgeInsets.all(Space.s4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text(c.number, style: t.titleSmall)),
              Text(
                revoked ? l.certWithdrawnOn(formatDate(c.revokedAt!, locale)) : formatDate(c.issuedAt, locale),
                style: t.bodySmall,
              ),
            ],
          ),
          const SizedBox(height: Space.s1),
          Text(
            l.certTotals('${c.totals.ekubs}', _birr(c.totals.paid, locale), _birr(c.totals.received, locale)),
            style: t.bodySmall,
          ),
          if (!revoked) ...[
            const SizedBox(height: Space.s2),
            Wrap(
              spacing: Space.s2,
              children: [
                TextButton.icon(
                  key: Key('cert.pdf.${c.id}'),
                  onPressed: () => _open(context, ref),
                  icon: const Icon(Icons.picture_as_pdf_outlined, size: 18),
                  label: Text(l.certPdf),
                ),
                TextButton.icon(
                  onPressed: () async {
                    await Clipboard.setData(ClipboardData(text: c.verifyUrl));
                    if (context.mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.certLinkCopied)));
                    }
                  },
                  icon: const Icon(Icons.link, size: 18),
                  label: Text(l.certCopyLink),
                ),
                TextButton(
                  key: Key('cert.revoke.${c.id}'),
                  onPressed: () => _revoke(context, ref),
                  child: Text(l.certWithdraw),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  Future<void> _open(BuildContext context, WidgetRef ref) async {
    final l = context.l10n;
    try {
      final u = await ref.read(apiProvider).savingsCertificates.documentUrl(id: c.id);
      if (context.mounted) await openLink(context, u.url);
    } on Object catch (e) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(problemText(l, e))));
    }
  }

  Future<void> _revoke(BuildContext context, WidgetRef ref) async {
    final l = context.l10n;
    final yes = await confirmDialog(
      context,
      l.certWithdrawTitle,
      l.certWithdrawBody,
      danger: true,
      action: l.certWithdraw,
    );
    if (!yes || !context.mounted) return;
    final ok = await runCommand(
      context,
      () => ref.read(apiProvider).savingsCertificates.revoke(id: c.id),
      done: l.certWithdrawn,
    );
    if (ok) ref.invalidate(certificatesProvider);
  }
}
