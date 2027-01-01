import 'dart:async';
import 'dart:io';

import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../l10n/app_localizations.dart';
import '../../shared/cadence.dart';
import '../../shared/format.dart';
import '../../shared/theme/theme.dart' show wideFont;
import '../../shared/widgets.dart';
import '../data.dart';
import '../home/home_screen.dart' show EvidenceView;
import 'money_record.dart' show confirmedByText;
import 'sheet_csv.dart';

/// Hands a finished CSV file to the phone's share sheet (Excel, Sheets, Files, Telegram…).
/// Replaced in tests.
final csvSharerProvider = Provider<Future<void> Function(String name, String csv)>(
  (ref) => (name, csv) async {
    final dir = await getTemporaryDirectory();
    final file = File('${dir.path}/$name.csv');
    await file.writeAsString(csv, flush: true);
    await SharePlus.instance.share(
      ShareParams(
        files: [XFile(file.path, mimeType: 'text/csv')],
        subject: name,
      ),
    );
  },
);

String stateText(AppLocalizations l, String s) => switch (s) {
  'PAID' => l.sheetStatePaid,
  'CHECKING' => l.sheetStateChecking,
  'LATE' => l.sheetStateLate,
  'DUE' => l.sheetStateDue,
  'UPCOMING' => l.sheetStateUpcoming,
  'EXCUSED' => l.sheetStateExcused,
  'REJECTED' => l.sheetStateRejected,
  _ => s,
};

String _nowWord(AppLocalizations l, String frequency) => switch (frequency) {
  'DAILY' => l.sheetNowToday,
  'WEEKLY' => l.sheetNowWeek,
  'BIWEEKLY' => l.sheetNowTwoWeeks,
  'MONTHLY' => l.sheetNowMonth,
  _ => l.sheetNow,
};

enum _Filter {
  all({}),
  paid({'PAID'}),
  checking({'CHECKING'}),
  late({'LATE', 'REJECTED'}),
  unpaid({'DUE', 'LATE', 'REJECTED'});

  const _Filter(this.states);
  final Set<String> states;
}

String _short(DateTime t, String locale, {bool time = false}) {
  final d = t.toLocal();
  String two(int n) => n.toString().padLeft(2, '0');
  final day = locale == 'om' ? '${d.day}/${d.month}' : DateFormat('d MMM', locale).format(d);
  return time ? '$day ${two(d.hour)}:${two(d.minute)}' : day;
}

String _plain(MoneyResponse m) => formatMoney(m).replaceAll(' birr', '').replaceAll(' ብር', '');

/// The organizer's book: a row per member, a box per round for the Ekub's whole life. A box ticks
/// and turns green by itself once the organizer answers Yes; the round being paid now stands out.
class PaymentSheetScreen extends ConsumerStatefulWidget {
  const PaymentSheetScreen({super.key, required this.groupId});

  final String groupId;

  @override
  ConsumerState<PaymentSheetScreen> createState() => _PaymentSheetScreenState();
}

class _PaymentSheetScreenState extends ConsumerState<PaymentSheetScreen> {
  Timer? _poll;
  int? _round;
  String _who = '';
  _Filter _filter = _Filter.all;
  bool _ticks = false;
  Map<String, String>? _seen;
  Set<String> _fresh = const {};

  static String _key(String m, num r, [num i = 1]) => '$m:$r:$i';

  @override
  void initState() {
    super.initState();
    // Boxes turn green while the table is open: look again every 30 seconds.
    _poll = Timer.periodic(const Duration(seconds: 30), (_) => ref.invalidate(paymentSheetProvider(widget.groupId)));
    ref.listenManual(paymentSheetProvider(widget.groupId), (_, next) {
      final d = next.value;
      if (d == null) return;
      final before = _seen;
      final fresh = <String>{
        for (final c in d.cells)
          if (c.state == 'PAID' &&
              (before == null
                  ? c.roundNumber == d.currentRound
                  : before[_key(c.membershipId, c.roundNumber, c.installmentNumber)] != 'PAID'))
            _key(c.membershipId, c.roundNumber, c.installmentNumber),
      };
      setState(() {
        _fresh = fresh;
        _seen = {for (final c in d.cells) _key(c.membershipId, c.roundNumber, c.installmentNumber): c.state};
      });
    }, fireImmediately: true);
  }

