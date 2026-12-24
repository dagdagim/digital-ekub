import 'dart:async';

import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter/services.dart' show HapticFeedback;
import 'package:material_ui/material_ui.dart';

import '../../app/lite_mode.dart';
import '../../app/phone_permissions.dart';
import '../../app/providers.dart';
import '../../core/auth/device.dart';
import '../../core/security/secure_screen.dart';
import '../../shared/errors.dart';
import '../../shared/format.dart';
import '../../shared/sharpness.dart';
import '../../shared/upload.dart';
import '../../shared/widgets.dart';
import '../../shared/words.dart';
import '../data.dart';
import 'liveness/liveness_engine.dart';
import 'liveness/liveness_screen.dart';
import 'liveness/move_guide.dart';

/// The document rules of the API (kyc/domain/requirements.ts, as on the web); the API checks them.
const _identity = {
  'L1_BASIC': ['FAYDA_NATIONAL_ID', 'KEBELE_ID', 'PASSPORT', 'DRIVING_LICENSE'],
  'L2_VERIFIED': ['FAYDA_NATIONAL_ID', 'PASSPORT'],
};

/// Cards whose back is photographed too, for the full check.
const _cards = {'FAYDA_NATIONAL_ID', 'KEBELE_ID', 'DRIVING_LICENSE'};

/// The Fayda FAN: 16 digits, however it is spaced.
bool fanLooksRight(String v) => RegExp(r'^\d{16}$').hasMatch(v.replaceAll(RegExp(r'[\s-]'), ''));

