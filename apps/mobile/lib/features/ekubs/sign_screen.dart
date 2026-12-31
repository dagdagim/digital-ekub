import 'dart:async';
import 'dart:ui' as ui;

import 'package:api_client/api_client.dart';
import 'package:dio/dio.dart' show Dio;
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/providers.dart';
import '../../core/auth/device.dart';
import '../../core/net/problem.dart';
import '../../shared/errors.dart';
import '../../shared/format.dart';
import '../../shared/upload.dart';
import '../../shared/widgets.dart';
import '../../shared/words.dart';
import '../data.dart';

/// Long enough to be a mark made on purpose, not a stray tap (logical pixels of ink).
const minInk = 60.0;

/// The signed copies of an Ekub's agreement: the member's own, or everyone's for the organizer.
final signaturesProvider = FutureProvider.autoDispose.family<List<AgreementSignatureResponse>, String>(
  (ref, id) => sessionApi(ref).signatures.list(id: id),
);

/// Signing the Ekub's agreement: draw a signature, then type the code sent by SMS. Signing
/// confirms the member's place.
class SignScreen extends ConsumerStatefulWidget {
  const SignScreen({
    super.key,
    required this.groupId,
    required this.name,
    required this.agreementHash,
    @visibleForTesting this.storage,
  });

  final String groupId;
  final String name;

  /// The fingerprint of the agreement the member read.
  final String agreementHash;

  /// The client for the storage upload; a bare one by default.
  final Dio? storage;

  @override
  ConsumerState<SignScreen> createState() => _SignScreenState();
}

class _SignScreenState extends ConsumerState<SignScreen> {
  final _strokes = <List<Offset>>[];
  final _code = TextEditingController();
  final _padKey = GlobalKey();
  double _ink = 0;
  String? _fileId;
  ChallengeResponse? _challenge;
  String? _idempotencyKey;
  bool _busy = false;
  String? _error;
  Timer? _tick;

  bool get _signed => _ink >= minInk;

  @override
  void dispose() {
    _code.dispose();
    _tick?.cancel();
    super.dispose();
  }