  @override
  void dispose() {
    _poll?.cancel();
    super.dispose();
  }

  Future<void> _download(PaymentSheetResponse d, List<SheetRound> rounds, List<SheetMember> members) async {
    final l = context.l10n;
    final messenger = ScaffoldMessenger.of(context);
    final stamp = DateFormat('yyyy-MM-dd HH:mm');
    final csv = sheetCsv(
      rounds,
      members,
      d.cells,
      CsvWords(
        member: l.sheetMember,
        turn: l.sheetTurn,
        round: (n, due) => l.sheetCsvRound('$n', due),
        state: (s) => stateText(l, s),
        id: l.sheetCsvId,
        by: l.sheetCsvBy,
        confirmed: l.sheetConfirmedRow,
        date: (t) => stamp.format(t.toLocal()),
        payment: (n, i, due) => l.csvPaymentColumn(
          '$n',
          '${paymentOfRound(l, d.group.frequency, i, d.group.paymentsPerRound.toInt())}, ${l.roundPayBy} $due',
        ),
      ),
      paymentsPerRound: d.group.paymentsPerRound.toInt(),
    );
    final name = d.group.name
        .replaceAll(RegExp(r'[^\p{L}\p{N}]+', unicode: true), '-')
        .replaceAll(RegExp(r'^-|-$'), '');
    try {
      await ref.read(csvSharerProvider)('${name.isEmpty ? 'ekub' : name}-payments', csv);
    } on Object catch (_) {
      messenger.showSnackBar(SnackBar(content: Text(l.sheetShareFailed)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final sheet = ref.watch(paymentSheetProvider(widget.groupId));
    final d = sheet.value;
    final rounds = d == null
        ? const <SheetRound>[]
        : [
            for (final r in d.rounds)
              if (_round == null || r.roundNumber == _round) r,
          ];
    final members = d == null ? const <SheetMember>[] : _members(d, rounds);
    return Scaffold(
      appBar: AppBar(
        title: Text(l.sheetTitle),
        actions: [
          if (d != null && d.rounds.isNotEmpty)
            IconButton(
              key: const Key('sheet.download'),
              tooltip: l.sheetDownload,
              icon: const Icon(Icons.file_download_outlined),
              onPressed: () => _download(d, rounds, members),
            ),
        ],
      ),
      body: AsyncBody(
        value: sheet,
        onRetry: () => ref.invalidate(paymentSheetProvider(widget.groupId)),
        isEmpty: (d) => d.rounds.isEmpty,
        empty: EmptyState(icon: Icons.grid_on_outlined, text: l.sheetNoRounds, body: l.sheetNoRoundsBody),
        data: (d) => RefreshIndicator(
          onRefresh: () => ref.refresh(paymentSheetProvider(widget.groupId).future),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(Space.s4, Space.s3, Space.s4, Space.s8),
            children: [
              _NowCard(d),
              const SizedBox(height: Space.s4),
              _tools(context, d),
              const SizedBox(height: Space.s3),
              _Grid(
                d: d,
                rounds: rounds,
                members: members,
                ticks: _ticks,
                fresh: _fresh,
                dimOutside: _filter == _Filter.all ? null : _filter.states,
              ),
              const SizedBox(height: Space.s3),
              const _Legend(),
              const SizedBox(height: Space.s2),
              Text(l.sheetHint, style: Theme.of(context).textTheme.bodySmall?.copyWith(color: context.colors.ink3)),
            ],
          ),
        ),
      ),
    );
  }

  List<SheetMember> _members(PaymentSheetResponse d, List<SheetRound> rounds) {
    final shown = {for (final r in rounds) r.roundNumber};
    final needle = _who.trim().toLowerCase();
    return [
      for (final m in d.members)
        if ((needle.isEmpty || m.displayName.toLowerCase().contains(needle)) &&
            (_filter == _Filter.all ||
                d.cells.any(
                  (c) =>
                      c.membershipId == m.membershipId &&
                      shown.contains(c.roundNumber) &&
                      _filter.states.contains(c.state),
                )))
          m,
    ];
  }

  Widget _tools(BuildContext context, PaymentSheetResponse d) {
    final l = context.l10n;
    final now = _nowWord(l, d.group.frequency);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: DropdownButtonFormField<int?>(
                key: const Key('sheet.round'),
                initialValue: _round,
                isExpanded: true,
                decoration: InputDecoration(labelText: l.rounds, isDense: true),
                items: [
                  DropdownMenuItem(value: null, child: Text(l.sheetEveryRound)),
                  for (final r in d.rounds)
                    DropdownMenuItem(
                      value: r.roundNumber.toInt(),
                      child: Text(
                        '${l.roundNumber('${r.roundNumber}')}${r.roundNumber == d.currentRound ? ' ($now)' : ''}',
                      ),
                    ),
                ],
                onChanged: (v) => setState(() => _round = v),
              ),
            ),
            const SizedBox(width: Space.s3),
            Expanded(
              child: TextField(
                key: const Key('sheet.who'),
                decoration: InputDecoration(
                  labelText: l.sheetMemberHint,
                  isDense: true,
                  prefixIcon: const Icon(Icons.search, size: 18),
                ),
                onChanged: (v) => setState(() => _who = v),
              ),
            ),
          ],
        ),
        const SizedBox(height: Space.s3),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              for (final f in _Filter.values) ...[
                ChoiceChip(
                  key: Key('sheet.filter.${f.name}'),
                  label: Text(switch (f) {
                    _Filter.all => l.sheetFilterAll,
                    _Filter.paid => l.sheetStatePaid,
                    _Filter.checking => l.sheetStateChecking,
                    _Filter.late => l.sheetStateLate,
                    _Filter.unpaid => l.sheetStateDue,
                  }),
                  selected: _filter == f,
                  onSelected: (_) => setState(() => _filter = f),
                ),
                const SizedBox(width: Space.s2),
              ],
              FilterChip(
                key: const Key('sheet.ticks'),
                label: Text(l.sheetTicksOnly),
                selected: _ticks,
                onSelected: (v) => setState(() => _ticks = v),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// This round, on the yellow: when it is due, who gets the pot, and how many have paid.
class _NowCard extends StatelessWidget {
  const _NowCard(this.d);

  final PaymentSheetResponse d;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    final now = d.rounds.where((r) => r.roundNumber == d.currentRound).firstOrNull;
    if (now == null) return const SizedBox.shrink();
    final k = d.group.paymentsPerRound.toInt();
    final pay = _nowPayment(d);
    final cells = d.cells.where((c) => c.roundNumber == now.roundNumber && c.installmentNumber == pay);
    final due = k > 1 ? (cells.firstOrNull?.dueAt ?? now.dueAt) : now.dueAt;
    int count(Set<String> s) => cells.where((c) => s.contains(c.state)).length;
    const ink = EkubColors.sunInk;
    Widget pill(String n, String word, {bool strong = false}) => Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      decoration: BoxDecoration(
        color: strong ? ink : ink.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text.rich(
        TextSpan(
          children: [
            TextSpan(
              text: n,
              style: const TextStyle(fontWeight: FontWeight.w800, fontFeatures: [FontFeature.tabularFigures()]),
            ),
            TextSpan(text: ' $word'),
          ],
        ),
        style: t.bodySmall?.copyWith(color: strong ? const Color(0xFFFFC72C) : ink),
      ),
    );
    return Container(
      key: const Key('sheet.now'),
      padding: const EdgeInsets.all(Space.s5),
      decoration: BoxDecoration(color: const Color(0xFFFFC72C), borderRadius: BorderRadius.circular(Radii.lg)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '${_nowWord(l, d.group.frequency)}, ${l.sheetRoundOf('${now.roundNumber}', '${d.rounds.length}')}'
            '${k > 1 ? ' · ${paymentOfRound(l, d.group.frequency, pay, k)}' : ''}',
            style: t.labelLarge?.copyWith(color: ink),
          ),
          const SizedBox(height: 2),
          Text(
            l.sheetPayBy(formatDateTime(due, locale)),
            style: t.titleLarge?.copyWith(color: ink, fontFamily: wideFont),
          ),
          if (now.receiver != null) Text(l.sheetPotTo(now.receiver!), style: t.bodyMedium?.copyWith(color: ink)),
          const SizedBox(height: Space.s3),
          Wrap(
            spacing: Space.s2,
            runSpacing: Space.s2,
            children: [
              pill('${count({'PAID'})}', l.sheetCountPaid, strong: true),
              pill('${count({'CHECKING'})}', l.sheetCountChecking),
              pill('${count({'LATE', 'REJECTED'})}', l.sheetCountLate),
              pill('${count({'DUE'})}', l.sheetCountDue),
            ],
          ),
          const SizedBox(height: Space.s3),
          Text.rich(
            TextSpan(
              children: [
                TextSpan(
                  text: formatMoney(now.confirmed, locale),
                  style: const TextStyle(fontWeight: FontWeight.w800),
                ),
                TextSpan(text: ' / ${formatMoney(now.expected, locale)}'),
              ],
            ),
            style: t.titleSmall?.copyWith(color: ink),
          ),
        ],
      ),
    );
  }
}