/// The ID check: the level reached, a check in progress, and the form to send a photo of an ID
/// (and, for the full check, of the customer's face). Screenshots are blocked here.
class VerificationScreen extends ConsumerWidget {
  const VerificationScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final value = ref.watch(verificationProvider);
    return SecureScreen(
      child: ScreenGuide(
        id: 'verification',
        ready: value.hasValue,
        steps: (l) => [
          GuideStep(l.guideKycLevelTitle, l.guideKycLevelBody, target: 'level'),
          GuideStep(l.guideKycPhotoTitle, l.guideKycPhotoBody, target: 'form'),
          GuideStep(l.guideKycWaitTitle, l.guideKycWaitBody),
        ],
        child: Scaffold(
          appBar: AppBar(title: Text(l.kycTitle), actions: const [GuideButton()]),
          body: RefreshIndicator(
            onRefresh: () async => ref.invalidate(verificationProvider),
            child: ListView(
              padding: const EdgeInsets.only(bottom: Space.s8),
              children: [
                const OfflineBanner(),
                AsyncBody(value: value, onRetry: () => ref.invalidate(verificationProvider), data: (v) => _Body(v)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Body extends StatelessWidget {
  const _Body(this.v);

  final VerificationStatusResponse v;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    final c = context.colors;
    final locale = Localizations.localeOf(context).languageCode;
    final latest = v.latest;
    final waiting = latest != null && const {'SUBMITTED', 'IN_REVIEW'}.contains(latest.status);
    final full = v.currentLevel == 'L2_VERIFIED';
    return Padding(
      padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          GuideTarget(
            id: 'level',
            child: SunPanel(
              child: Row(
                children: [
                  Container(
                    width: 48,
                    height: 48,
                    decoration: const BoxDecoration(color: EkubColors.sunInk, shape: BoxShape.circle),
                    child: Icon(full ? Icons.verified : Icons.badge_outlined, color: c.gold),
                  ),
                  const SizedBox(width: Space.s4),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(l.kycYourLevel, style: t.bodySmall?.copyWith(color: EkubColors.sunInk)),
                        Text(levelName(l, v.currentLevel), style: t.titleLarge?.copyWith(color: EkubColors.sunInk)),
                        Text(switch (v.currentLevel) {
                          'L2_VERIFIED' => l.kycFullAllows,
                          'L1_BASIC' => l.kycBasicAllows,
                          _ => l.kycPhoneAllows,
                        }, style: t.bodySmall?.copyWith(color: EkubColors.sunInk)),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: Space.s4),
          if (waiting)
            NoticeBox(title: l.kycWaitingTitle, text: l.kycWaitingBody, tone: NoticeTone.warn)
          else ...[
            if (latest != null && const {'REJECTED', 'INFO_REQUESTED'}.contains(latest.status))
              Padding(
                padding: const EdgeInsets.only(bottom: Space.s4),
                child: NoticeBox(
                  title: latest.status == 'REJECTED' ? l.kycRejectedTitle : l.kycInfoTitle,
                  text: latest.rejectionReason?.message ?? l.kycRejectedBody,
                  tone: NoticeTone.bad,
                ),
              ),
            if (!full)
              GuideTarget(
                id: 'form',
                child: _Form(current: v.currentLevel),
              ),
          ],
          if (v.history.isNotEmpty)
            Section(
              title: l.kycHistory,
              child: Panel(
                children: [
                  for (final h in v.history)
                    ListRow(
                      leading: const LeadIcon(Icons.fact_check_outlined),
                      title: Text(levelName(l, h.targetLevel)),
                      subtitle: Text(
                        [
                          if (h.submittedAt != null) formatDate(h.submittedAt!, locale),
                          if (h.rejectionReason != null) h.rejectionReason!.message,
                        ].join(' · '),
                      ),
                      trailing: StatusChip(h.status),
                    ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _Form extends ConsumerStatefulWidget {
  const _Form({required this.current});

  final String current;

  @override
  ConsumerState<_Form> createState() => _FormState();
}

class _FormState extends ConsumerState<_Form> {
  late var _level = widget.current == 'L1_BASIC' ? 'L2_VERIFIED' : 'L1_BASIC';
  late var _doc = _identity[_level]!.first;
  final _number = TextEditingController();
  String? _idFile, _backFile;
  LivenessResult? _live;
  var _busy = false;
  String? _error;

  @override
  void dispose() {
    _number.dispose();
    super.dispose();
  }

  bool get _full => _level == 'L2_VERIFIED';
  bool get _needsSelfie => _full;
  bool get _needsNumber => _full;
  bool get _needsBack => _full && _cards.contains(_doc);
  bool get _isFan => _doc == 'FAYDA_NATIONAL_ID';
  bool get _numberOk => !_needsNumber ? true : (_isFan ? fanLooksRight(_number.text) : _number.text.trim().isNotEmpty);
  bool get _ready =>
      _idFile != null && (!_needsBack || _backFile != null) && (!_needsSelfie || _live != null) && _numberOk;

  Future<void> _submit() async {
    final l = context.l10n;
    final live = _live;
    // The API takes a face check for half an hour; an older one is done again.
    if (_needsSelfie && live != null && !DateTime.now().isBefore(live.expiresAt)) {
      setState(() {
        _live = null;
        _error = l.kycLiveExpired;
      });
      return;
    }
    final body = SubmitVerificationDto(
      targetLevel: _level,
      documents: [
        VerificationDocumentDto(
          type: _doc,
          fileId: _idFile!,
          documentNumber: _number.text.trim().isEmpty ? null : _number.text.replaceAll(RegExp(r'[\s-]'), ''),
        ),
        if (_needsBack && _backFile != null) VerificationDocumentDto(type: 'ID_BACK', fileId: _backFile!),
        if (_needsSelfie && live != null) ...[
          VerificationDocumentDto(type: 'SELFIE', fileId: live.selfieFileId),
          for (final (move, fileId) in live.frames)
            VerificationDocumentDto(type: 'LIVENESS_FRAME', fileId: fileId, livenessMove: move),
        ],
      ],
      livenessCheckId: _needsSelfie ? live?.checkId : null,
    );
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(apiProvider).verification.submit(body: body, idempotencyKey: newUuid());
      ref
        ..invalidate(verificationProvider)
        ..invalidate(meProvider);
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.kycSent)));
    } on Object catch (e) {
      if (mounted) setState(() => _error = problemText(l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    return Panel(
      padding: const EdgeInsets.all(Space.s4),
      divided: false,
      children: [
        Text(l.kycSendTitle, style: t.titleMedium),
        const SizedBox(height: Space.s3),
        if (widget.current != 'L1_BASIC') ...[
          ChoiceCards<String>(
            value: _level,
            options: [('L1_BASIC', l.levelBasic, l.kycBasicAllows), ('L2_VERIFIED', l.levelFull, l.kycFullAllows)],
            onChanged: (v) => setState(() {
              _level = v;
              _doc = _identity[v]!.first;
            }),
          ),
          const SizedBox(height: Space.s2),
        ],
        Text(l.kycWhichDoc, style: t.titleSmall),
        const SizedBox(height: Space.s2),
        Wrap(
          spacing: Space.s2,
          runSpacing: Space.s2,
          children: [
            for (final d in _identity[_level]!)
              ChoiceChip(
                label: Text(docTypeName(l, d)),
                selected: _doc == d,
                onSelected: (_) => setState(() => _doc = d),
              ),
          ],
        ),
        const SizedBox(height: Space.s4),
        TextField(
          key: const Key('kyc.number'),
          controller: _number,
          maxLength: 40,
          keyboardType: _isFan ? TextInputType.number : TextInputType.text,
          onChanged: (_) => setState(() {}),
          decoration: InputDecoration(
            labelText: _isFan && _needsNumber
                ? l.kycFanLabel
                : (_needsNumber ? l.kycDocNumber : '${l.kycDocNumber} (${l.optional})'),
            helperText: _isFan && _needsNumber ? l.kycFanHint : null,
            errorText: _isFan && _needsNumber && _number.text.trim().isNotEmpty && !_numberOk ? l.errFan : null,
          ),
        ),
        PhotoSlot(
          key: const Key('kyc.idPhoto'),
          label: _needsBack ? l.kycIdFront : l.kycIdPhoto,
          hint: l.kycIdPhotoHint,
          purpose: 'KYC_DOCUMENT',
          checkSharpness: true,
          onReady: (id) => setState(() => _idFile = id),
        ),
        if (_needsBack) ...[
          const SizedBox(height: Space.s3),
          PhotoSlot(
            key: const Key('kyc.idBack'),
            label: l.kycIdBack,
            hint: l.kycIdBackHint,
            purpose: 'KYC_DOCUMENT',
            checkSharpness: true,
            onReady: (id) => setState(() => _backFile = id),
          ),
        ],
        if (_needsSelfie) ...[
          const SizedBox(height: Space.s4),
          LiveCheckCard(
            result: _live,
            onStart: () async {
              if (!await ensureAccess(context, ref, PhoneAccess.camera)) return;
              if (!context.mounted) return;
              final r = await ref.read(livenessRunnerProvider)(context);
              if (r != null && mounted) {
                setState(() {
                  _live = r;
                  _error = null;
                });
              }
            },
          ),
        ],
        if (_error != null) ...[const SizedBox(height: Space.s3), NoticeBox(text: _error!, tone: NoticeTone.bad)],
        const SizedBox(height: Space.s4),
        FilledButton(
          key: const Key('kyc.submit'),
          onPressed: _ready && !_busy ? _submit : null,
          child: Text(_busy ? l.saving : l.kycSubmit),
        ),
        if (!_ready)
          Padding(
            padding: const EdgeInsets.only(top: Space.s2),
            child: Text(_needsSelfie ? l.kycMissingFull : l.kycMissing, style: t.bodySmall),
          ),
      ],
    );
  }
}

/// One photo for a form: take it or choose it, see it, and watch it upload and pass the check.
class PhotoSlot extends ConsumerStatefulWidget {
  const PhotoSlot({
    super.key,
    required this.label,
    required this.purpose,
    required this.onReady,
    this.hint,
    this.selfie = false,
    this.checkSharpness = false,
  });

  final String label;
  final String? hint;
  final String purpose;
  final bool selfie;

  /// Judge the photo before sending it: a blurry one is held back and the customer is asked
  /// to take it again; after [blurryTries] blurry photos in a row the last one is sent anyway.
  final bool checkSharpness;

  static const blurryTries = 2;

  /// The file id once the photo is uploaded and checked; null when it is removed.
  final ValueChanged<String?> onReady;

  @override
  ConsumerState<PhotoSlot> createState() => _PhotoSlotState();
}

class _PhotoSlotState extends ConsumerState<PhotoSlot> {
  PickedFile? _file;
  UploadStep? _step;
  String? _error;

  /// The photo is being judged for blur, was blurry and held back, or was sent though blurry.
  var _judging = false, _blurry = false, _sentBlurry = false;
  var _blurryCount = 0;

  Future<void> _pick(bool camera) async {
    final l = context.l10n;
    // Asks the phone first; when it will not ask again, explains and offers its settings.
    if (!await ensureAccess(context, ref, camera ? PhoneAccess.camera : PhoneAccess.photos)) return;
    if (!mounted) return;
    PickedFile? file;
    try {
      file = await ref.read(photoPickerProvider)(camera: camera, lite: ref.read(liteModeProvider));
    } on Object {
      if (mounted) setState(() => _error = l.photoUnavailable);
      return;
    }
    if (file == null || !mounted) return;
    _sentBlurry = false;
    if (widget.checkSharpness) {
      setState(() {
        _file = file;
        _error = null;
        _step = null;
        _blurry = false;
        _judging = true;
      });
      widget.onReady(null);
      final blurry = await ref.read(blurryPhotoProvider)(file.bytes);
      if (!mounted || _file != file) return;
      _judging = false;
      if (blurry) {
        _blurryCount++;
        if (_blurryCount < PhotoSlot.blurryTries) {
          setState(() => _blurry = true);
          unawaited(HapticFeedback.mediumImpact());
          return;
        }
        _sentBlurry = true;
      }
      _blurryCount = 0;
    }
    setState(() {
      _file = file;
      _error = null;
      _blurry = false;
      _step = UploadStep.preparing;
    });
    widget.onReady(null);
    try {
      final id = await uploadFile(
        ref.read(apiProvider),
        file,
        widget.purpose,
        onStep: (s) {
          if (mounted) setState(() => _step = s);
        },
      );
      if (mounted && _file == file) widget.onReady(id);
    } on Object catch (e) {
      if (mounted && _file == file) {
        setState(() {
          _step = null;
          _error = uploadProblemText(l, e);
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final file = _file;
    final ready = _step == UploadStep.ready;
    return Container(
      padding: const EdgeInsets.all(Space.s3),
      decoration: BoxDecoration(
        color: c.surface2,
        border: Border.all(color: _error != null ? c.bad : (_blurry ? c.warn : (ready ? c.good : c.line))),
        borderRadius: BorderRadius.circular(Radii.md),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(Radii.sm),
            child: Container(
              width: 76,
              height: 76,
              color: c.sunken,
              child: file == null
                  ? Icon(widget.selfie ? Icons.face_outlined : Icons.badge_outlined, color: c.ink3, size: 30)
                  : Image.memory(file.bytes, fit: BoxFit.cover, gaplessPlayback: true),
            ),
          ),
          const SizedBox(width: Space.s3),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(widget.label, style: t.titleSmall),
                if (_error != null)
                  Text(_error!, style: t.bodySmall?.copyWith(color: c.bad))
                else if (_judging)
                  Row(
                    children: [
                      const SizedBox.square(dimension: 12, child: CircularProgressIndicator(strokeWidth: 2)),
                      const SizedBox(width: Space.s2),
                      Flexible(child: Text(l.photoCheckingSharp, style: t.bodySmall)),
                    ],
                  )
                else if (_blurry)
                  Text(
                    l.photoBlurry,
                    key: const Key('photo.blurry'),
                    style: t.bodySmall?.copyWith(color: c.warn, fontWeight: FontWeight.w600),
                  )
                else if (_step != null)
                  Row(
                    children: [
                      if (!ready) ...[
                        const SizedBox.square(dimension: 12, child: CircularProgressIndicator(strokeWidth: 2)),
                        const SizedBox(width: Space.s2),
                      ] else ...[
                        Icon(Icons.check_circle, size: 14, color: c.good),
                        const SizedBox(width: Space.s1),
                      ],
                      Flexible(
                        child: Text(switch (_step!) {
                          UploadStep.preparing => l.uploadPreparing,
                          UploadStep.uploading => l.uploadSending,
                          UploadStep.checking => l.uploadChecking,
                          UploadStep.ready => l.uploadReady,
                        }, style: t.bodySmall?.copyWith(color: ready ? c.good : null)),
                      ),
                    ],
                  )
                else if (widget.hint != null)
                  Text(widget.hint!, style: t.bodySmall),
                if (_sentBlurry && _error == null)
                  Text(l.photoBlurryAccepted, key: const Key('photo.blurrySent'), style: t.bodySmall),
                const SizedBox(height: Space.s2),
                Wrap(
                  spacing: Space.s2,
                  runSpacing: Space.s1,
                  children: [
                    OutlinedButton.icon(
                      onPressed: _judging || (_step != null && !ready) ? null : () => _pick(true),
                      icon: const Icon(Icons.photo_camera_outlined, size: 18),
                      label: Text(file == null ? l.photoTake : l.photoRetake),
                      style: OutlinedButton.styleFrom(visualDensity: VisualDensity.compact),
                    ),
                    TextButton.icon(
                      onPressed: _judging || (_step != null && !ready) ? null : () => _pick(false),
                      icon: const Icon(Icons.photo_library_outlined, size: 18),
                      label: Text(l.photoChoose),
                      style: TextButton.styleFrom(visualDensity: VisualDensity.compact),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// The live face check on the ID form: what it is and a button to start it; once done, the
/// face photo it kept and a way to do it again.
class LiveCheckCard extends StatelessWidget {
  const LiveCheckCard({super.key, required this.result, required this.onStart});

  final LivenessResult? result;
  final VoidCallback onStart;

  static const _ink = Color(0xFF16181D);
  static const _gold = Color(0xFFFFC72C);
  static const _green = Color(0xFF8FDCAE);

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final r = result;
    return Container(
      key: const Key('kyc.live'),
      padding: const EdgeInsets.all(Space.s4),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(Radii.lg),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF2B2E36), _ink],
        ),
        border: Border.all(color: (r == null ? _gold : _green).withValues(alpha: 0.35)),
      ),
      child: Row(
        children: [
          Container(
            width: 76,
            height: 92,
            decoration: BoxDecoration(
              borderRadius: const BorderRadius.all(Radius.elliptical(38, 46)),
              color: Colors.white.withValues(alpha: 0.05),
              border: Border.all(color: (r == null ? _gold : _green).withValues(alpha: 0.6), width: 2),
            ),
            clipBehavior: Clip.antiAlias,
            child: r == null
                ? const Center(child: MoveGuide(move: LiveMove.turnLeft, size: 62))
                : Image.memory(r.preview, fit: BoxFit.cover, gaplessPlayback: true),
          ),
          const SizedBox(width: Space.s4),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    if (r != null) ...[
                      const Icon(Icons.check_circle, color: _green, size: 18),
                      const SizedBox(width: Space.s1),
                    ],
                    Flexible(
                      child: Text(
                        r == null ? l.kycLiveTitle : l.kycLiveDone,
                        style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 16),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: Space.s1),
                if (r == null)
                  Text(
                    l.kycLiveBody,
                    style: TextStyle(color: Colors.white.withValues(alpha: 0.7), fontSize: 13, height: 1.35),
                  ),
                const SizedBox(height: Space.s3),
                r == null
                    ? FilledButton(
                        key: const Key('kyc.live.start'),
                        style: FilledButton.styleFrom(
                          backgroundColor: _gold,
                          foregroundColor: _ink,
                          minimumSize: const Size(0, 44),
                        ),
                        onPressed: onStart,
                        child: Text(l.kycLiveStart),
                      )
                    : TextButton(
                        key: const Key('kyc.live.again'),
                        style: TextButton.styleFrom(foregroundColor: _gold, padding: EdgeInsets.zero),
                        onPressed: onStart,
                        child: Text(l.kycLiveAgain),
                      ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
