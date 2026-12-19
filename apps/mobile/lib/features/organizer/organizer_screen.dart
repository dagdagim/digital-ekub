import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../shared/widgets.dart';
import '../data.dart';

/// The organiser's overview. The API does not type this response yet, so it is shown as
/// labelled values; reports and detailed tools stay in the web app.
class OrganizerScreen extends ConsumerWidget {
  const OrganizerScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    return Scaffold(
      appBar: AppBar(title: Text(l.organizerDashboard)),
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(organizerDashboardProvider),
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            const OfflineBanner(),
            AsyncBody(
              value: ref.watch(organizerDashboardProvider),
              onRetry: () => ref.invalidate(organizerDashboardProvider),
              data: (d) => JsonView(d),
            ),
            const SizedBox(height: Space.s4),
            NoticeBox(text: l.reportsOnWeb),
          ],
        ),
      ),
    );
  }
}

/// A readable view of untyped JSON: maps as label/value rows, lists as cards.
class JsonView extends StatelessWidget {
  const JsonView(this.value, {super.key});

  final Object? value;

  @override
  Widget build(BuildContext context) {
    final v = value;
    if (v is Map) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final e in v.entries)
            if (e.value is Map || e.value is List)
              Section(title: _label('${e.key}'), child: JsonView(e.value))
            else
              Facts([(_label('${e.key}'), _scalar(e.value))]),
        ],
      );
    }
    if (v is List) {
      return Column(
        children: [
          for (final item in v)
            Padding(
              padding: const EdgeInsets.only(bottom: Space.s2),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: Space.s4, vertical: Space.s2),
                  child: JsonView(item),
                ),
              ),
            ),
        ],
      );
    }
    return Text(_scalar(v));
  }

  static String _scalar(Object? v) => v == null ? '–' : (v is String ? v : jsonEncode(v));

  /// `memberCount` → `Member count`.
  static String _label(String key) {
    final spaced = key.replaceAllMapped(RegExp('([a-z])([A-Z])'), (m) => '${m[1]} ${m[2]!.toLowerCase()}');
    return spaced.isEmpty ? spaced : spaced[0].toUpperCase() + spaced.substring(1);
  }
}
