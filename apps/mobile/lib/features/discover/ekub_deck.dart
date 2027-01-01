import 'package:api_client/api_client.dart';
import 'package:material_ui/material_ui.dart';

import '../../shared/cadence.dart';
import '../../shared/format.dart';
import '../../shared/widgets.dart';
import '../../shared/words.dart';
import '../ekubs/turns.dart' show TrustChip;

/// Ekubs open to join, one card at a time: swipe (or use the arrows) to the next, tap a card to
/// see more of it, and open its page to join. The card in front is lifted and the next ones peek
/// at the sides, so it is plain there is more. Still when motion is off.
class EkubDeck extends StatefulWidget {
  const EkubDeck({super.key, required this.items, required this.onOpen});

  final List<DiscoveryItem> items;
  final void Function(DiscoveryItem) onOpen;

  @override
  State<EkubDeck> createState() => _EkubDeckState();
}

class _EkubDeckState extends State<EkubDeck> {
  final _pages = PageController(viewportFraction: 0.88);
  var _page = 0;
  String? _open;

  @override
  void didUpdateWidget(EkubDeck old) {
    super.didUpdateWidget(old);
    // A new search: start again at the first card.
    if (old.items.map((g) => g.id).join() != widget.items.map((g) => g.id).join()) {
      _page = 0;
      _open = null;
      if (_pages.hasClients) _pages.jumpToPage(0);
    }
  }

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  void _go(int page) {
    if (Motion.on(context)) {
      _pages.animateToPage(page, duration: Motion.slow, curve: Motion.enter);
    } else {
      _pages.jumpToPage(page);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final items = widget.items;
    // Larger text needs a taller card; the card also scrolls inside, so nothing is ever cut off.
    final scale = MediaQuery.textScalerOf(context).scale(16) / 16;
    final closed = (326 * scale).clamp(326.0, 640.0);
    final open = (closed + 210 * scale).clamp(536.0, 820.0);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AnimatedContainer(
          duration: Motion.of(context, Motion.base),
          curve: Motion.enter,
          height: _open == null ? closed : open,
          child: PageView.builder(
            key: const Key('deck'),
            controller: _pages,
            itemCount: items.length,
            onPageChanged: (i) => setState(() {
              _page = i;
              _open = null;
            }),
            itemBuilder: (context, i) {
              final g = items[i];
              final card = Padding(
                padding: const EdgeInsets.fromLTRB(Space.s1 + 2, Space.s2, Space.s1 + 2, Space.s4),
                child: _DeckCard(
                  g,
                  open: _open == g.id,
                  front: i == _page,
                  onTap: () => setState(() => _open = _open == g.id ? null : g.id),
                  onOpen: () => widget.onOpen(g),
                ),
              );
              if (!Motion.on(context)) return card;
              return AnimatedBuilder(
                animation: _pages,
                child: card,
                builder: (context, child) {
                  final at = _pages.hasClients && _pages.position.haveDimensions
                      ? _pages.page ?? _page.toDouble()
                      : _page.toDouble();
                  final d = (at - i).abs().clamp(0.0, 1.0);
                  return Opacity(
                    opacity: 1 - 0.4 * d,
                    child: Transform.scale(scale: 1 - 0.06 * d, child: child),
                  );
                },
              );
            },
          ),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: Space.s3),
          child: Row(
            children: [
              IconButton(
                tooltip: l.deckPrevious,
                onPressed: _page > 0 ? () => _go(_page - 1) : null,
                icon: const Icon(Icons.arrow_back),
              ),
              Expanded(
                child: Column(
                  children: [
                    if (items.length > 1 && items.length <= 12) _Dots(count: items.length, at: _page),
                    const SizedBox(height: Space.s1),
                    Text(
                      l.deckPosition('${_page + 1}', '${items.length}'),
                      style: Theme.of(context).textTheme.labelMedium,
                    ),
                  ],
                ),
              ),
              IconButton(
                tooltip: l.deckNext,
                onPressed: _page < items.length - 1 ? () => _go(_page + 1) : null,
                icon: const Icon(Icons.arrow_forward),
              ),
            ],
          ),
        ),
        if (items.length > 1 && _page == 0)
          Text(l.deckSwipe, textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodySmall),
      ],
    );
  }
}

class _Dots extends StatelessWidget {
  const _Dots({required this.count, required this.at});

  final int count, at;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return ExcludeSemantics(
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          for (var i = 0; i < count; i++)
            AnimatedContainer(
              duration: Motion.of(context, Motion.base),
              curve: Motion.enter,
              margin: const EdgeInsets.symmetric(horizontal: 2.5),
              width: i == at ? 18 : 6,
              height: 6,
              decoration: BoxDecoration(color: i == at ? c.ink : c.lineStrong, borderRadius: BorderRadius.circular(3)),
            ),
        ],
      ),
    );
  }
}

class _DeckCard extends StatelessWidget {
  const _DeckCard(this.g, {required this.open, required this.front, required this.onTap, required this.onOpen});

