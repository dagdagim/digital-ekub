import 'package:material_ui/material_ui.dart';

/// Digital Ekub design tokens for Flutter. The same values as the web
/// (packages/web-kit/src/styles/tokens.css): warm paper neutrals, one evergreen accent, muted
/// status colours, gold only for the brand mark and "your turn", a 4/8 spacing grid.
@immutable
class EkubColors extends ThemeExtension<EkubColors> {
  const EkubColors({
    required this.canvas,
    required this.surface,
    required this.surface2,
    required this.sunken,
    required this.line,
    required this.lineStrong,
    required this.ink,
    required this.ink2,
    required this.ink3,
    required this.accent,
    required this.accentInk,
    required this.accentSoft,
    required this.accentText,
    required this.gold,
    required this.goldSoft,
    required this.good,
    required this.goodSoft,
    required this.warn,
    required this.warnSoft,
    required this.bad,
    required this.badSoft,
    required this.info,
    required this.infoSoft,
  });

  final Color canvas, surface, surface2, sunken, line, lineStrong, ink, ink2, ink3;
  final Color accent, accentInk, accentSoft, accentText, gold, goldSoft;
  final Color good, goodSoft, warn, warnSoft, bad, badSoft, info, infoSoft;

  static const light = EkubColors(
    canvas: Color(0xFFF5F3EE),
    surface: Color(0xFFFFFFFF),
    surface2: Color(0xFFFAF9F6),
    sunken: Color(0xFFEEEBE4),
    line: Color(0xFFE3DFD6),
    lineStrong: Color(0xFFCBC5B8),
    ink: Color(0xFF1A1E1B),
    ink2: Color(0xFF454B46),
    ink3: Color(0xFF676D68),
    accent: Color(0xFF1C5A43),
    accentInk: Color(0xFFFFFFFF),
    accentSoft: Color(0xFFE2EDE7),
    accentText: Color(0xFF17513C),
    gold: Color(0xFFA8741C),
    goldSoft: Color(0xFFF6ECD9),
    good: Color(0xFF1F6A43),
    goodSoft: Color(0xFFE1F0E6),
    warn: Color(0xFF855000),
    warnSoft: Color(0xFFFAEFD7),
    bad: Color(0xFFA22E1E),
    badSoft: Color(0xFFFAE6E1),
    info: Color(0xFF37566A),
    infoSoft: Color(0xFFE6EDF1),
  );

  static const dark = EkubColors(
    canvas: Color(0xFF111412),
    surface: Color(0xFF181C19),
    surface2: Color(0xFF1E231F),
    sunken: Color(0xFF0D100E),
    line: Color(0xFF2A302C),
    lineStrong: Color(0xFF3D453F),
    ink: Color(0xFFECEEE9),
    ink2: Color(0xFFC0C5BE),
    ink3: Color(0xFF979E96),
    accent: Color(0xFF6CC19A),
    accentInk: Color(0xFF0A1912),
    accentSoft: Color(0xFF1B3328),
    accentText: Color(0xFF8AD3B0),
    gold: Color(0xFFD9A54A),
    goldSoft: Color(0xFF33280F),
    good: Color(0xFF8FD3AC),
    goodSoft: Color(0xFF17301F),
    warn: Color(0xFFE9BE6A),
    warnSoft: Color(0xFF33280F),
    bad: Color(0xFFF29A8A),
    badSoft: Color(0xFF3A1B16),
    info: Color(0xFFA3BFD0),
    infoSoft: Color(0xFF1A2730),
  );

  /// Status words get a colour pair (foreground, background), as on the web (format.ts tone()).
  (Color, Color) tone(String status) {
    if (RegExp(
      r'^(ACTIVE|APPROVED|EXECUTED|CONFIRMED|COMPLETED|SUCCEEDED|SETTLED|MATCHED|RESOLVED|READY|VERIFIED|CLEAN|SENT|PASSED|BALANCED)$',
    ).hasMatch(status)) {
      return (good, goodSoft);
    }
    if (RegExp(
      r'^(FAILED|REJECTED|SUSPENDED|LOCKED|CRITICAL|DEFAULTED|CANCELLED|REVOKED|EXPIRED|DELETED|TERMINATED|UNBALANCED)$',
    ).hasMatch(status)) {
      return (bad, badSoft);
    }
    if (RegExp(
      r'^(PENDING.*|OPEN|ESCALATED|OVERDUE|DUE|NEEDS_REVIEW|HIGH|AWAITING_INFO|UNRESOLVED|QUEUED|RUNNING|SUBMITTED)$',
    ).hasMatch(status)) {
      return (warn, warnSoft);
    }
    if (RegExp(r'^(ASSIGNED|UNDER_REVIEW|IN_REVIEW|ACKNOWLEDGED|PROCESSING|MEDIUM|RECRUITING|SCHEDULED)$')
        .hasMatch(status)) {
      return (info, infoSoft);
    }
    return (ink2, sunken);
  }

  @override
  EkubColors copyWith() => this;

  @override
  EkubColors lerp(ThemeExtension<EkubColors>? other, double t) => t < 0.5 ? this : (other as EkubColors? ?? this);
}

/// The 4/8 spacing grid.
abstract final class Space {
  static const double s1 = 4, s2 = 8, s3 = 12, s4 = 16, s5 = 20, s6 = 24, s8 = 32, s10 = 40, s12 = 48;
}

abstract final class Radii {
  static const double sm = 4, md = 6, lg = 10;
}

extension EkubThemeX on BuildContext {
  EkubColors get colors => Theme.of(this).extension<EkubColors>() ?? EkubColors.light;
}
