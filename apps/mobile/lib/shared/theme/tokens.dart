import 'package:material_ui/material_ui.dart';

/// Digital Ekub design tokens for Flutter. The same values as the web
/// (packages/web-kit/src/styles/tokens.css): cool paper, ink, and the yellow of the Meskel daisy.
/// Yellow ([gold]) is always the pot or whose turn it is, and always a surface with ink on it
/// ([sunInk]), never a text colour on white ([goldText] is). A 4/8 spacing grid.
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
    required this.goldText,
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
  final Color accent, accentInk, accentSoft, accentText, gold, goldSoft, goldText;
  final Color good, goodSoft, warn, warnSoft, bad, badSoft, info, infoSoft;

  static const light = EkubColors(
    canvas: Color(0xFFF1F2F4),
    surface: Color(0xFFFFFFFF),
    surface2: Color(0xFFF7F8F9),
    sunken: Color(0xFFE9EBEE),
    line: Color(0xFFE3E5E9),
    lineStrong: Color(0xFFC4C8D0),
    ink: Color(0xFF16181D),
    ink2: Color(0xFF444954),
    ink3: Color(0xFF5F6572),
    accent: Color(0xFF16181D),
    accentInk: Color(0xFFFFFFFF),
    accentSoft: Color(0xFFECEEF1),
    accentText: Color(0xFF16181D),
    gold: Color(0xFFFFC72C),
    goldSoft: Color(0xFFFFF1C9),
    goldText: Color(0xFF6E4F00),
    good: Color(0xFF17663A),
    goodSoft: Color(0xFFDFF3E6),
    warn: Color(0xFF8A4B00),
    warnSoft: Color(0xFFFFEBCF),
    bad: Color(0xFFB3261E),
    badSoft: Color(0xFFFCE4E1),
    info: Color(0xFF1F4E8C),
    infoSoft: Color(0xFFE2ECF9),
  );

  static const dark = EkubColors(
    canvas: Color(0xFF121317),
    surface: Color(0xFF1B1D22),
    surface2: Color(0xFF23262C),
    sunken: Color(0xFF0C0D10),
    line: Color(0xFF2C3037),
    lineStrong: Color(0xFF434854),
    ink: Color(0xFFF3F4F6),
    ink2: Color(0xFFC3C7CF),
    ink3: Color(0xFF9AA0AC),
    accent: Color(0xFFFFC72C),
    accentInk: Color(0xFF16181D),
    accentSoft: Color(0xFF2E2B20),
    accentText: Color(0xFFFFD457),
    gold: Color(0xFFFFC72C),
    goldSoft: Color(0xFF3A2F0D),
    goldText: Color(0xFFFFD457),
    good: Color(0xFF8FDCAE),
    goodSoft: Color(0xFF14301F),
    warn: Color(0xFFFFC078),
    warnSoft: Color(0xFF38260F),
    bad: Color(0xFFFF9B90),
    badSoft: Color(0xFF3D1B18),
    info: Color(0xFFA5C8F5),
    infoSoft: Color(0xFF182A42),
  );

  /// Ink on the yellow, in both themes.
  static const sunInk = Color(0xFF16181D);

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
  static const double sm = 6, md = 12, lg = 22;

  /// The hero cards: the pot, an Ekub pass.
  static const double xl = 28;
}

extension EkubThemeX on BuildContext {
  EkubColors get colors => Theme.of(this).extension<EkubColors>() ?? EkubColors.light;
}