  final DiscoveryItem g;
  final bool open, front;
  final VoidCallback onTap, onOpen;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final locale = Localizations.localeOf(context).languageCode;
    final joined = (g.maxMembers - g.availableSlots).clamp(0, g.maxMembers);
    return Pressable(
      key: Key('deck.card.${g.id}'),
      shadow: front,
      onTap: onTap,
      scale: 0.98,
      child: SingleChildScrollView(
        physics: const ClampingScrollPhysics(),
        padding: const EdgeInsets.all(Space.s4),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Avatar(g.name, size: 48, square: true),
                const SizedBox(width: Space.s3),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(g.name, style: t.titleMedium, maxLines: 2, overflow: TextOverflow.ellipsis),
                      const SizedBox(height: 2),
                      Row(
                        children: [
                          Flexible(
                            child: Text(
                              l.organizedBy(g.organizer.displayName),
                              style: t.bodySmall,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                          if (g.organizer.verified) ...[
                            const SizedBox(width: 4),
                            GlyphIcon(Glyph.verified, size: 15, color: c.info, semanticLabel: l.discoverVerified),
                          ],
                        ],
                      ),
                      const SizedBox(height: 4),
                      if (g.runByDigitalEkub)
                        Pill(l.runByDigitalEkub, tone: (c.goldText, c.goldSoft))
                      else
                        TrustChip(g.organizer.trust, size: 13),
                    ],
                  ),
                ),
                if (g.featured) ...[
                  const SizedBox(width: Space.s2),
                  Pill(l.deckFeatured, tone: (c.goldText, c.goldSoft)),
                ],
              ],
            ),
            const SizedBox(height: Space.s4),
            // The pot: what each member gets on their turn, on the yellow.
            Container(
              padding: const EdgeInsets.fromLTRB(Space.s4, Space.s3, Space.s4, Space.s3),
              decoration: BoxDecoration(color: c.gold, borderRadius: BorderRadius.circular(Radii.md)),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(l.potLabel, style: t.bodySmall?.copyWith(color: EkubColors.sunInk)),
                        FittedBox(
                          fit: BoxFit.scaleDown,
                          alignment: Alignment.centerLeft,
                          child: MoneyText(g.payoutPerRound, size: MoneySize.lg, color: EkubColors.sunInk),
                        ),
                      ],
                    ),
                  ),
                  const GlyphIcon(Glyph.pot, size: 30, color: EkubColors.sunInk),
                ],
              ),
            ),
            if (g.paymentsPerRound > 1) ...[
              const SizedBox(height: Space.s2),
              Text(
                potCycle(l, g.frequency, g.paymentsPerRound.toInt()),
                key: const Key('deck.cycle'),
                style: t.bodySmall?.copyWith(fontWeight: FontWeight.w600),
              ),
            ],
            const SizedBox(height: Space.s3),
            Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(l.youPay, style: t.bodySmall),
                      MoneyText(g.contribution),
                      Text(frequencyName(l, g.frequency), style: t.bodySmall),
                    ],
                  ),
                ),
                const SizedBox(width: Space.s3),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(l.deckMembers, style: t.bodySmall),
                      const SizedBox(height: Space.s1),
                      Meter(value: g.maxMembers == 0 ? 0 : joined / g.maxMembers),
                      const SizedBox(height: Space.s1),
                      Text(l.placesLeft('${g.availableSlots}', '${g.maxMembers}'), style: t.bodySmall),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: Space.s3),
            Wrap(
              spacing: Space.s2,
              runSpacing: Space.s1,
              children: [
                Pill(l.startsOn(formatDate(DateTime.parse(g.startDate), locale)), glyph: Glyph.calendar),
                Pill(levelName(l, g.minKycLevel), glyph: Glyph.idCard),
              ],
            ),
            // AnimatedSize cannot take a zero duration, so with motion off the card just changes.
            if (Motion.on(context))
              AnimatedSize(
                duration: Motion.base,
                curve: Motion.enter,
                alignment: Alignment.topCenter,
                child: open ? _More(g, onOpen: onOpen) : const SizedBox(width: double.infinity),
              )
            else if (open)
              _More(g, onOpen: onOpen),
            const SizedBox(height: Space.s3),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Text(open ? l.deckLess : l.deckMore, style: t.labelMedium),
                const SizedBox(width: 2),
                AnimatedRotation(
                  turns: open ? 0.5 : 0,
                  duration: Motion.of(context, Motion.base),
                  curve: Motion.enter,
                  child: Icon(Icons.expand_more, size: 18, color: c.ink3),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// The back of the card: what the organiser wrote, the goal, their record, and the way in.
class _More extends StatelessWidget {
  const _More(this.g, {required this.onOpen});

  final DiscoveryItem g;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final locale = Localizations.localeOf(context).languageCode;
    return Padding(
      padding: const EdgeInsets.only(top: Space.s4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Divider(color: c.line),
          const SizedBox(height: Space.s3),
          if (g.description != null && g.description!.trim().isNotEmpty) ...[
            Text(g.description!, style: t.bodyMedium, maxLines: 4, overflow: TextOverflow.ellipsis),
            const SizedBox(height: Space.s3),
          ],
          if (g.goal != null) ...[
            Row(
              children: [
                GlyphIcon(Glyph.goal, size: 18, color: c.ink2),
                const SizedBox(width: Space.s2),
                Expanded(
                  child: Text(
                    '${l.deckGoal(g.goal!.name)} · ${formatMoney(g.goal!.amount, locale)}',
                    style: t.bodyMedium,
                  ),
                ),
              ],
            ),
            const SizedBox(height: Space.s2),
          ],
          Row(
            children: [
              GlyphIcon(Glyph.members, size: 18, color: c.ink2),
              const SizedBox(width: Space.s2),
              Expanded(child: Text(l.deckOrganizerDone('${g.organizer.groupsCompleted}'), style: t.bodyMedium)),
            ],
          ),
          const SizedBox(height: Space.s4),
          FilledButton(key: const Key('deck.open'), onPressed: onOpen, child: Text(l.deckOpen)),
        ],
      ),
    );
  }
}
