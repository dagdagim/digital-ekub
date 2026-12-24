import 'dart:math' as math;

import 'package:api_client/api_client.dart';
import 'package:flutter/services.dart' show HapticFeedback;
import 'package:material_ui/material_ui.dart';

import 'depth.dart';
import 'format.dart';
import 'motion.dart';
import 'theme/theme.dart' show ethiopicFallback, sansFont, wideFont;
import 'theme/tokens.dart';

export 'brand.dart';
export 'depth.dart';
export 'theme/tokens.dart';

/// `2,500 birr` with the currency set smaller. Reads as one string to screen readers and tests.
class MoneyText extends StatelessWidget {
  const MoneyText(this.money, {super.key, this.size = MoneySize.md, this.color});

  final MoneyResponse money;
  final MoneySize size;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final text = formatMoney(money, Localizations.maybeLocaleOf(context)?.languageCode ?? 'en');
    final space = text.lastIndexOf(' ');
    final amount = space < 0 ? text : text.substring(0, space);
    final currency = space < 0 ? '' : text.substring(space);
    final (fontSize, weight) = switch (size) {
      MoneySize.sm => (14.0, FontWeight.w500),
      MoneySize.md => (16.0, FontWeight.w600),
      MoneySize.lg => (24.0, FontWeight.w800),
      MoneySize.xl => (40.0, FontWeight.w800),
    };
    final base = TextStyle(
      fontFamily: size.index >= 2 ? wideFont : sansFont,
      fontFamilyFallback: ethiopicFallback,
      fontSize: fontSize,
      fontWeight: weight,
      color: color ?? c.ink,
      letterSpacing: size.index >= 2 ? fontSize * -0.02 : 0,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
    return Text.rich(
      TextSpan(
        style: base,
        children: [
          TextSpan(text: amount),
          TextSpan(
            text: currency,
            style: TextStyle(
              fontFamily: sansFont,
              fontFamilyFallback: ethiopicFallback,
              fontSize: math.max(13, fontSize * 0.5),
              fontWeight: size.index >= 2 ? FontWeight.w600 : FontWeight.w500,
              color: color ?? c.ink3,
              letterSpacing: 0,
            ),
          ),
        ],
      ),
      maxLines: 1,
      softWrap: false,
    );
  }
}

enum MoneySize { sm, md, lg, xl }

/// [MoneyText] that counts up to its amount when it first shows: for the one big figure on a
/// screen, so the eye lands on it. Whole birr only while counting; the last frame is the exact
/// amount, and screen readers hear only that.
class CountUpMoney extends StatelessWidget {
  const CountUpMoney(this.money, {super.key, this.size = MoneySize.xl, this.color});

  final MoneyResponse money;
  final MoneySize size;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final whole = int.tryParse(money.amount.split('.').first);
    if (!Motion.on(context) || whole == null || whole <= 0) return MoneyText(money, size: size, color: color);
    final locale = Localizations.maybeLocaleOf(context)?.languageCode ?? 'en';
    return Semantics(
      label: formatMoney(money, locale),
      child: ExcludeSemantics(
        child: TweenAnimationBuilder<double>(
          tween: Tween(begin: 0, end: 1),
          duration: const Duration(milliseconds: 700),
          curve: Curves.easeOutCubic,
          builder: (context, t, _) => MoneyText(
            t >= 1 ? money : MoneyResponse(amount: '${(whole * t).round()}', currency: money.currency),
            size: size,
            color: color,
          ),
        ),
      ),
    );
  }
}

/// A status word in its colour: `Active`, `Overdue`, `Recruiting`.
class StatusChip extends StatelessWidget {
  const StatusChip(this.status, {super.key});

  final String status;

  @override
  Widget build(BuildContext context) {
    final (fg, bg) = context.colors.tone(status);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: Space.s2, vertical: 2),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(99)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 6,
            height: 6,
            decoration: BoxDecoration(color: fg, shape: BoxShape.circle),
          ),
          const SizedBox(width: 6),
          Text(
            humanize(status),
            style: TextStyle(fontSize: 13, height: 16 / 13, fontWeight: FontWeight.w600, color: fg),
          ),
        ],
      ),
    );
  }
}

/// A surface with a hairline border that holds rows. Children are separated by dividers. On
/// paper it rests on a soft, wide shadow; in the dark theme it is lit from above instead.
class Panel extends StatelessWidget {
  const Panel({super.key, required this.children, this.padding = EdgeInsets.zero, this.divided = true});