const _nameW = 128.0;

class _Grid extends StatefulWidget {
  const _Grid({
    required this.d,
    required this.rounds,
    required this.members,
    required this.ticks,
    required this.fresh,
    required this.dimOutside,
  });

  final PaymentSheetResponse d;
  final List<SheetRound> rounds;
  final List<SheetMember> members;
  final bool ticks;
  final Set<String> fresh;
  final Set<String>? dimOutside;

  @override
  State<_Grid> createState() => _GridState();
}

class _GridState extends State<_Grid> {
  final _h = ScrollController();
  bool _placed = false;

  double get _cellW => widget.ticks ? 60 : 118;
  double get _cellH => widget.ticks ? 48 : 96;
  int get _k => widget.d.group.paymentsPerRound.toInt().clamp(1, 12);

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_placed || !_h.hasClients) return;
      final i = widget.rounds.indexWhere((r) => r.roundNumber == widget.d.currentRound);
      final span = _cellW * _k;
      if (i > 0) _h.jumpTo((i * span - _cellW).clamp(0, _h.position.maxScrollExtent));
      _placed = true;
    });
  }

  @override
  void dispose() {
    _h.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    final d = widget.d;
    final at = {for (final x in d.cells) '${x.membershipId}:${x.roundNumber}:${x.installmentNumber}': x};
    final k = _k;
    final pay = _nowPayment(d);
    // Several payments a round: the round's head spans its payments, a row of payments under it.
    const payH = 40.0;
    final roundH = widget.ticks ? 76.0 : 96.0;
    final headH = roundH + (k > 1 ? payH : 0);
    const footH = 50.0;
    final line = BorderSide(color: c.line);
    final now = _nowWord(l, d.group.frequency);

    Widget nameCell(Widget child, double h) => Container(
      width: _nameW,
      height: h,
      padding: const EdgeInsets.symmetric(horizontal: Space.s3),
      alignment: Alignment.centerLeft,
      decoration: BoxDecoration(
        color: c.surface,
        border: Border(
          bottom: line,
          right: BorderSide(color: c.lineStrong),
        ),
      ),
      child: child,
    );

    return Container(
      key: const Key('sheet.grid'),
      decoration: BoxDecoration(
        border: Border.all(color: c.lineStrong),
        borderRadius: BorderRadius.circular(Radii.md),
        color: c.surface,
      ),
      clipBehavior: Clip.antiAlias,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Column(
            children: [
              nameCell(Text(l.sheetMember, style: t.labelMedium?.copyWith(color: c.ink2)), headH),
              for (final m in widget.members)
                nameCell(
                  Row(
                    children: [
                      if (m.position != null)
                        SizedBox(
                          width: 22,
                          child: Text('${m.position}', style: t.bodySmall?.copyWith(color: c.ink3)),
                        ),
                      Expanded(
                        child: Text(m.displayName, maxLines: 2, overflow: TextOverflow.ellipsis, style: t.labelLarge),
                      ),
                    ],
                  ),
                  _cellH,
                ),
              if (widget.members.isEmpty) nameCell(const SizedBox.shrink(), _cellH),
              nameCell(Text(l.sheetConfirmedRow, style: t.labelMedium?.copyWith(color: c.ink2)), footH),
            ],
          ),
          Expanded(
            child: SingleChildScrollView(
              controller: _h,
              scrollDirection: Axis.horizontal,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      for (final r in widget.rounds)
                        _RoundHead(
                          r: r,
                          isNow: r.roundNumber == d.currentRound,
                          nowWord: now,
                          width: _cellW * k,
                          height: roundH,
                          locale: locale,
                          compact: widget.ticks,
                        ),
                    ],
                  ),
                  if (k > 1)
                    Row(
                      children: [
                        for (final r in widget.rounds)
                          for (var i = 1; i <= k; i++)
                            _PayHead(
                              number: i,
                              due: d.cells
                                  .where((x) => x.roundNumber == r.roundNumber && x.installmentNumber == i)
                                  .firstOrNull
                                  ?.dueAt,
                              label: paymentOfRound(l, d.group.frequency, i, k),
                              isNow: r.roundNumber == d.currentRound && i == pay,
                              roundStart: i == 1,
                              width: _cellW,
                              height: payH,
                              locale: locale,
                            ),
                      ],
                    ),
                  for (final m in widget.members)
                    Row(
                      children: [
                        for (final r in widget.rounds)
                          for (var i = 1; i <= k; i++)
                            _Box(
                              cell: at['${m.membershipId}:${r.roundNumber}:$i'],
                              round: r,
                              member: m,
                              width: _cellW,
                              height: _cellH,
                              ticks: widget.ticks,
                              fresh: widget.fresh.contains('${m.membershipId}:${r.roundNumber}:$i'),
                              dimOutside: widget.dimOutside,
                              payment: k > 1 ? paymentOfRound(l, d.group.frequency, i, k) : null,
                              roundStart: k > 1 && i == 1,
                            ),
                      ],
                    ),
                  if (widget.members.isEmpty)
                    SizedBox(
                      height: _cellH,
                      child: Padding(
                        padding: const EdgeInsets.all(Space.s4),
                        child: Text(l.sheetNobody, style: t.bodySmall?.copyWith(color: c.ink2)),
                      ),
                    ),
                  Row(
                    children: [
                      for (final r in widget.rounds)
                        Container(
                          width: _cellW * k,
                          height: footH,
                          padding: const EdgeInsets.symmetric(horizontal: 8),
                          alignment: Alignment.centerLeft,
                          decoration: BoxDecoration(
                            border: Border(
                              top: BorderSide(color: c.lineStrong, width: 2),
                              right: line,
                            ),
                          ),
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                _plain(r.confirmed),
                                style: t.labelMedium?.copyWith(
                                  fontWeight: FontWeight.w800,
                                  color: r.confirmed.amount == r.expected.amount ? c.good : c.ink,
                                ),
                              ),
                              if (!widget.ticks)
                                Text('/ ${_plain(r.expected)}', style: t.labelSmall?.copyWith(color: c.ink3)),
                            ],
                          ),
                        ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _RoundHead extends StatelessWidget {
  const _RoundHead({
    required this.r,
    required this.isNow,
    required this.nowWord,
    required this.width,
    required this.height,
    required this.locale,
    required this.compact,
  });

  final SheetRound r;
  final bool isNow;
  final String nowWord;
  final double width, height;
  final String locale;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final ink = isNow ? EkubColors.sunInk : null;
    return Container(
      width: width,
      height: height,
      padding: const EdgeInsets.fromLTRB(8, 6, 8, 6),
      alignment: Alignment.bottomLeft,
      decoration: BoxDecoration(
        color: isNow ? const Color(0xFFFFC72C) : c.surface,
        border: Border(
          bottom: BorderSide(color: isNow ? EkubColors.sunInk : c.lineStrong),
          right: BorderSide(color: c.line),
        ),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (isNow)
            Text(
              nowWord,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: t.labelSmall?.copyWith(color: ink, fontWeight: FontWeight.w800),
            ),
          Text(
            '${r.roundNumber}',
            style: t.titleMedium?.copyWith(
              color: ink ?? (r.status == 'COMPLETED' ? c.ink3 : c.ink),
              fontWeight: FontWeight.w800,
            ),
          ),
          Text(_short(r.dueAt, locale), maxLines: 1, style: t.labelSmall?.copyWith(color: ink ?? c.ink2)),
          if (!compact && r.receiver != null)
            Text(
              r.receiver!,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: t.labelSmall?.copyWith(color: ink ?? c.ink2),
            ),
        ],
      ),
    );
  }
}

