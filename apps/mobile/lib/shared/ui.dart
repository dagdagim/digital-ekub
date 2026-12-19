import 'dart:math' as math;

import 'package:api_client/api_client.dart';
import 'package:material_ui/material_ui.dart';

import 'format.dart';
import 'theme/tokens.dart';

export 'theme/tokens.dart';

/// The brand mark: a ring of six members, one segment (whose turn it is) in gold, the pot in
/// the middle. The same drawing as the web's BrandMark.
class BrandMark extends StatelessWidget {
  const BrandMark({super.key, this.size = 28});

  final double size;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Semantics(
      label: 'Digital Ekub',
      child: CustomPaint(
        size: Size.square(size),
        painter: _BrandPainter(ring: c.accent, turn: c.gold),
      ),
    );
  }
}

class _BrandPainter extends CustomPainter {
  _BrandPainter({required this.ring, required this.turn});

  final Color ring;
  final Color turn;

  @override
  void paint(Canvas canvas, Size size) {
    final s = size.width / 28;
    final center = Offset(size.width / 2, size.height / 2);
    final rect = Rect.fromCircle(center: center, radius: 11 * s);
    const gap = 16 * math.pi / 180;
    const sweep = 2 * math.pi / 6 - gap;
    for (var i = 0; i < 6; i++) {
      final paint = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3 * s
        ..strokeCap = StrokeCap.round
        ..color = i == 0 ? turn : ring;
      canvas.drawArc(rect, -math.pi / 2 + gap / 2 + i * 2 * math.pi / 6, sweep, false, paint);
    }
    canvas.drawCircle(center, 3.6 * s, Paint()..color = ring);
  }

  @override
  bool shouldRepaint(_BrandPainter old) => old.ring != ring || old.turn != turn;
}

/// `2,500.00 ETB` with the currency set smaller. Reads as one string to screen readers and tests.
class MoneyText extends StatelessWidget {
  const MoneyText(this.money, {super.key, this.size = MoneySize.md, this.color});

  final MoneyResponse money;
  final MoneySize size;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final text = formatMoney(money);
    final space = text.lastIndexOf(' ');
    final amount = space < 0 ? text : text.substring(0, space);
    final currency = space < 0 ? '' : text.substring(space);
    final (fontSize, weight) = switch (size) {
      MoneySize.sm => (14.0, FontWeight.w500),
      MoneySize.md => (16.0, FontWeight.w600),
      MoneySize.lg => (24.0, FontWeight.w600),
      MoneySize.xl => (34.0, FontWeight.w600),
    };
    final base = TextStyle(
      fontSize: fontSize,
      fontWeight: weight,
      color: color ?? c.ink,
      letterSpacing: size.index >= 2 ? -0.4 : 0,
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
              fontSize: math.max(11, fontSize * 0.55),
              fontWeight: FontWeight.w500,
              color: color ?? c.ink3,
              letterSpacing: 0.4,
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
            style: TextStyle(fontSize: 12, height: 16 / 12, fontWeight: FontWeight.w500, color: fg),
          ),
        ],
      ),
    );
  }
}

/// A surface with a hairline border that holds rows. Children are separated by dividers.
class Panel extends StatelessWidget {
  const Panel({super.key, required this.children, this.padding = EdgeInsets.zero, this.divided = true});

  final List<Widget> children;
  final EdgeInsets padding;
  final bool divided;

  @override
  Widget build(BuildContext context) => Card(
    clipBehavior: Clip.antiAlias,
    child: Padding(
      padding: padding,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (var i = 0; i < children.length; i++) ...[
            if (divided && i > 0) const Divider(indent: Space.s4),
            children[i],
          ],
        ],
      ),
    ),
  );
}

/// A tappable row: leading mark, title and details, trailing amount or chevron.
class ListRow extends StatelessWidget {
  const ListRow({super.key, required this.title, this.subtitle, this.leading, this.trailing, this.below, this.onTap});

  final Widget title;
  final Widget? subtitle;
  final Widget? leading;
  final Widget? trailing;
  final Widget? below;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return InkWell(
      onTap: onTap,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 56),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: Space.s4, vertical: Space.s3),
          child: Row(
            children: [
              if (leading != null) ...[leading!, const SizedBox(width: Space.s3)],
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    DefaultTextStyle.merge(style: t.titleSmall, child: title),
                    if (subtitle != null) ...[
                      const SizedBox(height: 2),
                      DefaultTextStyle.merge(style: t.bodySmall, child: subtitle!),
                    ],
                    if (below != null) ...[const SizedBox(height: Space.s2), below!],
                  ],
                ),
              ),
              if (trailing != null) ...[const SizedBox(width: Space.s3), trailing!],
              if (onTap != null) ...[
                const SizedBox(width: Space.s1),
                Icon(Icons.chevron_right, size: 20, color: context.colors.ink3),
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

/// Initials in a muted tone picked from the name, so a member list is easy to scan.
class Avatar extends StatelessWidget {
  const Avatar(this.name, {super.key, this.size = 36});

  final String name;
  final double size;

  static const _tones = [
    (Color(0xFF1C5A43), Color(0xFFE2EDE7)),
    (Color(0xFF7A5414), Color(0xFFF6ECD9)),
    (Color(0xFF37566A), Color(0xFFE6EDF1)),
    (Color(0xFF7D3B2E), Color(0xFFF6E4DF)),
    (Color(0xFF4F4A6B), Color(0xFFEAE8F1)),
    (Color(0xFF4A5A2A), Color(0xFFEDF0E0)),
  ];

  @override
  Widget build(BuildContext context) {
    final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    final initials = parts.isEmpty
        ? '?'
        : parts.length == 1
        ? parts.first.characters.first.toUpperCase()
        : '${parts.first.characters.first}${parts.last.characters.first}'.toUpperCase();
    final hash = name.codeUnits.fold(0, (h, u) => (h * 31 + u) & 0x7fffffff);
    final (tone, tint) = _tones[hash % _tones.length];
    final dark = Theme.of(context).brightness == Brightness.dark;
    // In dark mode the tint becomes the text and a translucent tone the disc.
    final fg = dark ? tint : tone;
    final bg = dark ? tone.withValues(alpha: 0.55) : tint;
    return ExcludeSemantics(
      child: Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        decoration: BoxDecoration(color: bg, shape: BoxShape.circle),
        child: Text(
          initials,
          style: TextStyle(fontSize: size * 0.38, fontWeight: FontWeight.w600, color: fg),
        ),
      ),
    );
  }
}

/// A labelled figure: "Pot each round  10,000.00 ETB".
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
        color: highlight ? c.accentSoft : c.surface,
        border: Border.all(color: highlight ? c.accentSoft : c.line),
        borderRadius: BorderRadius.circular(Radii.lg),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: t.labelMedium?.copyWith(color: highlight ? c.accentText : c.ink3)),
          const SizedBox(height: Space.s1),
          value,
          if (note != null) ...[const SizedBox(height: 2), Text(note!, style: t.bodySmall)],
        ],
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
    child: LinearProgressIndicator(value: value.clamp(0, 1), minHeight: 6, semanticsLabel: label),
  );
}
