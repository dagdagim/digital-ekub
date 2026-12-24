import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:video_player/video_player.dart';

import '../../app/providers.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/theme/theme.dart';
import '../../shared/widgets.dart';

/// Ink on the pot's yellow, as everywhere the app puts text on gold.
const _sunInk = Color(0xFF16181D);

/// One short video. The website serves the file at `/videos/<id>.mp4` and its cover, a still
/// from the video itself, at `/videos/covers/<id>.jpg`.
class HowToVideo {
  const HowToVideo(this.id, this.title, this.seconds, this.icon, {this.step});

  final String id;
  final String Function(AppLocalizations l) title;
  final int seconds;

  /// Shown only when the cover can't load.
  final IconData icon;

  /// 1–10 for the how-tos, in the order someone new needs them; none for the promo and films.
  final int? step;

  String length() => '${seconds ~/ 60}:${(seconds % 60).toString().padLeft(2, '0')}';
}

/// The promos first (the explainer, then the two TikTok films), then the how-tos in the order
/// someone new needs them.
final howToVideos = <HowToVideo>[
  HowToVideo('promo', (l) => l.videoPromo, 42, Icons.play_arrow_rounded),
  HowToVideo('huss-v2', (l) => l.videoHussV2, 60, Icons.movie_outlined),
  HowToVideo('huss', (l) => l.videoHuss, 53, Icons.savings_outlined),
  HowToVideo('how-to-create-account', (l) => l.videoCreateAccount, 34, Icons.phone_iphone, step: 1),
  HowToVideo('how-to-complete-profile', (l) => l.videoCompleteProfile, 33, Icons.person_outline, step: 2),
  HowToVideo('how-to-pass-kyc', (l) => l.videoPassKyc, 38, Icons.badge_outlined, step: 3),
  HowToVideo('how-to-fill-in-the-form', (l) => l.videoFillForm, 34, Icons.edit_note, step: 4),
  HowToVideo('how-to-create-ekub', (l) => l.videoCreateEkub, 46, Icons.add_circle_outline, step: 5),
  HowToVideo('how-to-join-ekub', (l) => l.videoJoinEkub, 35, Icons.group_add_outlined, step: 6),
  HowToVideo('how-to-make-payment', (l) => l.videoMakePayment, 32, Icons.payments_outlined, step: 7),
  HowToVideo('how-to-live-draw', (l) => l.videoLiveDraw, 34, Icons.casino_outlined, step: 8),
  HowToVideo('how-to-withdraw', (l) => l.videoWithdraw, 32, Icons.account_balance_wallet_outlined, step: 9),
  HowToVideo('how-to-connect-telegram', (l) => l.videoConnectTelegram, 27, Icons.send_outlined, step: 10),
];

HowToVideo? howToVideo(String id) {
  for (final v in howToVideos) {
    if (v.id == id) return v;
  }
  return null;
}

/// Where the website keeps a video's cover.
String _coverUrl(WidgetRef ref, String id) {
  final base = ref.read(envProvider).webUrl.replaceAll(RegExp(r'/+$'), '');
  return '$base/videos/covers/$id.jpg';
}

/// Discover's strip of videos: swipe sideways, tap a cover to watch it.
class HowToVideosStrip extends StatelessWidget {
  const HowToVideosStrip({super.key});

  static const _cardWidth = 132.0;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(Space.s4, Space.s6, Space.s2, Space.s2),
          child: Row(
            children: [
              Expanded(
                child: Semantics(header: true, child: Text(l.howToVideos, style: t.titleMedium)),
              ),
              TextButton(
                key: const Key('howto.all'),
                onPressed: () => context.push('/videos'),
                child: Text(l.howToSeeAll),
              ),
            ],
          ),
        ),
        SizedBox(
          height: _cardWidth * 16 / 9,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: Space.s4),
            itemCount: howToVideos.length,
            separatorBuilder: (_, _) => const SizedBox(width: Space.s3),
            itemBuilder: (context, i) => SizedBox(
              width: _cardWidth,
              child: VideoCover(howToVideos[i], key: Key('howto.${howToVideos[i].id}')),
            ),
          ),
        ),
      ],
    );
  }
}

/// A video as its cover: a still from the video itself, with what it shows and how long it is on
/// the pot's yellow, and the step number in the corner for the how-tos. The same card as on the
/// website.
class VideoCover extends ConsumerStatefulWidget {
  const VideoCover(this.video, {super.key});

  final HowToVideo video;

  @override
  ConsumerState<VideoCover> createState() => _VideoCoverState();
}

