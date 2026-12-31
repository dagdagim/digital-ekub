import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../app/providers.dart';
import '../l10n/app_localizations.dart';
import 'errors.dart';
import 'upload.dart';
export 'glyphs.dart';
export 'guide.dart';
export 'motion.dart';
export 'pay_providers.dart';
export 'ui.dart';
import 'glyphs.dart';
import 'motion.dart' show EnterUp;
import 'theme/theme.dart' show wideFont;
import 'ui.dart';

extension L10nX on BuildContext {
  AppLocalizations get l10n => AppLocalizations.of(this);
}

/// Loading, error (with retry), empty and data states for one async value.
class AsyncBody<T> extends StatelessWidget {
  const AsyncBody({super.key, required this.value, required this.data, this.onRetry, this.isEmpty, this.empty});

  final AsyncValue<T> value;
  final Widget Function(T data) data;
  final VoidCallback? onRetry;
  final bool Function(T data)? isEmpty;

  /// What to show when [isEmpty] says there is nothing; a plain "Nothing here yet." otherwise.
  final Widget? empty;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    return value.when(
      skipLoadingOnRefresh: true,
      data: (d) => (isEmpty?.call(d) ?? false) ? (empty ?? EmptyState(text: l.emptyList)) : data(d),
      loading: () => const Padding(
        padding: EdgeInsets.all(Space.s8),
        child: Center(child: BrandLoader(size: 44)),
      ),
      error: (e, _) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: Space.s6, vertical: Space.s8),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.cloud_off_outlined, color: c.ink3, size: 28),
            const SizedBox(height: Space.s3),
            Text(problemText(l, e), textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodyMedium),
            if (onRetry != null) ...[
              const SizedBox(height: Space.s4),
              OutlinedButton.icon(onPressed: onRetry, icon: const Icon(Icons.refresh, size: 18), label: Text(l.retry)),
            ],
          ],
        ),
      ),
    );
  }
}

/// The top of a main screen: a large title in the wide cut, an optional small line above it and
/// the screen's actions on the right. It scrolls away with the page.
class LargeHeader extends StatelessWidget {
  const LargeHeader({super.key, required this.title, this.eyebrow, this.actions = const []});

  final String title;
  final String? eyebrow;
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final dark = Theme.of(context).brightness == Brightness.dark;
    return SafeArea(
      bottom: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(Space.s5, Space.s4, Space.s2, Space.s1),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (eyebrow != null) ...[
                    Text(
                      eyebrow!,
                      style: t.labelLarge?.copyWith(
                        color: dark ? context.colors.goldText : const Color(0xFF8A6400),
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: Space.s1),
                  ],
                  EnterUp(
                    child: Semantics(
                      header: true,
                      child: Text(
                        title,
                        style: t.headlineMedium?.copyWith(fontSize: 30, height: 1.1, letterSpacing: -0.8),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            ...actions,
          ],
        ),
      ),
    );
  }
}

/// A titled section of a screen.
class Section extends StatelessWidget {
  const Section({super.key, required this.title, required this.child, this.trailing});

  final String title;
  final Widget child;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(Space.s4, Space.s6, Space.s4, 0),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 32),
          child: Row(
            children: [
              // A short gold rule before the title, like a chapter mark.
              Container(
                width: 14,
                height: 2.5,
                margin: const EdgeInsets.only(right: Space.s3),
                decoration: BoxDecoration(
                  color: Theme.of(context).brightness == Brightness.dark
                      ? context.colors.gold
                      : const Color(0xFFE0A800),
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
              Expanded(
                child: Semantics(
                  header: true,
                  child: Text(
                    title,
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                      fontFamily: wideFont,
                      fontSize: 17,
                      fontWeight: FontWeight.w800,
                      letterSpacing: -0.2,
                    ),
                  ),
                ),
              ),
              ?trailing,
            ],
          ),
        ),
        const SizedBox(height: Space.s2),
        child,
      ],
    ),
  );
}

/// Label and value rows, separated by hairlines.
class Facts extends StatelessWidget {
  const Facts(this.rows, {super.key});