  final List<Widget> children;
  final EdgeInsets padding;
  final bool divided;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final radius = BorderRadius.circular(Radii.lg);
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: radius,
        color: dark ? null : c.surface,
        gradient: dark
            ? LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [c.surface2, c.surface])
            : null,
        border: Border.all(color: c.line),
        boxShadow: Depth.rest(context),
      ),
      child: Material(
        type: MaterialType.transparency,
        shape: RoundedRectangleBorder(borderRadius: radius),
        clipBehavior: Clip.antiAlias,
        child: Padding(
          padding: padding,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (var i = 0; i < children.length; i++) ...[
                if (divided && i > 0) const Divider(indent: Space.s4, endIndent: Space.s4),
                children[i],
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// A tappable row: leading mark, title and details, trailing amount or chevron. A touch gives a
/// light tick and the chevron leans the way the row leads.
class ListRow extends StatefulWidget {
  const ListRow({super.key, required this.title, this.subtitle, this.leading, this.trailing, this.below, this.onTap});

  final Widget title;
  final Widget? subtitle;
  final Widget? leading;
  final Widget? trailing;
  final Widget? below;
  final VoidCallback? onTap;

  @override
  State<ListRow> createState() => _ListRowState();
}

class _ListRowState extends State<ListRow> {
  var _down = false;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final onTap = widget.onTap;
    return InkWell(
      onTap: onTap == null
          ? null
          : () {
              HapticFeedback.selectionClick();
              onTap();
            },
      onHighlightChanged: (v) => setState(() => _down = v),
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 60),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: Space.s4, vertical: Space.s3),
          child: Row(
            children: [
              if (widget.leading != null) ...[widget.leading!, const SizedBox(width: Space.s3)],
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    DefaultTextStyle.merge(style: t.titleSmall, child: widget.title),
                    if (widget.subtitle != null) ...[
                      const SizedBox(height: 2),
                      DefaultTextStyle.merge(style: t.bodySmall, child: widget.subtitle!),
                    ],
                    if (widget.below != null) ...[const SizedBox(height: Space.s2), widget.below!],
                  ],
                ),
              ),
              if (widget.trailing != null) ...[const SizedBox(width: Space.s3), widget.trailing!],
              if (onTap != null) ...[
                const SizedBox(width: Space.s1),
                AnimatedSlide(
                  offset: Offset(_down ? 0.25 : 0, 0),
                  duration: Motion.of(context, Motion.base),
                  curve: Motion.answer,
                  child: Icon(Icons.chevron_right, size: 20, color: context.colors.ink3),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// A square icon in a soft tint, used as a row's leading mark.
class LeadIcon extends StatelessWidget {
  const LeadIcon(this.icon, {super.key, this.tone});

  final IconData icon;
  final (Color, Color)? tone;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final (fg, bg) = tone ?? (c.accentText, c.accentSoft);
    return Container(
      width: 40,
      height: 40,
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(Radii.md)),
      child: Icon(icon, size: 20, color: fg),
    );
  }
}

const _avatarLight = [
  (Color(0xFFFFE08A), Color(0xFF4D3800)),
  (Color(0xFFFFD0C2), Color(0xFF7A2410)),
  (Color(0xFFCFE3FF), Color(0xFF173F7A)),
  (Color(0xFFCDEED8), Color(0xFF12492A)),
  (Color(0xFFE8D6FF), Color(0xFF4B2482)),
  (Color(0xFFD9DDE4), Color(0xFF30353F)),
];
const _avatarDark = [
  (Color(0xFF5A4407), Color(0xFFFFE08A)),
  (Color(0xFF5C2315), Color(0xFFFFC9BA)),
  (Color(0xFF1D3B66), Color(0xFFC3DBFF)),
  (Color(0xFF17442A), Color(0xFFBDEBCD)),
  (Color(0xFF422764), Color(0xFFDFC8FF)),
  (Color(0xFF3A3F49), Color(0xFFDFE3EA)),
];

/// The six member colours (disc, letters), the same as on the web.
(Color, Color) avatarTone(BuildContext context, int i) =>
    (Theme.of(context).brightness == Brightness.dark ? _avatarDark : _avatarLight)[i % 6];

/// Initials in a colour picked from the name, so a list is easy to scan: round for people,
/// [square] for Ekubs.
class Avatar extends StatelessWidget {
  const Avatar(this.name, {super.key, this.size = 40, this.square = false});

  final String name;
  final double size;
  final bool square;

  @override
  Widget build(BuildContext context) {
    final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    final initials = parts.isEmpty
        ? '?'
        : parts.length == 1
        ? parts.first.characters.first.toUpperCase()
        : '${parts.first.characters.first}${parts.last.characters.first}'.toUpperCase();
    final (bg, fg) = avatarTone(context, name.codeUnits.fold(0, (h, u) => (h * 31 + u) & 0x7fffffff));
    final dark = Theme.of(context).brightness == Brightness.dark;
    // A coin: lit from the upper left, a rim a shade darker, resting on a small shadow.
    return ExcludeSemantics(
      child: Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          shape: square ? BoxShape.rectangle : BoxShape.circle,
          borderRadius: square ? BorderRadius.circular(size * 0.3) : null,
          gradient: RadialGradient(
            center: const Alignment(-0.45, -0.55),
            radius: 1.15,
            colors: [Color.lerp(bg, Colors.white, dark ? 0.12 : 0.5)!, bg],
          ),
          border: Border.all(color: Color.lerp(bg, fg, dark ? 0.25 : 0.14)!),
          boxShadow: dark
              ? null
              : [BoxShadow(color: fg.withValues(alpha: 0.18), blurRadius: size * 0.2, offset: Offset(0, size * 0.08))],
        ),
        child: Text(
          initials,
          style: TextStyle(
            fontFamily: wideFont,
            fontFamilyFallback: ethiopicFallback,
            fontSize: size * 0.34,
            fontWeight: FontWeight.w800,
            letterSpacing: -0.3,
            color: fg,
          ),
        ),
      ),
    );
  }
}