class _VideoCoverState extends ConsumerState<VideoCover> {
  var _pressed = false;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    final video = widget.video;
    final step = video.step;
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    return Semantics(
      button: true,
      label: step == null
          ? '${video.title(l)}, ${video.length()}'
          : '${l.videoStep('$step')}: ${video.title(l)}, ${video.length()}',
      child: AnimatedScale(
        scale: _pressed && !reduceMotion ? 0.97 : 1,
        duration: const Duration(milliseconds: 120),
        child: AspectRatio(
          aspectRatio: 9 / 16,
          child: ClipRRect(
            borderRadius: BorderRadius.circular(Radii.lg),
            child: Stack(
              fit: StackFit.expand,
              children: [
                ExcludeSemantics(
                  child: Image.network(
                    _coverUrl(ref, video.id),
                    fit: BoxFit.cover,
                    errorBuilder: (_, _, _) => ColoredBox(
                      color: _sunInk,
                      child: Align(
                        alignment: const Alignment(0, -0.4),
                        child: Icon(video.icon, color: c.gold, size: 34),
                      ),
                    ),
                  ),
                ),
                if (step != null)
                  Positioned(
                    top: Space.s2,
                    left: Space.s2,
                    child: ExcludeSemantics(
                      child: DecoratedBox(
                        decoration: BoxDecoration(color: _sunInk, borderRadius: BorderRadius.circular(Radii.sm)),
                        child: ConstrainedBox(
                          constraints: const BoxConstraints(minWidth: 30),
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                            child: Text(
                              '$step',
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                fontFamily: wideFont,
                                fontWeight: FontWeight.w800,
                                fontSize: 17,
                                height: 1.1,
                                color: c.gold,
                                fontFeatures: const [FontFeature.tabularFigures()],
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                Positioned(
                  left: Space.s2,
                  right: Space.s2,
                  bottom: Space.s2,
                  child: ExcludeSemantics(child: _Plate(video: video)),
                ),
                Material(
                  type: MaterialType.transparency,
                  child: InkWell(
                    onTap: () => context.push('/videos/${video.id}'),
                    onHighlightChanged: (v) => setState(() => _pressed = v),
                    splashColor: _sunInk.withValues(alpha: 0.12),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// What the video shows and how long it is, on the pot's yellow.
class _Plate extends StatelessWidget {
  const _Plate({required this.video});

  final HowToVideo video;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(color: context.colors.gold, borderRadius: BorderRadius.circular(Radii.md)),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(Space.s3, Space.s2, Space.s3, Space.s2),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              video.title(context.l10n),
              maxLines: 3,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontFamily: wideFont,
                fontFamilyFallback: ethiopicFallback,
                fontWeight: FontWeight.w800,
                fontSize: 13,
                height: 1.15,
                color: _sunInk,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              video.length(),
              style: const TextStyle(
                color: _sunInk,
                fontWeight: FontWeight.w600,
                fontSize: 12,
                fontFeatures: [FontFeature.tabularFigures()],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Every video, as a grid of covers.
class HowToVideosScreen extends StatelessWidget {
  const HowToVideosScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    return Scaffold(
      appBar: AppBar(title: Text(l.howToVideos)),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, Space.s8),
        children: [
          Text(l.howToIntro, style: Theme.of(context).textTheme.bodyMedium),
          const SizedBox(height: Space.s4),
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
              maxCrossAxisExtent: 200,
              childAspectRatio: 9 / 16,
              mainAxisSpacing: Space.s3,
              crossAxisSpacing: Space.s3,
            ),
            itemCount: howToVideos.length,
            itemBuilder: (context, i) => VideoCover(howToVideos[i], key: Key('howto.row.${howToVideos[i].id}')),
          ),
        ],
      ),
    );
  }
}

/// Plays one video from the website. Tap to pause or play; it never starts with the sound loud.
class HowToPlayerScreen extends ConsumerStatefulWidget {
  const HowToPlayerScreen({super.key, required this.id});

  final String id;

  @override
  ConsumerState<HowToPlayerScreen> createState() => _HowToPlayerScreenState();
}

class _HowToPlayerScreenState extends ConsumerState<HowToPlayerScreen> {
  VideoPlayerController? _video;
  var _failed = false;

  @override
  void initState() {
    super.initState();
    _open();
  }

  Future<void> _open() async {
    final base = ref.read(envProvider).webUrl.replaceAll(RegExp(r'/+$'), '');
    final controller = VideoPlayerController.networkUrl(Uri.parse('$base/videos/${widget.id}.mp4'));
    setState(() {
      _video = controller;
      _failed = false;
    });
    try {
      await controller.initialize();
      await controller.setVolume(0.8);
      await controller.play();
      if (mounted) setState(() {});
    } catch (_) {
      if (mounted) setState(() => _failed = true);
    }
  }

  @override
  void dispose() {
    _video?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final video = howToVideo(widget.id);
    final controller = _video;
    final ready = controller != null && controller.value.isInitialized;
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        title: Text(video?.title(l) ?? l.howToVideos),
      ),
      body: Center(
        child: _failed || video == null
            ? Padding(
                padding: const EdgeInsets.all(Space.s6),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      l.howToPlayFailed,
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: Colors.white),
                    ),
                    const SizedBox(height: Space.s4),
                    FilledButton(onPressed: _open, child: Text(l.retry)),
                  ],
                ),
              )
            : !ready
            ? AspectRatio(
                aspectRatio: 9 / 16,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    Image.network(
                      _coverUrl(ref, widget.id),
                      fit: BoxFit.contain,
                      errorBuilder: (_, _, _) => const SizedBox.shrink(),
                    ),
                    const Center(child: CircularProgressIndicator(color: Colors.white)),
                  ],
                ),
              )
            : GestureDetector(
                key: const Key('howto.player'),
                onTap: () => setState(() {
                  controller.value.isPlaying ? controller.pause() : controller.play();
                }),
                child: AspectRatio(
                  aspectRatio: controller.value.aspectRatio,
                  child: Stack(
                    alignment: Alignment.bottomCenter,
                    children: [
                      VideoPlayer(controller),
                      ValueListenableBuilder<VideoPlayerValue>(
                        valueListenable: controller,
                        builder: (context, v, _) => v.isPlaying
                            ? const SizedBox.shrink()
                            : const Center(child: Icon(Icons.play_circle_fill, color: Colors.white, size: 72)),
                      ),
                      VideoProgressIndicator(
                        controller,
                        allowScrubbing: true,
                        colors: const VideoProgressColors(
                          playedColor: Color(0xFFFFC72C),
                          bufferedColor: Colors.white38,
                          backgroundColor: Colors.white12,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
      ),
    );
  }
}