  final List<(String, String)> rows;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    return Column(
      children: [
        for (var i = 0; i < rows.length; i++)
          Container(
            padding: const EdgeInsets.symmetric(vertical: Space.s2),
            decoration: BoxDecoration(
              border: i == rows.length - 1 ? null : Border(bottom: BorderSide(color: c.line)),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Text(rows[i].$1, style: t.bodyMedium?.copyWith(color: c.ink3)),
                ),
                const SizedBox(width: Space.s3),
                Expanded(
                  flex: 2,
                  child: Text(
                    rows[i].$2,
                    style: t.bodyMedium?.copyWith(
                      color: c.ink,
                      fontWeight: FontWeight.w500,
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

/// Shows that the API cannot be reached and the screen shows saved data.
class OfflineBanner extends ConsumerWidget {
  const OfflineBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (ref.watch(reachableProvider)) return const SizedBox.shrink();
    final c = context.colors;
    return Semantics(
      liveRegion: true,
      child: Container(
        color: c.warnSoft,
        padding: const EdgeInsets.symmetric(horizontal: Space.s4, vertical: Space.s3),
        child: Row(
          children: [
            Icon(Icons.cloud_off_outlined, size: 18, color: c.warn),
            const SizedBox(width: Space.s2),
            Expanded(
              child: Text(
                context.l10n.offlineBanner,
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: c.warn),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Runs a command from a button: shows the outcome as a snack bar and returns whether it
/// worked. Failures never throw out of the button.
Future<bool> runCommand(BuildContext context, Future<void> Function() action, {String? done}) async {
  final messenger = ScaffoldMessenger.of(context);
  final l = context.l10n;
  try {
    await action();
    if (done != null) messenger.showSnackBar(SnackBar(content: Text(done)));
    return true;
  } on Object catch (e) {
    messenger.showSnackBar(SnackBar(content: Text(problemText(l, e))));
    return false;
  }
}

/// Asks before something that cannot be undone; true when the customer agrees.
Future<bool> confirmDialog(
  BuildContext context,
  String title,
  String body, {
  bool danger = false,
  String? action,
}) async {
  final l = context.l10n;
  final c = context.colors;
  final yes = await showDialog<bool>(
    context: context,
    builder: (d) => AlertDialog(
      title: Text(title),
      content: Text(body),
      actions: [
        TextButton(onPressed: () => Navigator.of(d).pop(false), child: Text(l.cancel)),
        FilledButton(
          key: const Key('dialog.confirm'),
          style: danger ? FilledButton.styleFrom(backgroundColor: c.bad, foregroundColor: Colors.white) : null,
          onPressed: () => Navigator.of(d).pop(true),
          child: Text(action ?? l.confirm),
        ),
      ],
    ),
  );
  return yes ?? false;
}

/// Asks for a short text (a reason, a message); null when cancelled.
Future<String?> askText(
  BuildContext context, {
  required String title,
  required String label,
  String? body,
  String? initial,
  int minLength = 1,
  int maxLength = 500,
  int lines = 3,
  String? action,
  bool optional = false,
}) => showDialog<String>(
  context: context,
  builder: (_) => _TextDialog(
    title: title,
    label: label,
    body: body,
    initial: initial,
    minLength: optional ? 0 : minLength,
    maxLength: maxLength,
    lines: lines,
    action: action,
  ),
);

class _TextDialog extends StatefulWidget {
  const _TextDialog({
    required this.title,
    required this.label,
    this.body,
    this.initial,
    required this.minLength,
    required this.maxLength,
    required this.lines,
    this.action,
  });

  final String title, label;
  final String? body, initial, action;
  final int minLength, maxLength, lines;

  @override
  State<_TextDialog> createState() => _TextDialogState();
}

class _TextDialogState extends State<_TextDialog> {
  late final _text = TextEditingController(text: widget.initial ?? '');

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final ok = _text.text.trim().length >= widget.minLength;
    return AlertDialog(
      title: Text(widget.title),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (widget.body != null) ...[Text(widget.body!), const SizedBox(height: Space.s3)],
            TextField(
              key: const Key('dialog.text'),
              controller: _text,
              autofocus: true,
              minLines: widget.lines > 1 ? 2 : 1,
              maxLines: widget.lines,
              maxLength: widget.maxLength,
              onChanged: (_) => setState(() {}),
              decoration: InputDecoration(
                labelText: widget.label,
                helperText: widget.minLength > 1 ? l.atLeastChars(widget.minLength) : null,
              ),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.of(context).pop(), child: Text(l.cancel)),
        FilledButton(
          key: const Key('dialog.send'),
          onPressed: ok ? () => Navigator.of(context).pop(_text.text.trim()) : null,
          child: Text(widget.action ?? l.send),
        ),
      ],
    );
  }
}

/// Opens a web address in the browser; says so when the phone cannot.
Future<void> openLink(BuildContext context, String url) async {
  final messenger = ScaffoldMessenger.of(context);
  final text = context.l10n.linkFailed;
  final uri = Uri.tryParse(url);
  final ok = uri != null && await launchUrl(uri, mode: LaunchMode.externalApplication);
  if (!ok) messenger.showSnackBar(SnackBar(content: Text(text)));
}

/// The customer's words for an upload that did not finish.
String uploadProblemText(AppLocalizations l, Object e) => e is UploadException
    ? switch (e.failure) {
        UploadFailure.type => l.uploadType,
        UploadFailure.size => l.uploadSize,
        UploadFailure.transfer => l.uploadTransfer,
        UploadFailure.slow => l.uploadSlow,
        UploadFailure.rejected => switch (e.reason) {
          'TYPE_MISMATCH' || 'MALFORMED' || 'TRAILING_DATA' => l.uploadUnreadable,
          'SIZE_MISMATCH' || 'HASH_MISMATCH' => l.uploadIncomplete,
          'TOO_LARGE' => l.uploadSize,
          'MALWARE' || 'ACTIVE_CONTENT' || 'EMBEDDED_CONTENT' => l.uploadUnsafe,
          _ => l.uploadRejected,
        },
      }
    : problemText(l, e);

/// A small pill: an icon and a word, in a colour pair.
class Pill extends StatelessWidget {
  const Pill(this.text, {super.key, this.icon, this.glyph, this.tone});

  final String text;
  final IconData? icon;

  /// One of the app's own icons, in place of [icon].
  final Glyph? glyph;
  final (Color, Color)? tone;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final (fg, bg) = tone ?? (c.ink2, c.sunken);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: Space.s2, vertical: 3),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(99)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (glyph != null) ...[
            GlyphIcon(glyph!, size: 14, color: fg),
            const SizedBox(width: 4),
          ] else if (icon != null) ...[
            Icon(icon, size: 13, color: fg),
            const SizedBox(width: 4),
          ],
          Flexible(
            child: Text(
              text,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: fg),
            ),
          ),
        ],
      ),
    );
  }
}

/// A choice among a few answers, each with a line that explains it (the web's radio cards).
class ChoiceCards<T> extends StatelessWidget {
  const ChoiceCards({
    super.key,
    required this.value,
    required this.options,
    required this.onChanged,
    this.disabled = const {},
  });

  final T value;
  final List<(T, String, String?)> options;
  final ValueChanged<T> onChanged;

  /// Options shown but not offered yet: greyed out, they cannot be picked.
  final Set<T> disabled;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    return Column(
      children: [
        for (final (key, label, body) in options)
          Padding(
            padding: const EdgeInsets.only(bottom: Space.s2),
            child: Opacity(
              opacity: disabled.contains(key) ? 0.55 : 1,
              child: Semantics(
                selected: key == value,
                enabled: !disabled.contains(key),
                button: true,
                child: Material(
                  color: key == value ? c.goldSoft : c.surface,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(Radii.md),
                    side: BorderSide(color: key == value ? c.gold : c.line, width: key == value ? 2 : 1),
                  ),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(Radii.md),
                    onTap: disabled.contains(key) ? null : () => onChanged(key),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: Space.s3, vertical: Space.s3),
                      child: Row(
                        children: [
                          Icon(
                            key == value ? Icons.radio_button_checked : Icons.radio_button_off,
                            size: 20,
                            color: key == value ? c.ink : c.ink3,
                          ),
                          const SizedBox(width: Space.s3),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(label, style: t.titleSmall),
                                if (body != null) Text(body, style: t.bodySmall),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}