/// A labelled figure: "Pot each round  10,000 birr"; [highlight] for the pot, on yellow.
class StatTile extends StatelessWidget {
  const StatTile({super.key, required this.label, required this.value, this.note, this.highlight = false});

  final String label;
  final Widget value;
  final String? note;
  final bool highlight;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    return Container(
      padding: const EdgeInsets.all(Space.s4),
      decoration: BoxDecoration(
        color: highlight ? c.gold : c.surface,
        border: Border.all(color: highlight ? c.gold : c.line),
        borderRadius: BorderRadius.circular(Radii.lg),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: t.bodySmall?.copyWith(color: highlight ? EkubColors.sunInk : c.ink3)),
          const SizedBox(height: Space.s1),
          value,
          if (note != null) ...[
            const SizedBox(height: 2),
            Text(note!, style: t.bodySmall?.copyWith(color: highlight ? EkubColors.sunInk : null)),
          ],
        ],
      ),
    );
  }
}

/// The yellow surface: the pot, or what to do now. Everything on it is ink, in both themes. It
/// is the one physical object on a screen: it leans under the finger, carries a faint banknote
/// engraving and casts a warm shadow.
class SunPanel extends StatelessWidget {
  const SunPanel({super.key, required this.child, this.padding = const EdgeInsets.all(Space.s5)});

