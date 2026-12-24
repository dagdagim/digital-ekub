import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/lite_mode.dart';
import '../../app/theme_mode.dart';
import '../../app/phone_permissions.dart';
import '../../app/providers.dart';
import '../../app/session.dart';
import '../../shared/widgets.dart';
import '../../shared/words.dart';
import '../data.dart';
import '../ekubs/turns.dart' show TrustChip, trustRecordText;

/// The customer's own corner: their details and ID check, where pots go, messages, security,
/// organising, help with problems, tips and language.
class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  /// Switches the app language at once, then tells the server so SMS and notifications follow it.
  /// Best effort: offline, the app still switches and the server keeps the old language for now.
  static Future<void> _setLanguage(WidgetRef ref, String code) async {
    await ref.read(localeProvider.notifier).set(Locale(code));
    try {
      final me = await ref.read(meProvider.future);
      if (me.preferredLocale == code) return;
      await ref
          .read(apiProvider)
          .users
          .update(
            body: UpdateMeDto(preferredLocale: code),
            ifMatch: me.etag,
          );
      ref.invalidate(meProvider);
    } on Object {
      // Not saved on the server this time; the next change tries again.
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final locale = ref.watch(localeProvider)?.languageCode ?? Localizations.localeOf(context).languageCode;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final me = ref.watch(meProvider);
    final m = me.value;
    final canOrganize = m?.capabilities.canOrganize ?? false;
    final tips = ref.watch(guideMemoryProvider);
    Widget group(String title, List<Widget> rows, {String? target}) {
      final panel = Padding(
        padding: const EdgeInsets.symmetric(horizontal: Space.s4),
        child: Panel(children: rows),
      );
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(Space.s5, Space.s5, Space.s4, Space.s2),
            child: Text(
              title,
              style: t.titleSmall?.copyWith(color: c.ink2, fontWeight: FontWeight.w700),
            ),
          ),
          if (target == null) panel else GuideTarget(id: target, child: panel),
        ],
      );
    }

    return ScreenGuide(
      id: 'profile',
      ready: me.hasValue,
      steps: (l) => [
        GuideStep(l.guideProfileIdTitle, l.guideProfileIdBody, target: 'head'),
        GuideStep(l.guideProfileMoneyTitle, l.guideProfileMoneyBody, target: 'account'),
        GuideStep(l.guideProfileHelpTitle, l.guideProfileHelpBody, target: 'help'),
      ],
      child: Scaffold(
        body: ListView(
          padding: const EdgeInsets.only(bottom: 110),
          children: [
            LargeHeader(title: l.profileTitle, actions: const [GuideButton()]),
            const OfflineBanner(),
            AsyncBody(
              value: me,
              onRetry: () => ref.invalidate(meProvider),
              data: (me) {
                final name =
                    me.profile?.displayName ?? [me.profile?.givenName, me.profile?.fatherName].nonNulls.join(' ');
                final full = me.kycLevel == 'L2_VERIFIED';
                return GuideTarget(
                  id: 'head',
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, 0),
                    child: _MemberCard(
                      child: Row(
                        children: [
                          Avatar(name.isEmpty ? '?' : name, size: 72),
                          const SizedBox(width: Space.s4),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  name.isEmpty ? l.addYourName : name,
                                  style: t.titleLarge?.copyWith(color: _MemberCard.ink, fontWeight: FontWeight.w800),
                                ),
                                if (me.phoneMasked != null)
                                  Text(
                                    me.phoneMasked!,
                                    style: t.bodyMedium?.copyWith(color: _MemberCard.ink2, letterSpacing: 1.2),
                                  ),
                                const SizedBox(height: Space.s3),
                                InkWell(
                                  borderRadius: BorderRadius.circular(99),
                                  onTap: () => context.push('/verification'),
                                  child: Pill(
                                    levelName(l, me.kycLevel),
                                    icon: full ? Icons.verified : Icons.badge_outlined,
                                    tone: full ? (c.good, c.goodSoft) : (c.warn, c.warnSoft),
                                  ),
                                ),
                                const SizedBox(height: Space.s2),
                                Wrap(
                                  spacing: Space.s2,
                                  runSpacing: Space.s1,
                                  crossAxisAlignment: WrapCrossAlignment.center,
                                  children: [
                                    TrustChip(me.trust),
                                    Text(
                                      trustRecordText(l, me.trust),
                                      key: const Key('profile.trustRecord'),
                                      style: t.bodySmall?.copyWith(color: _MemberCard.ink2),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                );
              },
            ),
            if (m != null && m.kycLevel != 'L2_VERIFIED')
              Padding(
                padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, 0),
                child: Material(
                  color: c.goldSoft,
                  borderRadius: BorderRadius.circular(Radii.md),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(Radii.md),
                    onTap: () => context.push('/verification'),
                    child: Padding(
                      padding: const EdgeInsets.all(Space.s3),
                      child: Row(
                        children: [
                          Icon(Icons.badge_outlined, color: c.goldText),
                          const SizedBox(width: Space.s3),
                          Expanded(
                            child: Text(
                              m.kycLevel == 'L1_BASIC' ? l.verifyFullCta : l.verifyCta,
                              style: t.bodyMedium?.copyWith(color: c.goldText, fontWeight: FontWeight.w600),
                            ),
                          ),
                          Icon(Icons.chevron_right, color: c.goldText),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            group(l.groupAccount, target: 'account', [
              ListRow(
                leading: const LeadIcon(Icons.person_outline),
                title: Text(l.detailsTitle),
                onTap: () => context.push('/profile/edit'),
              ),
              ListRow(
                leading: const LeadIcon(Icons.badge_outlined),
                title: Text(l.kycTitle),
                onTap: () => context.push('/verification'),
              ),
              ListRow(
                leading: const LeadIcon(Icons.account_balance_wallet_outlined),
                title: Text(l.payoutAccounts),
                onTap: () => context.push('/payout-accounts'),
              ),
              ListRow(
                leading: const LeadIcon(Icons.payments_outlined),
                title: Text(l.contributionsTitle),
                onTap: () => context.push('/contributions'),
              ),
              ListRow(
                key: const Key('profile.goals'),
                leading: const LeadIcon(Icons.flag_outlined),
                title: Text(l.myGoalsTitle),
                onTap: () => context.push('/goals'),
              ),
              ListRow(
                key: const Key('profile.helping'),
                leading: const LeadIcon(Icons.family_restroom_outlined),
                title: Text(l.helpTitle),
                onTap: () => context.push('/helping'),
              ),
              ListRow(
                key: const Key('profile.referrals'),
                leading: const LeadIcon(Icons.campaign_outlined),
                title: Text(l.refTitle),
                onTap: () => context.push('/referrals'),
              ),
              ListRow(
                key: const Key('profile.certificate'),
                leading: const LeadIcon(Icons.workspace_premium_outlined),
                title: Text(l.certTitle),
                onTap: () => context.push('/certificates'),
              ),
              ListRow(
                leading: const LeadIcon(Icons.notifications_none),
                title: Text(l.prefsTitle),
                onTap: () => context.push('/notifications'),
              ),
              ListRow(
                key: const Key('profile.telegram'),
                leading: const LeadIcon(Icons.send_outlined),
                title: Text(l.tgTitle),
                onTap: () => context.push('/telegram'),
              ),
              ListRow(
                leading: const LeadIcon(Icons.shield_outlined),
                title: Text(l.sessions),
                onTap: () => context.push('/security'),
              ),
            ]),
            group(l.groupOrganise, [
              if (canOrganize) ...[
                ListRow(
                  leading: const LeadIcon(Icons.work_outline),
                  title: Text(l.organizerDashboard),
                  onTap: () => context.push('/organizer'),
                ),
                ListRow(
                  leading: const LeadIcon(Icons.add_circle_outline),
                  title: Text(l.ekubCreate),
                  onTap: () => context.push('/ekubs/new'),
                ),
                ListRow(
                  leading: const LeadIcon(Icons.workspace_premium_outlined),
                  title: Text(l.planTitle),
                  onTap: () => context.push('/subscription'),
                ),
              ] else
                ListRow(
                  leading: const LeadIcon(Icons.work_outline),
                  title: Text(l.organizeLocked),
                  subtitle: Text(l.organizeLockedBody),
                  onTap: () => context.push('/verification'),
                ),
              ListRow(
                leading: const LeadIcon(Icons.travel_explore),
                title: Text(l.discoverTitle),
                onTap: () => context.push('/discover'),
              ),
            ]),
            group(l.groupHelp, target: 'help', [
              ListRow(
                leading: const LeadIcon(Icons.balance_outlined),
                title: Text(l.disputesTitle),
                onTap: () => context.push('/disputes'),
              ),
              SwitchListTile(
                key: const Key('profile.tips'),
                secondary: const LeadIcon(Icons.tips_and_updates_outlined),
                title: Text(l.tipsOn, style: t.titleSmall),
                subtitle: Text(l.tipsOnBody, style: t.bodySmall),
                value: !tips.off,
                onChanged: (on) => ref.read(guideMemoryProvider.notifier).setOff(!on),
              ),
              SwitchListTile(
                key: const Key('profile.lite'),
                secondary: const LeadIcon(Icons.data_saver_on_outlined),
                title: Text(l.liteMode, style: t.titleSmall),
                subtitle: Text(l.liteModeBody, style: t.bodySmall),
                value: ref.watch(liteModeProvider),
                onChanged: (on) => ref.read(liteModeProvider.notifier).set(on),
              ),
              ListRow(
                leading: const LeadIcon(Icons.replay),
                title: Text(l.tipsReset),
                onTap: () async {
                  await ref.read(guideMemoryProvider.notifier).reset();
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.tipsResetDone)));
                  }
                },
              ),
              ListRow(
                leading: const LeadIcon(Icons.contrast),
                title: Text(l.appearance),
                trailing: SegmentedButton<ThemeMode>(
                  key: const Key('profile.theme'),
                  showSelectedIcon: false,
                  style: const ButtonStyle(visualDensity: VisualDensity.compact),
                  segments: [
                    ButtonSegment(
                      value: ThemeMode.light,
                      icon: const Icon(Icons.light_mode_outlined, size: 18),
                      tooltip: l.themeLight,
                    ),
                    ButtonSegment(
                      value: ThemeMode.dark,
                      icon: const Icon(Icons.dark_mode_outlined, size: 18),
                      tooltip: l.themeDark,
                    ),
                  ],
                  selected: {ref.watch(themeModeProvider)},
                  onSelectionChanged: (s) => ref.read(themeModeProvider.notifier).set(s.first),
                ),
              ),
              ListRow(
                leading: const LeadIcon(Icons.translate),
                title: Text(l.language),
                trailing: SegmentedButton<String>(
                  showSelectedIcon: false,
                  style: const ButtonStyle(visualDensity: VisualDensity.compact),
                  segments: const [
                    ButtonSegment(value: 'am', label: Text('አማ')),
                    ButtonSegment(value: 'en', label: Text('EN')),
                    ButtonSegment(value: 'om', label: Text('OM')),
                  ],
                  selected: {locale},
                  onSelectionChanged: (s) => _setLanguage(ref, s.first),
                ),
              ),
            ]),
            // Notifications, camera and photos on this phone; hidden where there is nothing to ask.
            const Padding(
              padding: EdgeInsets.fromLTRB(Space.s4, Space.s5, Space.s4, 0),
              child: PhonePermissionsPanel(),
            ),
            const SizedBox(height: Space.s5),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: Space.s4),
              child: Panel(
                children: [
                  ListRow(
                    key: const Key('profile.signOut'),
                    leading: LeadIcon(Icons.logout, tone: (c.ink2, c.sunken)),
                    title: Text(l.signOut),
                    onTap: () => ref.read(sessionProvider.notifier).signOut(),
                  ),
                  ListRow(
                    leading: LeadIcon(Icons.devices_outlined, tone: (c.bad, c.badSoft)),
                    title: Text(l.signOutEverywhere, style: TextStyle(color: c.bad)),
                    onTap: () async {
                      final yes = await confirmDialog(
                        context,
                        l.signOutEverywhere,
                        l.signOutEverywhereHint,
                        danger: true,
                      );
                      if (yes) await ref.read(sessionProvider.notifier).signOut(everywhere: true);
                    },
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// The member's card: a dark, heavy card with a banknote rosette, like the one in a wallet.
/// It tilts under the thumb and catches the light once when the page opens.
class _MemberCard extends StatelessWidget {
  const _MemberCard({required this.child});

  final Widget child;

  static const ink = Color(0xFFF7F4EC);
  static const ink2 = Color(0xB3F7F4EC);

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    const radius = BorderRadius.all(Radius.circular(Radii.xl));
    return TiltSurface(
      sheen: 0.18,
      child: DecoratedBox(
        decoration: BoxDecoration(
          borderRadius: radius,
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: dark
                ? const [Color(0xFF2A2D35), Color(0xFF16181D)]
                : const [Color(0xFF2B2E36), Color(0xFF16181D), Color(0xFF0E0F12)],
          ),
          border: Border.all(color: const Color(0x33FFC72C)),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: dark ? 0.5 : 0.28),
              blurRadius: 30,
              offset: const Offset(0, 16),
            ),
          ],
        ),
        child: ClipRRect(
          borderRadius: radius,
          child: Stack(
            children: [
              const Positioned(right: -90, top: -90, child: Guilloche(color: Color(0x1FFFC72C), size: 250)),
              Positioned(
                left: 0,
                right: 0,
                bottom: 0,
                height: 4,
                child: Container(
                  decoration: const BoxDecoration(
                    gradient: LinearGradient(colors: [Color(0x00FFC72C), Color(0xFFFFC72C), Color(0x00FFC72C)]),
                  ),
                ),
              ),
              Padding(padding: const EdgeInsets.all(Space.s5), child: child),
            ],
          ),
        ),
      ),
    );
  }
}