  /// The drawing as a PNG, twice the screen size so it stays sharp in the signed PDF.
  Future<Uint8List> _png() async {
    final size = (_padKey.currentContext!.findRenderObject()! as RenderBox).size;
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder)..scale(2);
    SignaturePainter(_strokes, EkubColors.sunInk).paint(canvas, size);
    final image = await recorder.endRecording().toImage((size.width * 2).round(), (size.height * 2).round());
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    image.dispose();
    return bytes!.buffer.asUint8List();
  }

  Future<void> _sendCode() async {
    final api = ref.read(apiProvider);
    final l = context.l10n;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      _fileId ??= await uploadFile(
        api,
        PickedFile(bytes: await _png(), contentType: 'image/png', name: 'signature.png'),
        'SIGNATURE',
        storage: widget.storage,
      );
      final c = await api.signatures.sendCode(id: widget.groupId);
      if (!mounted) return;
      setState(() => _challenge = c);
      _tick?.cancel();
      _tick = Timer.periodic(const Duration(seconds: 1), (t) {
        if (!mounted || DateTime.now().isAfter(c.resendAvailableAt)) t.cancel();
        if (mounted) setState(() {});
      });
    } on UploadException catch (e) {
      setState(() => _error = uploadProblemText(l, e));
    } on Object catch (e) {
      setState(() => _error = problemText(l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _sign() async {
    final hash = widget.agreementHash;
    final c = _challenge;
    if (c == null || _fileId == null) return;
    final l = context.l10n;
    final messenger = ScaffoldMessenger.of(context);
    final nav = Navigator.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    _idempotencyKey ??= newUuid();
    try {
      await ref
          .read(apiProvider)
          .signatures
          .sign(
            id: widget.groupId,
            idempotencyKey: _idempotencyKey!,
            body: SignAgreementDto(
              agreementHash: hash,
              signatureFileId: _fileId!,
              challengeId: c.challengeId,
              code: _code.text,
            ),
          );
      ref
        ..invalidate(ekubProvider(widget.groupId))
        ..invalidate(myEkubsProvider)
        ..invalidate(membersProvider(widget.groupId))
        ..invalidate(signaturesProvider(widget.groupId));
      messenger.showSnackBar(SnackBar(content: Text(l.signDone)));
      nav.pop(true);
    } on Object catch (e) {
      // A wrong code can be typed again with the same attempt; anything else starts a new one.
      if (ApiProblem.from(e).code != 'OTP_INVALID') _idempotencyKey = null;
      if (mounted) setState(() => _error = problemText(l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _clear() => setState(() {
    _strokes.clear();
    _ink = 0;
    _fileId = null;
  });

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final challenge = _challenge;
    final wait = challenge == null ? 0 : challenge.resendAvailableAt.difference(DateTime.now()).inSeconds + 1;
    return Scaffold(
      appBar: AppBar(title: Text(l.signTitle)),
      body: ListView(
        padding: const EdgeInsets.all(Space.s4),
        children: [
          Text(widget.name, style: t.titleMedium),
          const SizedBox(height: Space.s2),
          Text(challenge == null ? l.signHint : l.signCodeHint, style: t.bodyMedium),
          const SizedBox(height: Space.s4),
          if (challenge == null) ...[
            Semantics(
              label: _signed ? l.signPadDone : l.signPadEmpty,
              child: Container(
                key: const Key('sign.pad'),
                height: 200,
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(Radii.md),
                  border: Border.all(color: c.lineStrong),
                ),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(Radii.md),
                  child: GestureDetector(
                    onPanStart: (d) => setState(() => _strokes.add([d.localPosition])),
                    onPanUpdate: (d) => setState(() {
                      final line = _strokes.last;
                      _ink += (d.localPosition - line.last).distance;
                      line.add(d.localPosition);
                      _fileId = null;
                    }),
                    child: CustomPaint(
                      key: _padKey,
                      painter: SignaturePainter(_strokes, EkubColors.sunInk),
                      size: Size.infinite,
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(height: Space.s2),
            Row(
              children: [
                Expanded(child: Text(l.signLine, style: t.bodySmall)),
                TextButton(
                  key: const Key('sign.clear'),
                  onPressed: _strokes.isEmpty ? null : _clear,
                  child: Text(l.clear),
                ),
              ],
            ),
            const SizedBox(height: Space.s3),
            FilledButton(
              key: const Key('sign.sendCode'),
              onPressed: _signed && !_busy ? _sendCode : null,
              child: Text(l.signSendCode),
            ),
          ] else ...[
            TextField(
              key: const Key('sign.code'),
              controller: _code,
              keyboardType: TextInputType.number,
              autofillHints: const [AutofillHints.oneTimeCode],
              maxLength: 6,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              decoration: InputDecoration(labelText: l.signCodeLabel),
              onChanged: (_) => setState(() {}),
            ),
            const SizedBox(height: Space.s3),
            FilledButton(
              key: const Key('sign.submit'),
              onPressed: _code.text.length == 6 && !_busy ? _sign : null,
              child: Text(l.signSubmit),
            ),
            TextButton(
              onPressed: wait > 0 || _busy ? null : _sendCode,
              child: Text(wait > 0 ? l.signResendIn('$wait') : l.signResend),
            ),
          ],
          if (_busy)
            const Padding(
              padding: EdgeInsets.only(top: Space.s3),
              child: LinearProgressIndicator(),
            ),
          if (_error != null) ...[const SizedBox(height: Space.s3), NoticeBox(text: _error!, tone: NoticeTone.bad)],
        ],
      ),
    );
  }
}

/// Draws the strokes of a signature.
class SignaturePainter extends CustomPainter {
  SignaturePainter(this.strokes, this.color) : _count = strokes.fold(0, (n, s) => n + s.length);

  final List<List<Offset>> strokes;
  final Color color;
  final int _count;

  @override
  void paint(Canvas canvas, Size size) {
    final pen = Paint()
      ..color = color
      ..strokeWidth = 2.6
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round
      ..style = PaintingStyle.stroke;
    for (final s in strokes) {
      if (s.length == 1) {
        canvas.drawCircle(s.first, 1.3, pen..style = PaintingStyle.fill);
        pen.style = PaintingStyle.stroke;
        continue;
      }
      final path = Path()..moveTo(s.first.dx, s.first.dy);
      for (final p in s.skip(1)) {
        path.lineTo(p.dx, p.dy);
      }
      canvas.drawPath(path, pen);
    }
  }

  @override
  bool shouldRepaint(SignaturePainter old) => old._count != _count || old.strokes.length != strokes.length;
}

/// The signed copies under the Ekub's rules, each with its PDF.
class SignedCopies extends ConsumerWidget {
  const SignedCopies(this.id, {super.key});

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final locale = Localizations.localeOf(context).languageCode;
    final list = ref.watch(signaturesProvider(id)).value ?? const <AgreementSignatureResponse>[];
    if (list.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(l.signedCopies, style: t.titleSmall),
        const SizedBox(height: Space.s2),
        Panel(
          children: [
            for (final s in list)
              ListTile(
                key: Key('signed.${s.id}'),
                leading: const Icon(Icons.draw_outlined),
                title: Text(s.signerName),
                subtitle: Text(
                  [
                    s.documentReady ? l.signedOn(formatDate(s.signedAt, locale)) : l.signedCopyPending,
                    if (s.idDocumentType != null) l.signedWithId(docTypeName(l, s.idDocumentType!)),
                  ].join(' · '),
                ),
                trailing: s.documentReady ? const Icon(Icons.download_outlined) : null,
                onTap: s.documentReady
                    ? () async {
                        try {
                          final u = await ref.read(apiProvider).signatures.documentUrl(id: id, signatureId: s.id);
                          if (context.mounted) await openLink(context, u.url);
                        } on Object catch (e) {
                          if (context.mounted) {
                            ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(problemText(l, e))));
                          }
                        }
                      }
                    : null,
              ),
          ],
        ),
      ],
    );
  }
}
