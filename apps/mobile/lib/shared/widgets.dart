import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../app/providers.dart';
import '../l10n/app_localizations.dart';
import 'errors.dart';
export 'ui.dart';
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
        child: Center(child: SizedBox.square(dimension: 28, child: CircularProgressIndicator(strokeWidth: 2.5))),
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
              Expanded(
                child: Semantics(header: true, child: Text(title, style: Theme.of(context).textTheme.titleMedium)),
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
