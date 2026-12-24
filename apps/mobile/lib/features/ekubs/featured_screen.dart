import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../shared/errors.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../data.dart';
import '../profile/transfer_pay.dart';

final featuredProvider = FutureProvider.autoDispose.family<FeaturedOverview, String>(
  (ref, id) => sessionApi(ref).manualPayments.featured(id: id),
);

/// "50.00" × days, exactly, in santim; null for an amount that is not plain.
String? featuredTotal(String perDay, int days) {
  final m = RegExp(r'^(\d{1,13})(?:\.(\d{1,2}))?$').firstMatch(perDay.trim());
  if (m == null || days < 1) return null;
  final santim =
      (BigInt.parse(m[1]!) * BigInt.from(100) + BigInt.parse((m[2] ?? '').padRight(2, '0'))) * BigInt.from(days);
  final cents = (santim % BigInt.from(100)).toString().padLeft(2, '0');
  return '${santim ~/ BigInt.from(100)}.$cents';
}

/// A public Ekub's organiser has it shown first in Find an Ekub for some days, paid by transfer
/// to Digital Ekub; it starts once staff confirm the money arrived.
class FeaturedScreen extends ConsumerWidget {
  const FeaturedScreen({super.key, required this.groupId});

  final String groupId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final value = ref.watch(featuredProvider(groupId));
    final g = ref.watch(ekubProvider(groupId)).value;
    return Scaffold(
      appBar: AppBar(title: Text(l.featuredTitle)),
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(featuredProvider(groupId)),
        child: AsyncBody(
          value: value,
          onRetry: () => ref.invalidate(featuredProvider(groupId)),
          data: (d) => ListView(
            padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, Space.s8),
            children: [_Body(d, groupId: groupId, recruiting: g?.status == 'RECRUITING')],
          ),
        ),
      ),
    );
  }
}

class _Body extends ConsumerStatefulWidget {
  const _Body(this.d, {required this.groupId, required this.recruiting});

  final FeaturedOverview d;
  final String groupId;
  final bool recruiting;

  @override
  ConsumerState<_Body> createState() => _BodyState();
}

class _BodyState extends ConsumerState<_Body> {
  int _days = 7;
  bool _busy = false;
  String? _error;

  Future<void> _request() async {
    final l = context.l10n;
    final body = RequestFeaturedDto(days: _days);
    setState(() {
      _busy = true;
      _error = null;
    });
    FeaturedRequested? made;
    try {
      made = await ref.read(commandsProvider).run(
        'ManualPayments_requestFeatured',
        {'id': widget.groupId, 'body': body.toJson()},
        (key) =>
            ref.read(apiProvider).manualPayments.requestFeatured(id: widget.groupId, body: body, idempotencyKey: key),
      );
    } on Object catch (e) {
      if (mounted) setState(() => _error = problemText(l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
    ref.invalidate(featuredProvider(widget.groupId));
    if (made == null || !mounted) return;
    await payByTransfer(
      context,
      purpose: 'FEATURED_LISTING',
      targetId: made.listing.id,
      amount: made.listing.amount,
      accounts: made.payTo,
    );
    ref.invalidate(featuredProvider(widget.groupId));
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    final d = widget.d;
    final active = d.listings.where((x) => x.status == 'ACTIVE').firstOrNull;
    final waiting = d.listings.where((x) => x.status == 'AWAITING_PAYMENT').firstOrNull;
    final checking = waiting?.payments.where((p) => p.status == 'PENDING').firstOrNull;
    final refused = waiting?.payments.where((p) => p.status == 'REJECTED').firstOrNull;
    final price = d.price;
    final total = price == null ? null : featuredTotal(price.perDay.amount, _days);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (active != null) ...[
          NoticeBox(
            key: const Key('featured.active'),
            text: active.endsAt == null ? l.featuredTitle : l.featuredActive(formatDate(active.endsAt!, locale)),
            tone: NoticeTone.good,
          ),
          const SizedBox(height: Space.s4),
        ],
        if (waiting != null)
          checking != null
              ? NoticeBox(
                  key: const Key('featured.checking'),
                  text: l.featuredChecking('${waiting.days}', formatMoney(waiting.amount, locale)),
                )
              : Panel(
                  padding: const EdgeInsets.all(Space.s4),
                  divided: false,
                  children: [
                    Text(l.featuredWaiting('${waiting.days}', formatMoney(waiting.amount, locale))),
                    if (refused?.rejectionReason != null) ...[
                      const SizedBox(height: Space.s3),
                      NoticeBox(text: l.featuredRefused(refused!.rejectionReason!), tone: NoticeTone.bad),
                    ],
                    const SizedBox(height: Space.s3),
                    FilledButton(
                      key: const Key('featured.pay'),
                      onPressed: () async {
                        await payByTransfer(
                          context,
                          purpose: 'FEATURED_LISTING',
                          targetId: waiting.id,
                          amount: waiting.amount,
                        );
                        ref.invalidate(featuredProvider(widget.groupId));
                      },
                      child: Text(l.transferTitle),
                    ),
                  ],
                )
        else if (price != null && widget.recruiting)
          Panel(
            padding: const EdgeInsets.all(Space.s4),
            divided: false,
            children: [
              Text(l.featuredIntro(formatMoney(price.perDay, locale)), style: t.bodyMedium),
              const SizedBox(height: Space.s4),
              Text(l.featuredDays, style: t.titleSmall),
              Row(
                children: [
                  IconButton.outlined(
                    key: const Key('featured.less'),
                    onPressed: _days > 1 ? () => setState(() => _days--) : null,
                    icon: const Icon(Icons.remove),
                  ),
                  Expanded(
                    child: Text(
                      '$_days',
                      key: const Key('featured.days'),
                      textAlign: TextAlign.center,
                      style: t.headlineSmall,
                    ),
                  ),
                  IconButton.outlined(
                    key: const Key('featured.more'),
                    onPressed: _days < price.maxDays ? () => setState(() => _days++) : null,
                    icon: const Icon(Icons.add),
                  ),
                ],
              ),
              const SizedBox(height: Space.s3),
              if (total != null)
                Text(
                  l.featuredTotal(formatMoney(MoneyResponse(amount: total, currency: price.perDay.currency), locale)),
                  style: t.titleMedium,
                ),
              if (_error != null) ...[const SizedBox(height: Space.s3), NoticeBox(text: _error!, tone: NoticeTone.bad)],
              const SizedBox(height: Space.s4),
              FilledButton(
                key: const Key('featured.continue'),
                onPressed: total != null && !_busy ? _request : null,
                child: Text(l.featuredContinue),
              ),
            ],
          )
        else if (active == null)
          NoticeBox(text: l.transferNotOpen, tone: NoticeTone.warn),
        const MyTransfers(),
      ],
    );
  }
}