/// The payment of this round that is open now: the latest one no longer waiting to open.
int _nowPayment(PaymentSheetResponse d) {
  var n = 1;
  for (final c in d.cells) {
    if (c.roundNumber == d.currentRound && c.state != 'UPCOMING' && c.installmentNumber > n) {
      n = c.installmentNumber.toInt();
    }
  }
  return n;
}

/// One payment under its round: its number and the day it is due; the open one is yellow.
class _PayHead extends StatelessWidget {
  const _PayHead({
    required this.number,
    required this.due,
    required this.label,
    required this.isNow,
    required this.roundStart,
    required this.width,
    required this.height,
    required this.locale,
  });

  final int number;
  final DateTime? due;
  final String label;
  final bool isNow, roundStart;
  final double width, height;
  final String locale;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final ink = isNow ? EkubColors.sunInk : c.ink2;
    return Tooltip(
      message: label,
      child: Semantics(
        label: label,
        excludeSemantics: true,
        child: Container(
          width: width,
          height: height,
          padding: const EdgeInsets.symmetric(horizontal: 8),
          alignment: Alignment.centerLeft,
          decoration: BoxDecoration(
            color: isNow ? const Color(0xFFFFE08A) : c.sunken,
            border: Border(
              left: roundStart ? BorderSide(color: c.lineStrong, width: 1.5) : BorderSide.none,
              right: BorderSide(color: c.line),
              bottom: BorderSide(color: isNow ? EkubColors.sunInk : c.lineStrong),
            ),
          ),
          child: Row(
            children: [
              Text(
                '$number',
                style: t.labelLarge?.copyWith(
                  color: ink,
                  fontWeight: FontWeight.w800,
                  fontFeatures: const [FontFeature.tabularFigures()],
                ),
              ),
              if (due != null) ...[
                const SizedBox(width: 6),
                Flexible(
                  child: Text(
                    _short(due!, locale),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: t.labelSmall?.copyWith(color: ink),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _Box extends StatelessWidget {
  const _Box({
    required this.cell,
    required this.round,
    required this.member,
    required this.width,
    required this.height,
    required this.ticks,
    required this.fresh,
    required this.dimOutside,
    this.payment,
    this.roundStart = false,
  });

  final SheetCell? cell;
  final SheetRound round;
  final SheetMember member;
  final double width, height;
  final bool ticks, fresh;
  final Set<String>? dimOutside;

  /// "Week 2 of 4" when members pay several times a round.
  final String? payment;

  /// The first payment of a round: a firmer line on its left keeps each round together.
  final bool roundStart;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    final x = cell;
    final start = roundStart ? BorderSide(color: c.lineStrong, width: 1.5) : BorderSide.none;
    final border = Border(
      left: start,
      right: BorderSide(color: c.line),
      bottom: BorderSide(color: c.line),
    );
    if (x == null) {
      return Container(
        width: width,
        height: height,
        decoration: BoxDecoration(color: c.sunken, border: border),
      );
    }
    final (bg, fg) = switch (x.state) {
      'PAID' => (c.goodSoft, c.good),
      'CHECKING' => (c.warnSoft, c.warn),
      'LATE' || 'REJECTED' => (c.badSoft, c.bad),
      _ => (c.surface, c.ink3),
    };
    final dim = dimOutside != null && !dimOutside!.contains(x.state);
    final label =
        '${member.displayName}, ${l.roundNumber('${round.roundNumber}')}${payment == null ? '' : ', $payment'}: ${stateText(l, x.state)}';
    final by = x.confirmedBy;
    final mark = switch (x.state) {
      'PAID' => _Tick(color: fg, animate: fresh),
      'CHECKING' => Icon(Icons.schedule_rounded, size: 15, color: fg),
      'LATE' || 'REJECTED' => Icon(Icons.error_outline_rounded, size: 15, color: fg),
      _ => const SizedBox.shrink(),
    };
    return Opacity(
      opacity: dim ? 0.3 : 1,
      child: Semantics(
        button: true,
        label: label,
        excludeSemantics: true,
        child: Material(
          color: Colors.transparent,
          child: InkWell(
            key: Key(
              'sheet.cell.${member.membershipId}.${round.roundNumber}${payment == null ? '' : '.${x.installmentNumber}'}',
            ),
            onTap: () => _details(context, x),
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 700),
              curve: Curves.easeOutCubic,
              width: width,
              height: height,
              padding: const EdgeInsets.fromLTRB(8, 6, 6, 6),
              decoration: BoxDecoration(
                color: bg,
                border: (x.state == 'LATE' || x.state == 'REJECTED')
                    ? Border(
                        left: BorderSide(color: fg, width: 3),
                        right: BorderSide(color: c.line),
                        bottom: BorderSide(color: c.line),
                      )
                    : border,
              ),
              child: x.state == 'UPCOMING'
                  ? CustomPaint(painter: _Dots(c.lineStrong))
                  : ticks
                  ? Center(child: mark)
                  : Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            mark,
                            if (x.state == 'PAID' ||
                                x.state == 'CHECKING' ||
                                x.state == 'LATE' ||
                                x.state == 'REJECTED')
                              const SizedBox(width: 4),
                            Flexible(
                              child: Text(
                                x.amount != null ? _plain(x.amount!) : '—',
                                maxLines: 1,
                                style: t.labelLarge?.copyWith(color: fg, fontWeight: FontWeight.w700),
                              ),
                            ),
                          ],
                        ),
                        if (x.paidAt != null) _line(t, c.ink2, _short(x.paidAt!, locale, time: true)),
                        if (x.externalReference != null) _line(t, c.ink, x.externalReference!.toUpperCase()),
                        if (x.state == 'PAID' && by != null)
                          _line(t, c.ink2, switch (by.role) {
                            'OWN_SHARE' => l.sheetOwnShare,
                            'PLATFORM' => l.sheetStaff,
                            _ => by.displayName ?? '',
                          }, icon: x.hasEvidence ? Icons.image_outlined : null),
                        if (x.state != 'PAID') _line(t, fg, stateText(l, x.state), bold: true),
                      ],
                    ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _line(TextTheme t, Color color, String text, {bool bold = false, IconData? icon}) => Row(
    children: [
      Flexible(
        child: Text(
          text,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: t.labelSmall?.copyWith(color: color, fontWeight: bold ? FontWeight.w700 : null),
        ),
      ),
      if (icon != null) ...[const SizedBox(width: 3), Icon(icon, size: 11, color: color)],
    ],
  );

  void _details(BuildContext context, SheetCell x) => showModalBottomSheet<void>(
    context: context,
    showDragHandle: true,
    isScrollControlled: true,
    builder: (_) => _Details(cell: x, round: round, member: member, payment: payment),
  );
}

class _Details extends StatelessWidget {
  const _Details({required this.cell, required this.round, required this.member, this.payment});

  final SheetCell cell;
  final SheetRound round;
  final SheetMember member;
  final String? payment;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    final by = cell.state == 'PAID' ? confirmedByText(l, cell.confirmedBy) : null;
    final tone = switch (cell.state) {
      'PAID' => c.good,
      'CHECKING' => c.warn,
      'LATE' || 'REJECTED' => c.bad,
      _ => c.ink2,
    };
    Widget fact(String k, String v) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 120,
            child: Text(k, style: t.bodyMedium?.copyWith(color: c.ink2)),
          ),
          Expanded(
            child: Text(v, style: t.bodyMedium?.copyWith(fontWeight: FontWeight.w600)),
          ),
        ],
      ),
    );
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(Space.s5, 0, Space.s5, Space.s6),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(member.displayName, style: t.titleLarge),
            Text(
              '${l.roundNumber('${round.roundNumber}')}${payment == null ? '' : ' · $payment'}, ${stateText(l, cell.state)}',
              key: const Key('sheet.detail.state'),
              style: t.titleSmall?.copyWith(color: tone),
            ),
            const SizedBox(height: Space.s3),
            fact(l.sheetToPay, formatMoney(cell.amountDue, locale)),
            fact(l.dueAt, formatDateTime(payment == null ? round.graceEndsAt : cell.dueAt, locale)),
            if (cell.amount != null) fact(l.sheetPaidAmount, formatMoney(cell.amount!, locale)),
            if (cell.paidAt != null) fact(l.sheetSentOn, formatDateTime(cell.paidAt!, locale)),
            if (cell.externalReference != null) fact(l.confirmReference, cell.externalReference!.toUpperCase()),
            if (by != null)
              fact(l.sheetChecked, cell.confirmedAt == null ? by : '$by\n${formatDateTime(cell.confirmedAt!, locale)}'),
            if (cell.rejectionReason != null) fact(l.sheetReason, cell.rejectionReason!),
            if (cell.hasEvidence && cell.contributionId != null) ...[
              const SizedBox(height: Space.s3),
              EvidenceView(cell.contributionId!),
            ],
          ],
        ),
      ),
    );
  }
}

