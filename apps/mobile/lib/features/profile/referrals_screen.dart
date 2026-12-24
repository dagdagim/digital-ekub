import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../shared/format.dart';
import '../../shared/share.dart';
import '../../shared/widgets.dart';

final referralsProvider = FutureProvider.autoDispose<ReferralSummaryResponse>(
  (ref) => sessionApi(ref).referrals.summary(),
);

/// Inviting friends: the member's link (QR, Telegram, copy), who joined through it, and the credit
/// it earned towards an organizer plan.
class ReferralsScreen extends ConsumerWidget {
  const ReferralsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    final web = ref.watch(envProvider).webUrl;
    final value = ref.watch(referralsProvider);
    return Scaffold(
      appBar: AppBar(title: Text(l.refTitle)),
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(referralsProvider),
        child: ListView(
          padding: const EdgeInsets.all(Space.s4),
          children: [
            const OfflineBanner(),
            Text(l.refIntro, style: t.bodyMedium),
            const SizedBox(height: Space.s4),
            AsyncBody(
              value: value,
              onRetry: () => ref.invalidate(referralsProvider),
              data: (r) {
                final link = Uri.parse(web).replace(path: '/discover', queryParameters: {'ref': r.code}).toString();
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    SharePanel(link: link, telegram: telegramShare(link, l.refShareText), qrLabel: l.refQrLabel),
                    const SizedBox(height: Space.s2),
                    Text(l.refCode(r.code), style: t.bodySmall, textAlign: TextAlign.center),
                    const SizedBox(height: Space.s5),
                    Panel(
                      children: [
                        ListRow(
                          title: Text(l.refJoined),
                          trailing: Text('${r.joined}', key: const Key('ref.joined')),
                        ),
                        ListRow(title: Text(l.refStarted), trailing: Text('${r.qualified}')),
                        ListRow(title: Text(l.refCredit), trailing: Text(formatMoney(r.available, locale))),
                      ],
                    ),
                    const SizedBox(height: Space.s3),
                    NoticeBox(
                      text: !r.programme.enabled
                          ? l.refPaused
                          : l.refRule(
                              '${r.programme.qualifiedPerReward}',
                              formatMoney(r.programme.rewardAmount, locale),
                            ),
                    ),
                    if (r.programme.enabled && r.toNextReward != null) ...[
                      const SizedBox(height: Space.s2),
                      Text(l.refToNext('${r.toNextReward}'), style: t.bodySmall),
                    ],
                    if (r.credits.isNotEmpty) ...[
                      const SizedBox(height: Space.s5),
                      Text(l.refCredits, style: t.titleSmall),
                      const SizedBox(height: Space.s2),
                      Panel(
                        children: [
                          for (final c in r.credits)
                            ListRow(
                              title: Text(formatMoney(c.amount, locale)),
                              subtitle: Text(l.refLeft(formatMoney(c.remaining, locale))),
                              trailing: Text(formatDate(c.createdAt, locale), style: t.bodySmall),
                            ),
                        ],
                      ),
                    ],
                  ],
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}