  final Widget child;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final radius = BorderRadius.circular(Radii.xl);
    return TiltSurface(
      borderRadius: radius,
      child: Container(
        decoration: BoxDecoration(
          borderRadius: radius,
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [
              Color.lerp(c.gold, Colors.white, 0.16)!,
              c.gold,
              Color.lerp(c.gold, const Color(0xFFE09A00), 0.55)!,
            ],
            stops: const [0, 0.55, 1],
          ),
          boxShadow: [
            BoxShadow(
              color: dark ? Colors.black.withValues(alpha: 0.55) : const Color(0xFFB07F00).withValues(alpha: 0.34),
              blurRadius: 30,
              spreadRadius: -6,
              offset: const Offset(0, 16),
            ),
          ],
        ),
        child: ClipRRect(
          borderRadius: radius,
          child: Stack(
            children: [
              Positioned(
                right: -70,
                top: -80,
                child: Guilloche(color: EkubColors.sunInk.withValues(alpha: 0.075), size: 250),
              ),
              Padding(
                padding: padding,
                child: DefaultTextStyle.merge(
                  style: const TextStyle(color: EkubColors.sunInk),
                  child: child,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// The round line: one cell per round, in payout order. Paid-out rounds are ink with a tick, the
/// round in progress is lit, and the customer's own turn is ringed. The same drawing as on the
/// web (apps/web/src/components/track.tsx), made for a yellow surface.
class RoundTrack extends StatelessWidget {
  const RoundTrack({super.key, required this.total, required this.done, this.current, this.mine, required this.label});

  final int total, done;
  final int? current, mine;

  /// What the drawing says, for screen readers.
  final String label;

  /// Past this many rounds single cells get too small to read; the line turns into a bar.
  static const _maxCells = 24;

  @override
  Widget build(BuildContext context) {
    const ink = EkubColors.sunInk;
    const gap = 4.0;
    return Semantics(
      label: label,
      child: ExcludeSemantics(
        child: total > _maxCells
            ? ClipRRect(
                borderRadius: BorderRadius.circular(99),
                child: LinearProgressIndicator(
                  value: (current ?? done) / total,
                  minHeight: 12,
                  color: ink,
                  backgroundColor: ink.withValues(alpha: 0.14),
                ),
              )
            : LayoutBuilder(
                builder: (context, box) {
                  final perRow = total <= 8 ? total : math.max(6, (total / (total / 8).ceil()).ceil());
                  final w = (box.maxWidth - gap * (perRow - 1)) / perRow;
                  return Wrap(
                    spacing: gap,
                    runSpacing: gap,
                    children: [for (var n = 1; n <= total; n++) _cell(n, w - 0.01, ends: total <= 8)],
                  );
                },
              ),
      ),
    );
  }

  Widget _cell(int n, double width, {required bool ends}) {
    const ink = EkubColors.sunInk;
    final paid = n <= done, now = n == current;
    const round = Radius.circular(18), square = Radius.circular(Radii.sm);
    return Container(
      width: width,
      height: 36,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: paid
            ? ink
            : now
            ? Colors.white
            : ink.withValues(alpha: 0.1),
        border: n == mine ? Border.all(color: ink, width: 2) : null,
        borderRadius: BorderRadius.horizontal(
          left: ends && n == 1 ? round : square,
          right: ends && n == total ? round : square,
        ),
      ),
      child: paid
          ? const Icon(Icons.check, size: 18, color: Colors.white)
          : Text(
              '$n',
              style: TextStyle(
                fontSize: 14,
                height: 1,
                color: ink,
                fontWeight: n == mine || now ? FontWeight.w700 : FontWeight.w500,
              ),
            ),
    );
  }
}

/// A message in a tinted box: what happened and, if anything, what to do.
class NoticeBox extends StatelessWidget {
  const NoticeBox({super.key, required this.text, this.title, this.tone = NoticeTone.info, this.icon});

  final String text;
  final String? title;
  final NoticeTone tone;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final (fg, bg, defaultIcon) = switch (tone) {
      NoticeTone.info => (c.info, c.infoSoft, Icons.info_outline),
      NoticeTone.good => (c.good, c.goodSoft, Icons.check_circle_outline),
      NoticeTone.warn => (c.warn, c.warnSoft, Icons.schedule),
      NoticeTone.bad => (c.bad, c.badSoft, Icons.error_outline),
    };
    final t = Theme.of(context).textTheme;
    return Container(
      padding: const EdgeInsets.all(Space.s3),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(Radii.md)),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon ?? defaultIcon, size: 18, color: fg),
          const SizedBox(width: Space.s2),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (title != null) Text(title!, style: t.titleSmall?.copyWith(color: fg)),
                Text(text, style: t.bodyMedium?.copyWith(color: title == null ? fg : c.ink2)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

enum NoticeTone { info, good, warn, bad }

/// Nothing to show: an icon, a sentence and, if useful, the next step.
class EmptyState extends StatelessWidget {
  const EmptyState({super.key, required this.text, this.icon = Icons.inbox_outlined, this.body, this.action});

  final String text;
  final String? body;
  final IconData icon;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: Space.s6, vertical: Space.s8),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(color: c.sunken, shape: BoxShape.circle),
            child: Icon(icon, color: c.ink3, size: 22),
          ),
          const SizedBox(height: Space.s3),
          Text(text, style: t.titleSmall, textAlign: TextAlign.center),
          if (body != null) ...[
            const SizedBox(height: Space.s1),
            Text(body!, style: t.bodyMedium, textAlign: TextAlign.center),
          ],
          if (action != null) ...[const SizedBox(height: Space.s4), action!],
        ],
      ),
    );
  }
}

/// A progress bar for "3 of 4 members" or "2 of 6 rounds".
class Meter extends StatelessWidget {
  const Meter({super.key, required this.value, this.label});

  final double value;
  final String? label;

  @override
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: BorderRadius.circular(99),
    child: LinearProgressIndicator(value: value.clamp(0, 1), minHeight: 8, semanticsLabel: label),
  );
}