/// A pen tick, drawn rather than shown, so a box turning green reads like a mark in a book.
class _Tick extends StatelessWidget {
  const _Tick({required this.color, required this.animate});

  final Color color;
  final bool animate;

  @override
  Widget build(BuildContext context) {
    final reduce = MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    if (!animate || reduce) return CustomPaint(size: const Size(18, 18), painter: _TickPainter(1, color));
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: const Duration(milliseconds: 650),
      curve: const Interval(0.3, 1, curve: Curves.easeOutCubic),
      builder: (_, v, _) => CustomPaint(size: const Size(18, 18), painter: _TickPainter(v, color)),
    );
  }
}

class _TickPainter extends CustomPainter {
  _TickPainter(this.progress, this.color);

  final double progress;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final s = size.width / 20;
    final path = Path()
      ..moveTo(3.5 * s, 10.5 * s)
      ..lineTo(8 * s, 15 * s)
      ..lineTo(16.5 * s, 5 * s);
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.6 * s
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    final out = Path();
    for (final m in path.computeMetrics()) {
      out.addPath(m.extractPath(0, m.length * progress), Offset.zero);
    }
    canvas.drawPath(out, paint);
  }

  @override
  bool shouldRepaint(_TickPainter old) => old.progress != progress || old.color != color;
}

