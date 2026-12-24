import 'package:flutter/foundation.dart' show defaultTargetPlatform;
import 'package:cupertino_ui/cupertino_ui.dart' show CupertinoPageTransitionsBuilder;
import 'package:material_ui/material_ui.dart';

import '../motion.dart';
import 'tokens.dart';

/// Type: Archivo, as on the web, with the wide cut for names and amounts. It has no Ethiopic
/// letters, so Amharic falls back to the platform's Noto Sans Ethiopic.
const sansFont = 'Archivo';
const wideFont = 'Archivo Wide';
const ethiopicFallback = ['Noto Sans Ethiopic', 'Nyala'];

ThemeData buildTheme(Brightness brightness) {
  final c = brightness == Brightness.dark ? EkubColors.dark : EkubColors.light;
  final scheme = ColorScheme(
    brightness: brightness,
    primary: c.accent,
    onPrimary: c.accentInk,
    primaryContainer: c.accentSoft,
    onPrimaryContainer: c.accentText,
    secondary: c.gold,
    onSecondary: EkubColors.sunInk,
    secondaryContainer: c.goldSoft,
    onSecondaryContainer: c.goldText,
    tertiary: c.info,
    onTertiary: c.surface,
    error: c.bad,
    onError: c.surface,
    errorContainer: c.badSoft,
    onErrorContainer: c.bad,
    surface: c.canvas,
    onSurface: c.ink,
    onSurfaceVariant: c.ink3,
    surfaceContainerLowest: c.surface,
    surfaceContainerLow: c.surface,
    surfaceContainer: c.surface,
    surfaceContainerHigh: c.surface2,
    surfaceContainerHighest: c.sunken,
    outline: c.lineStrong,
    outlineVariant: c.line,
    shadow: Colors.black,
    scrim: Colors.black54,
    inverseSurface: c.ink,
    onInverseSurface: c.canvas,
    inversePrimary: c.accentSoft,
  );

  TextStyle t(double size, double height, FontWeight w, Color color, {double spacing = 0, String family = sansFont}) =>
      TextStyle(
        fontFamily: family,
        fontSize: size,
        height: height / size,
        fontWeight: w,
        color: color,
        letterSpacing: spacing,
        fontFamilyFallback: ethiopicFallback,
      );

  final ours = TextTheme(
    displaySmall: t(36, 40, FontWeight.w800, c.ink, spacing: -0.7, family: wideFont),
    headlineMedium: t(28, 33, FontWeight.w800, c.ink, spacing: -0.5, family: wideFont),
    headlineSmall: t(22, 27, FontWeight.w800, c.ink, spacing: -0.3, family: wideFont),
    titleLarge: t(20, 26, FontWeight.w700, c.ink, spacing: -0.2, family: wideFont),
    titleMedium: t(18, 24, FontWeight.w700, c.ink),
    titleSmall: t(15, 20, FontWeight.w600, c.ink),
    bodyLarge: t(16, 24, FontWeight.w400, c.ink),
    bodyMedium: t(15, 21, FontWeight.w400, c.ink2),
    bodySmall: t(13, 18, FontWeight.w400, c.ink3),
    labelLarge: t(15, 20, FontWeight.w600, c.ink),
    labelMedium: t(12, 16, FontWeight.w500, c.ink2),
    labelSmall: t(12, 16, FontWeight.w500, c.ink3),
  );
  final typography = Typography.material2021(platform: defaultTargetPlatform);
  final text = (brightness == Brightness.dark ? typography.white : typography.black).merge(ours);

  final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.md));
  // Buttons are pills, a little taller than Material's, with the label set a touch wider.
  const pill = StadiumBorder();
  final buttonText = text.labelLarge?.copyWith(fontWeight: FontWeight.w700, letterSpacing: 0.1);
  const buttonSize = Size(64, 56);

  OutlineInputBorder border(Color color, [double width = 1]) => OutlineInputBorder(
    borderRadius: BorderRadius.circular(Radii.md),
    borderSide: BorderSide(color: color, width: width),
  );

  return ThemeData(
    useMaterial3: true,
    brightness: brightness,
    colorScheme: scheme,
    scaffoldBackgroundColor: c.canvas,
    textTheme: text,
    typography: typography,
    extensions: [c],
    visualDensity: VisualDensity.standard,
    splashFactory: InkRipple.splashFactory,
    // Android pages rise into place (shared/motion.dart); iOS keeps its own slide and swipe back.
    pageTransitionsTheme: const PageTransitionsTheme(
      builders: {TargetPlatform.android: RiseTransitions(), TargetPlatform.iOS: CupertinoPageTransitionsBuilder()},
    ),
    dividerTheme: DividerThemeData(color: c.line, thickness: 1, space: 1),
    appBarTheme: AppBarTheme(
      backgroundColor: c.canvas,
      foregroundColor: c.ink,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: text.titleLarge,
    ),
    cardTheme: CardThemeData(
      color: c.surface,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.lg),
        side: BorderSide(color: c.line),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: c.accent,
        foregroundColor: c.accentInk,
        disabledBackgroundColor: c.sunken,
        minimumSize: buttonSize,
        padding: const EdgeInsets.symmetric(horizontal: Space.s6),
        shape: pill,
        textStyle: buttonText,
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: c.ink,
        backgroundColor: c.surface,
        minimumSize: buttonSize,
        side: BorderSide(color: c.lineStrong),
        padding: const EdgeInsets.symmetric(horizontal: Space.s6),
        shape: pill,
        textStyle: buttonText,
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: c.accentText,
        minimumSize: const Size(48, 44),
        shape: shape,
        textStyle: buttonText,
      ),
    ),
    floatingActionButtonTheme: FloatingActionButtonThemeData(
      backgroundColor: c.accent,
      foregroundColor: c.accentInk,
      elevation: 0,
      highlightElevation: 0,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.lg)),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: c.surface,
      isDense: false,
      contentPadding: const EdgeInsets.symmetric(horizontal: Space.s4, vertical: 14),
      border: border(c.lineStrong),
      enabledBorder: border(c.lineStrong),
      focusedBorder: border(c.accent, 2),
      errorBorder: border(c.bad),
      focusedErrorBorder: border(c.bad, 2),
      labelStyle: text.bodyMedium,
      floatingLabelStyle: text.labelMedium?.copyWith(color: c.accentText),
      hintStyle: text.bodyLarge?.copyWith(color: c.ink3),
      helperStyle: text.bodySmall,
      errorStyle: text.bodySmall?.copyWith(color: c.bad, fontWeight: FontWeight.w500),
      counterStyle: text.bodySmall,
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: c.surface,
      surfaceTintColor: Colors.transparent,
      indicatorColor: c.gold,
      elevation: 0,
      height: 72,
      labelTextStyle: WidgetStateProperty.resolveWith(
        (s) => text.labelMedium?.copyWith(
          color: s.contains(WidgetState.selected) ? c.ink : c.ink3,
          fontWeight: s.contains(WidgetState.selected) ? FontWeight.w600 : FontWeight.w500,
        ),
      ),
      iconTheme: WidgetStateProperty.resolveWith(
        (s) => IconThemeData(color: s.contains(WidgetState.selected) ? EkubColors.sunInk : c.ink3, size: 24),
      ),
    ),
    tabBarTheme: TabBarThemeData(
      labelColor: c.ink,
      unselectedLabelColor: c.ink3,
      labelStyle: text.titleSmall,
      unselectedLabelStyle: text.titleSmall?.copyWith(fontWeight: FontWeight.w500),
      indicatorColor: c.accent,
      indicatorSize: TabBarIndicatorSize.label,
      dividerColor: c.line,
      tabAlignment: TabAlignment.start,
    ),
    listTileTheme: ListTileThemeData(
      iconColor: c.ink3,
      textColor: c.ink,
      titleTextStyle: text.titleSmall,
      subtitleTextStyle: text.bodySmall,
      contentPadding: const EdgeInsets.symmetric(horizontal: Space.s4),
      minVerticalPadding: Space.s3,
    ),
    chipTheme: ChipThemeData(
      backgroundColor: c.sunken,
      side: BorderSide.none,
      labelStyle: text.labelMedium,
      shape: const StadiumBorder(),
      padding: const EdgeInsets.symmetric(horizontal: Space.s2),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: c.ink,
      contentTextStyle: text.bodyMedium?.copyWith(color: c.canvas),
      actionTextColor: c.accentSoft,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      insetPadding: const EdgeInsets.fromLTRB(Space.s4, 0, Space.s4, Space.s4),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: c.surface,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.xl)),
      titleTextStyle: text.titleLarge,
      contentTextStyle: text.bodyMedium,
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: c.surface,
      surfaceTintColor: Colors.transparent,
      showDragHandle: true,
      dragHandleColor: c.lineStrong,
      dragHandleSize: const Size(40, 4),
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(Radii.xl))),
    ),
    bannerTheme: MaterialBannerThemeData(
      backgroundColor: c.warnSoft,
      contentTextStyle: text.bodyMedium?.copyWith(color: c.warn),
    ),
    progressIndicatorTheme: ProgressIndicatorThemeData(
      color: c.accent,
      linearTrackColor: c.sunken,
      circularTrackColor: Colors.transparent,
      // Pull to refresh: ink on a yellow disc on paper, yellow on a raised disc in the dark.
      refreshBackgroundColor: brightness == Brightness.dark ? c.surface2 : c.gold,
    ),
    checkboxTheme: CheckboxThemeData(
      fillColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? c.accent : null),
      side: BorderSide(color: c.lineStrong, width: 1.5),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.sm)),
    ),
    segmentedButtonTheme: SegmentedButtonThemeData(
      style: ButtonStyle(
        backgroundColor: WidgetStateProperty.resolveWith(
          (s) => s.contains(WidgetState.selected) ? c.accentSoft : c.surface,
        ),
        foregroundColor: WidgetStateProperty.resolveWith(
          (s) => s.contains(WidgetState.selected) ? c.accentText : c.ink2,
        ),
        side: WidgetStatePropertyAll(BorderSide(color: c.lineStrong)),
      ),
    ),
    switchTheme: SwitchThemeData(
      trackColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? c.accent : c.sunken),
    ),
  );
}
