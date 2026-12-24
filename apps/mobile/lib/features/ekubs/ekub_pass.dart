import 'package:api_client/api_client.dart';
import 'package:flutter/services.dart' show Clipboard, ClipboardData, HapticFeedback;
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../shared/format.dart';
import '../../shared/theme/theme.dart' show wideFont;
import '../../shared/widgets.dart';

/// An Ekub as a pass, like a card in a wallet: its coin and name, its state, what each member
/// pays each round, its seats as coins and, when known, the customer's turn on a yellow coin. A
/// faint banknote engraving sits in the corner. Tap opens the Ekub; a long press shows its code.
class EkubPass extends StatelessWidget {
  const EkubPass(this.g, {super.key});

  final GroupListItem g;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final position = g.myMembership.position?.toInt();
    return GestureDetector(
      onLongPress: () => _peek(context),
      child: Pressable(
        borderRadius: BorderRadius.circular(Radii.xl),
        shadow: true,
        scale: 0.975,
        color: dark ? c.surface2 : c.surface,
        semanticLabel: '${g.name}, ${humanize(g.status)}',
        onTap: () => context.go('/ekubs/${g.id}'),
        child: Stack(
          children: [
            Positioned(
              right: -64,
              bottom: -80,
              child: Guilloche(color: c.ink.withValues(alpha: dark ? 0.07 : 0.05), size: 210),
            ),
            Padding(
              padding: const EdgeInsets.all(Space.s4 + 2),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Avatar(g.name, size: 44, square: true),
                      const SizedBox(width: Space.s3),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              g.name,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: t.titleMedium?.copyWith(
                                fontFamily: wideFont,
                                fontSize: 16,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(humanize(g.frequency), style: t.bodySmall),
                          ],
                        ),
                      ),
                      StatusChip(g.status),
                    ],
                  ),
                  const Spacer(),
                  Text(
                    l.homeEachRound.toUpperCase(),
                    style: t.labelSmall?.copyWith(fontWeight: FontWeight.w700, letterSpacing: 1.3),
                  ),
                  const SizedBox(height: 2),
                  MoneyText(g.contribution, size: MoneySize.lg),
                  const SizedBox(height: Space.s3),
                  Row(
                    children: [
                      _Seats(taken: g.memberCount.toInt(), seats: g.maxMembers.toInt()),
                      const SizedBox(width: Space.s2),
                      Expanded(
                        child: Text(
                          l.homeMembersOf('${g.memberCount}', '${g.maxMembers}'),
                          style: t.bodySmall,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                      if (position != null)
                        Semantics(
                          label: l.trackMine('$position'),
                          child: ExcludeSemantics(
                            child: Container(
                              width: 26,
                              height: 26,
                              alignment: Alignment.center,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: c.gold,
                                border: Border.all(color: EkubColors.sunInk, width: 1.5),
                              ),
                              child: Text(
                                '$position',
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w800,
                                  color: EkubColors.sunInk,
                                ),
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _peek(BuildContext context) {
    HapticFeedback.mediumImpact();
    final l = context.l10n;
    showModalBottomSheet<void>(
      context: context,
      builder: (sheet) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(Space.s5, 0, Space.s5, Space.s5),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Avatar(g.name, size: 48, square: true),
                  const SizedBox(width: Space.s3),
                  Expanded(child: Text(g.name, style: Theme.of(sheet).textTheme.titleLarge)),
                ],
              ),
              const SizedBox(height: Space.s4),
              OutlinedButton.icon(
                onPressed: () {
                  Clipboard.setData(ClipboardData(text: g.referenceCode));
                  Navigator.of(sheet).pop();
                  ScaffoldMessenger.maybeOf(context)?.showSnackBar(SnackBar(content: Text(g.referenceCode)));
                },
                icon: const Icon(Icons.copy_rounded, size: 18),
                label: Text(g.referenceCode),
              ),
              const SizedBox(height: Space.s2),
              FilledButton(
                onPressed: () {
                  Navigator.of(sheet).pop();
                  context.go('/ekubs/${g.id}');
                },
                child: Text(l.deckOpen),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Seats in the Ekub as small coins: ink for a member, an outline for an empty seat.
class _Seats extends StatelessWidget {
  const _Seats({required this.taken, required this.seats});

  final int taken, seats;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final shown = seats.clamp(1, 10);
    final filled = seats <= 10 ? taken : (taken * 10 / seats).round();
    return ExcludeSemantics(
      child: SizedBox(
        width: 10.0 * shown + 6,
        height: 16,
        child: Stack(
          children: [
            for (var i = 0; i < shown; i++)
              Positioned(
                left: i * 10.0,
                child: Container(
                  width: 16,
                  height: 16,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: i < filled
                        ? c.ink
                        : (Theme.of(context).brightness == Brightness.dark ? c.surface2 : c.surface),
                    border: Border.all(color: i < filled ? c.canvas : c.lineStrong, width: 1.5),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