/// Not due yet: a faint dot grid, like the unruled part of the page.
class _Dots extends CustomPainter {
  _Dots(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()..color = color.withValues(alpha: 0.5);
    for (var x = 4.0; x < size.width; x += 8) {
      for (var y = 4.0; y < size.height; y += 8) {
        canvas.drawCircle(Offset(x, y), 0.9, p);
      }
    }
  }

  @override
  bool shouldRepaint(_Dots old) => old.color != color;
}

class _Legend extends StatelessWidget {
  const _Legend();

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    Widget item(Color bg, Color edge, String text) => Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 14,
          height: 14,
          decoration: BoxDecoration(
            color: bg,
            border: Border.all(color: edge),
            borderRadius: BorderRadius.circular(3),
          ),
        ),
        const SizedBox(width: 6),
        Text(text, style: t.bodySmall?.copyWith(color: c.ink2)),
      ],
    );
    return Wrap(
      spacing: Space.s4,
      runSpacing: Space.s2,
      children: [
        item(c.goodSoft, c.good, l.sheetLegendPaid),
        item(c.warnSoft, c.warn, l.sheetLegendChecking),
        item(c.badSoft, c.bad, l.sheetLegendLate),
        item(c.surface, c.lineStrong, l.sheetStateDue),
        item(c.surface, c.line, l.sheetStateUpcoming),
      ],
    );
  }
}
